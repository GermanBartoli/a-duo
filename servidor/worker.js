import { DurableObject } from "cloudflare:workers";
import { Cartas } from "./cartas.js";
import { Adjuntos, formatoValido, limite } from "./adjuntos.js";
import { alternativa, escuchar, stickers, temaEspecial } from "./detalles.js";
import { Biblioteca } from "./biblioteca.js";
import { identificar } from "./acceso.js";
import { aplicar, inicial, iniciarRecarga, pausarSiVacia } from "./estado.js";
import { cancion } from "./musica.js";
import { analizarLista, importar } from "./playlist.js";

const denegar = () => new Response("Ingresá por Cloudflare Access.", { status: 403, headers: { "Cache-Control": "no-store" } });
export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const usuario = await identificar(request, env).catch(() => null);
    if (!usuario) return denegar();
    if (url.pathname === "/api/lista") return importar(url.searchParams.get("id") || "");
    if (/^\/api\/adjuntos(?:\/[a-f0-9-]{36})?$/.test(url.pathname)) {
      const subida = url.pathname === "/api/adjuntos";
      if (subida ? request.method !== "POST" || request.headers.get("Origin") !== url.origin : request.method !== "GET") return denegar();
      const tamano = Number(request.headers.get("Content-Length"));
      if (subida && (!(tamano > 0) || tamano > limite)) return new Response(null, { status: 413 });
      const headers = new Headers({ participante: encodeURIComponent(JSON.stringify(usuario)) });
      for (const nombre of ["Content-Type","Range"]) if (request.headers.has(nombre)) headers.set(nombre, request.headers.get(nombre));
      return ctx.exports.Sala.getByName("nosotros").fetch("https://sala" + url.pathname, {
        method: request.method, headers, body: request.body
      });
    }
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
      "worker-src 'self'", "media-src 'self' blob:", "manifest-src 'self'",
      "img-src 'self' data: blob: https://i.ytimg.com https://i.scdn.co", "style-src 'self' 'unsafe-inline'",
      "frame-src https://www.youtube.com https://open.spotify.com", "connect-src 'self' https://www.youtube.com https://open.spotify.com wss://" + url.host
    ].join("; "));
    return respuesta;
  }
};

export class Sala extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.biblioteca = new Biblioteca(this.sql);
    this.cartas = new Cartas(this.sql);
    this.adjuntos = new Adjuntos(this.sql);
    const { inicio, url, titulo, artista, enVivo } = JSON.parse(env.HISTORIA || "{}");
    this.historia = { inicio, url, titulo, artista, enVivo };
    this.nombres = import.meta.env.DEV ? ["Sol", "Luna"] : JSON.parse(env.ACCESO).usuarios.map(u => u.nombre);
    this.ultimoGesto = new Map();
    this.sql.exec("CREATE TABLE IF NOT EXISTS compartida (id INTEGER PRIMARY KEY, datos TEXT NOT NULL)");
  }

  leer() {
    const fila = this.sql.exec("SELECT datos FROM compartida WHERE id=1").toArray()[0];
    return fila ? JSON.parse(fila.datos) : inicial();
  }

  guardar(sala) {
    this.sql.exec("INSERT OR REPLACE INTO compartida VALUES (1, ?)", JSON.stringify(sala));
  }

  async fetch(request) {
    const usuario = JSON.parse(decodeURIComponent(request.headers.get("participante")));
    const ruta = new URL(request.url).pathname;
    if (usuario.vence <= Date.now()) return denegar();
    if (ruta === "/api/adjuntos") {
      const tipo = request.headers.get("Content-Type")?.split(";")[0];
      const datos = new Uint8Array(await request.arrayBuffer());
      if (usuario.vence <= Date.now()) return denegar();
      if (!formatoValido(tipo, datos)) return new Response(null, { status: 415 });
      const sala = this.leer();
      aplicar(sala, { tipo: "nota", texto: tipo.startsWith("audio") ? "Mensaje de voz" : "Foto o GIF" }, usuario);
      const nota = sala.notas.at(-1);
      Object.assign(nota, { adjunto: tipo, tamano: datos.length });
      this.ctx.storage.transactionSync(() => {
        this.adjuntos.limpiar(sala.notas);
        this.adjuntos.guardar(nota.id, datos);
        this.guardar(sala);
      });
      this.difundir(sala, null, true);
      return new Response(null, { status: 201 });
    }
    if (ruta.startsWith("/api/adjuntos/")) {
      const nota = this.leer().notas.find(n => n.id === ruta.split("/").at(-1));
      return this.adjuntos.servir(nota, request.headers.get("Range"));
    }
    const [cliente, conexion] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(conexion);
    conexion.serializeAttachment(usuario);
    conexion.send(JSON.stringify({ yo: { id: usuario.id, nombre: usuario.nombre }, vence: usuario.vence,
      nombres: this.nombres, historia: this.historia, sobres: this.cartas.sobres(), favoritas: this.biblioteca.favoritas(), hora: Date.now() }));
    this.difundir(this.leer());
    return new Response(null, { status: 101, webSocket: cliente });
  }

  conexiones(saliente) {
    return this.ctx.getWebSockets().filter(c => {
      if (c === saliente || c.readyState !== 1) return false;
      if (c.deserializeAttachment().vence <= Date.now()) { c.close(4001, "Sesión vencida"); return false; }
      return true;
    });
  }

  avisar(datos) {
    const mensaje = JSON.stringify(datos);
    for (const c of this.conexiones()) c.send(mensaje);
  }

  alarm() {
    const sala = this.leer();
    if (!this.conexiones().length && pausarSiVacia(sala)) this.guardar(sala);
  }

  difundir(sala, saliente, nuevaNota = false) {
    const validos = this.conexiones(saliente);
    if (!validos.length && pausarSiVacia(sala)) this.guardar(sala);
    const presentes = new Map(validos.map(c => {
      const { id, nombre } = c.deserializeAttachment();
      return [id, nombre];
    }));
    const mensaje = JSON.stringify({ sala, nuevaNota, biblioteca: this.biblioteca.resumen(), presentes: [...presentes.values()], hora: Date.now() });
    for (const c of validos) c.send(mensaje);
  }

  async webSocketMessage(conexion, mensaje) {
    const usuario = conexion.deserializeAttachment();
    if (usuario.vence <= Date.now()) return conexion.close(4001, "Sesión vencida");
    if (typeof mensaje !== "string" || mensaje.length > 180000) return conexion.close(1009);
    let evento;
    try { evento = JSON.parse(mensaje); } catch { return; }
    if (!evento?.tipo) return;
    if (evento.tipo === "reloj") {
      conexion.send(JSON.stringify({ eco: evento.inicio, hora: Date.now(), edicion: __EDICION__ }));
      return;
    }
    const error = texto => conexion.send(JSON.stringify({ error: texto, accion: evento.tipo }));
    if (evento.tipo === "carta") {
      if (!this.cartas.guardar(evento, usuario.id)) return error("Escribí tu carta y elegí una fecha y hora futuras.");
      conexion.send(JSON.stringify({ sellada: true }));
      this.avisar({ sobres: this.cartas.sobres(), remitente: usuario.id });
      return;
    }
    if (evento.tipo === "abrirCarta") {
      const carta = this.cartas.abrir(evento.id, usuario.id);
      if (!carta) return error("Esta carta todavía no se puede abrir.");
      conexion.send(JSON.stringify({ carta }));
      if (carta.autor !== usuario.id && !carta.leida) this.avisar({ sobres: this.cartas.sobres() });
      return;
    }
    if (evento.tipo === "gesto") {
      if (!["abrazo", "beso", "extrano"].includes(evento.gesto)) return;
      if (Date.now() - (this.ultimoGesto.get(usuario.id) || 0) < 1200) return;
      this.ultimoGesto.set(usuario.id, Date.now());
      if (evento.gesto !== "extrano") {
        if (!this.conexiones().some(c => c.deserializeAttachment().id !== usuario.id)) return error("Esperá a que estén los dos en línea.");
        this.avisar({ gesto: evento.gesto, autor: usuario.id });
        return;
      }
      evento.tipo = "sticker";
      evento.sticker = "extrano";
    }
    if (evento.tipo === "sticker") {
      if (typeof evento.sticker !== "string" || !Object.hasOwn(stickers, evento.sticker)) return;
      evento.tipo = "nota";
      evento.texto = stickers[evento.sticker];
    } else if (evento.tipo === "nota") delete evento.sticker;
    if (evento.tipo === "verMomento") {
      const temas = this.biblioteca.momento(evento.momento);
      if (temas) conexion.send(JSON.stringify({ momento: evento.momento, temas }));
      return;
    }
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
    if (evento.tipo === "favorita") {
      if (!this.biblioteca.favorita(sala, evento, usuario.id)) return error("No se pudo actualizar la favorita.");
      this.avisar({ favoritas: this.biblioteca.favoritas() });
      return;
    }
    if (evento.tipo === "momento") {
      if (!this.biblioteca.cambiarMomento(sala, evento)) return error("Revisá si la canción ya está en la playlist o si está llena.");
      this.avisar({ momento: evento.momento, temas: this.biblioteca.momento(evento.momento) });
      return;
    }
    if (evento.tipo === "recargar") {
      if (!iniciarRecarga(sala)) return error("La sala se acaba de actualizar. Esperá unos segundos.");
      this.guardar(sala);
      await this.ctx.storage.setAlarm(sala.recargaHasta);
      // La orden solo viaja a las pestañas actuales. Nunca se repite al reconectar.
      this.avisar({ recargar: usuario.nombre });
      return;
    }
    if (evento.tipo === "nuestra") {
      const tema = temaEspecial(this.historia);
      const vivo = temaEspecial(this.historia, true);
      const existente = sala.lista.find(t => t.url === vivo?.url);
      if (!tema || !escuchar(sala, [existente || tema])) return error("No se pudo agregar nuestra canción. Revisá si la cola está llena.");
      if (!existente && vivo) sala.lista.find(t => t.id === sala.actual).nuestra = true;
    } else if (evento.tipo === "alternativa") {
      if (!alternativa(sala, evento, this.historia)) return;
    } else if (evento.tipo === "escuchando") {
      if (!this.biblioteca.contar(sala, evento)) return;
    } else if (evento.tipo === "guardar") {
      if (!this.biblioteca.guardar(crypto.randomUUID(), evento.titulo, sala.lista)) return error("Agregá canciones y elegí un nombre.");
      conexion.send(JSON.stringify({ guardada: true }));
    } else if (evento.tipo === "olvidar") {
      if (typeof evento.id !== "string" || !this.biblioteca.quitar(evento.id)) return error("La playlist ya no existe.");
    } else if (["recuperar", "repetir", "escucharFavorita", "escucharMomento"].includes(evento.tipo)) {
      if (!this.biblioteca.reproducir(sala, evento)) return error("La selección no está disponible o la cola está llena.");
    } else if (!aplicar(sala, evento, usuario)) {
      if (["importar", "agregar"].includes(evento.tipo)) return error("La lista admite hasta 500 canciones. Quitá algunas para hacer lugar.");
      if (evento.tipo !== "fin") return error("La sala cambió. Volvé a intentarlo.");
      return;
    }
    if (evento.tipo === "importar") {
      this.biblioteca.guardar("yt:" + analizarLista(evento.url).id, evento.titulo || "Playlist de YouTube", evento.temas);
    }
    if (evento.tipo === "nota" && evento.sticker) sala.notas.at(-1).sticker = evento.sticker;
    if (evento.tipo === "borrarNota" || (evento.tipo === "nota" && sala.notas.length === 100)) this.adjuntos.limpiar(sala.notas);
    this.guardar(sala);
    if (evento.tipo === "agregar" || evento.tipo === "importar") {
      conexion.send(JSON.stringify({ agregada: true, cantidad: evento.tipo === "importar" ? evento.temas.length : 1 }));
    }
    this.difundir(sala, null, evento.tipo === "nota");
  }

  webSocketClose(conexion) { this.difundir(this.leer(), conexion); }
  webSocketError(conexion) { this.difundir(this.leer(), conexion); }
}
