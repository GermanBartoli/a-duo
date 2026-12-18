import { DurableObject } from "cloudflare:workers";
import { identificar } from "./acceso.js";
import { aplicar, inicial } from "./estado.js";
import { cancion } from "./musica.js";
import { analizarLista, importar } from "./playlist.js";

const denegar = () => new Response("Ingresá por Cloudflare Access.", { status: 403, headers: { "Cache-Control": "no-store" } });
export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const usuario = await identificar(request, env).catch(() => null);
    if (!usuario) return denegar();
    if (url.pathname === "/api/lista") return importar(url.searchParams.get("id") || "");
    if (url.pathname === "/vivo") {
      if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket" ||
          request.headers.get("Origin") !== url.origin) return denegar();
      const sala = ctx.exports.Sala.getByName("nosotros");
      return sala.fetch("https://sala/interno", { headers: {
        Upgrade: "websocket", participante: encodeURIComponent(JSON.stringify(usuario))
      } });
    }
    const recurso = await env.ASSETS.fetch(request);
    const respuesta = new Response(recurso.body, recurso);
    respuesta.headers.set("Cache-Control", "private, no-store");
    respuesta.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
    respuesta.headers.set("X-Content-Type-Options", "nosniff");
    respuesta.headers.set("X-Frame-Options", "DENY");
    if (!import.meta.env.DEV) respuesta.headers.set("Content-Security-Policy", [
      "default-src 'self'", "base-uri 'none'", "frame-ancestors 'none'", "object-src 'none'", "form-action 'none'",
      "script-src 'self' https://www.youtube.com https://s.ytimg.com https://open.spotify.com https://open.spotifycdn.com https://embed-cdn.spotifycdn.com",
      "img-src 'self' data: https://i.ytimg.com https://i.scdn.co", "style-src 'self' 'unsafe-inline'",
      "frame-src https://www.youtube.com https://open.spotify.com", "connect-src 'self' https://www.youtube.com https://open.spotify.com wss://" + url.host
    ].join("; "));
    return respuesta;
  }
};

export class Sala extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec("CREATE TABLE IF NOT EXISTS compartida (id INTEGER PRIMARY KEY, datos TEXT NOT NULL)");
  }

  leer() {
    const fila = this.sql.exec("SELECT datos FROM compartida WHERE id=1").toArray()[0];
    return fila ? JSON.parse(fila.datos) : inicial();
  }

  guardar(sala) {
    this.sql.exec("INSERT OR REPLACE INTO compartida VALUES (1, ?)", JSON.stringify(sala));
  }

  fetch(request) {
    const usuario = JSON.parse(decodeURIComponent(request.headers.get("participante")));
    const [cliente, conexion] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(conexion);
    conexion.serializeAttachment(usuario);
    conexion.send(JSON.stringify({ yo: { id: usuario.id, nombre: usuario.nombre }, vence: usuario.vence }));
    this.difundir(this.leer());
    return new Response(null, { status: 101, webSocket: cliente });
  }

  difundir(sala, saliente) {
    const activos = this.ctx.getWebSockets().filter(c => c !== saliente && c.readyState === 1);
    const presentes = new Map();
    const validos = activos.filter(c => {
      const { id, nombre, vence } = c.deserializeAttachment();
      if (vence <= Date.now()) { c.close(4001, "Sesión vencida"); return false; }
      presentes.set(id, nombre);
      return true;
    });
    if (!validos.length && sala.suena) {
      aplicar(sala, { tipo: "pausa", id: sala.actual, version: sala.version });
      this.guardar(sala);
    }
    const mensaje = JSON.stringify({ sala, presentes: [...presentes.values()], hora: Date.now() });
    for (const c of validos) c.send(mensaje);
  }

  webSocketMessage(conexion, mensaje) {
    const usuario = conexion.deserializeAttachment();
    if (usuario.vence <= Date.now()) return conexion.close(4001, "Sesión vencida");
    if (typeof mensaje !== "string" || mensaje.length > 180000) return conexion.close(1009);
    let evento;
    try { evento = JSON.parse(mensaje); } catch { return; }
    if (!evento?.tipo) return;
    if (evento.tipo === "reloj") {
      conexion.send(JSON.stringify({ eco: evento.inicio, hora: Date.now() }));
      return;
    }
    const error = texto => conexion.send(JSON.stringify({ error: texto, accion: evento.tipo }));
    if (evento.tipo === "importar") {
      const lista = analizarLista(evento.url);
      if (!lista || !Array.isArray(evento.temas) || !evento.temas.length || evento.temas.length > 500) return error("No se pudo leer la playlist.");
      const base = lista.music ? "https://music.youtube.com/watch?v=" : "https://www.youtube.com/watch?v=";
      evento.temas = evento.temas.map(t => typeof t?.codigo === "string" && /^[\w-]{11}$/.test(t.codigo) ?
        cancion(base + t.codigo, t) : null);
      if (evento.temas.some(t => !t)) return error("La playlist contiene un enlace inválido.");
    } else if (evento.tipo === "agregar") {
      evento.tema = cancion(evento.url, evento.datos);
      if (!evento.tema) return error("Pegá un enlace a una canción de YouTube, YouTube Music o Spotify.");
      if (conexion.readyState !== 1 || usuario.vence <= Date.now()) return;
    }
    // Ninguna espera entre la lectura de la versión compartida y su escritura.
    const sala = this.leer();
    if (!aplicar(sala, evento, usuario)) {
      if (["importar", "agregar"].includes(evento.tipo)) return error("La lista admite hasta 500 canciones. Quitá algunas para hacer lugar.");
      if (evento.tipo !== "fin") return error("La sala cambió. Volvé a intentarlo.");
      return;
    }
    this.guardar(sala);
    if (evento.tipo === "agregar" || evento.tipo === "importar") {
      conexion.send(JSON.stringify({ agregada: true, cantidad: evento.tipo === "importar" ? evento.temas.length : 1 }));
    }
    this.difundir(sala);
  }

  webSocketClose(conexion) { this.difundir(this.leer(), conexion); }
  webSocketError(conexion) { this.difundir(this.leer(), conexion); }
}
