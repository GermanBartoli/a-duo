import { iniciarNosotros } from "./nosotros.js";
import { iniciarColeccion } from "./coleccion.js";
import { iniciarMedios, contenido } from "./medios.js";
import { iniciarPreferencias } from "./preferencias.js";
import { iniciarActualizacion } from "./actualizacion.js";
import { plim } from "./sonido.js";
import { analizarLista } from "../servidor/playlist.js";
import { consultar } from "../servidor/musica.js";
import { activar, actualizar, silenciar } from "./reproductor.js";

const el = id => document.getElementById(id);
const crear = (tipo, texto) => {
  const nodo = document.createElement(tipo);
  if (texto) nodo.textContent = texto;
  return nodo;
};
let socket, yo, sala, vencimiento, temporizador, ultimaLista, ultimasNotas;
let diferencia = 0, demora = 700, mejor = Infinity, respuesta = 0;

function mensaje(texto) {
  clearTimeout(temporizador);
  el("mensaje").textContent = texto;
  el("mensaje").hidden = false;
  temporizador = setTimeout(() => { el("mensaje").hidden = true; }, 3800);
}

function enviar(tipo, datos = {}) {
  if (socket.readyState !== WebSocket.OPEN || !yo) {
    mensaje("Esperá a que se reconecte la sala.");
    return false;
  }
  socket.send(JSON.stringify({ tipo, version: sala?.version, id: sala?.actual, ...datos }));
  return true;
}

const actualizacion = iniciarActualizacion(enviar);
const nosotros = iniciarNosotros(enviar, mensaje, () => Date.now() + diferencia, icono);
const coleccion = iniciarColeccion(enviar, mensaje, boton, crear);
iniciarMedios(enviar, mensaje);
iniciarPreferencias();

function icono(nombre) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  const uso = document.createElementNS(svg.namespaceURI, "use");
  uso.setAttribute("href", "#i-" + nombre);
  svg.setAttribute("aria-hidden", "true");
  svg.append(uso);
  return svg;
}

function boton(etiqueta, accion, dibujo) {
  const boton = crear("button");
  boton.title = etiqueta;
  if (dibujo) boton.setAttribute("aria-label", etiqueta);
  boton.onclick = accion;
  if (dibujo) boton.append(icono(dibujo));
  return boton;
}

function lista() {
  const marca = sala.actual + sala.lista.map(t => t.id).join();
  if (marca === ultimaLista) return;
  ultimaLista = marca;
  el("cantidad").textContent = sala.lista.length === 1 ? "1 canción" : sala.lista.length + " canciones";
  el("vacia").hidden = !!sala.lista.length;
  const filas = sala.lista.map(tema => {
    const fila = crear("li");
    fila.className = "fila";
    const actual = tema.id === sala.actual;
    const tocar = boton("Reproducir " + tema.titulo, () => enviar("elegir", { id: tema.id }));
    tocar.className = actual ? "tema actual" : "tema";
    if (actual) tocar.setAttribute("aria-current", "true");
    const mini = crear("span");
    mini.className = "mini";
    mini.append(icono("musica"));
    if (tema.imagen) {
      const imagen = crear("img");
      imagen.alt = "";
      imagen.loading = "lazy";
      imagen.onerror = () => imagen.replaceWith(mini);
      imagen.src = tema.imagen;
      tocar.append(imagen);
    } else tocar.append(mini);
    const info = crear("span");
    info.append(crear("strong", tema.titulo), crear("small", [tema.fuente, tema.artista].filter(Boolean).join(" · ")));
    tocar.append(info);
    if (actual) tocar.append(icono("ondas"));
    fila.append(tocar, ...coleccion.botones(tema), boton("Quitar " + tema.titulo, () => enviar("quitar", { id: tema.id }), "borrar"));
    return fila;
  });
  el("canciones").replaceChildren(...filas);
}

function notas() {
  const marca = sala.notas.map(n => n.id).join();
  if (marca === ultimasNotas) return;
  ultimasNotas = marca;
  const historial = el("notas");
  const abajo = historial.scrollHeight - historial.scrollTop - historial.clientHeight < 70;
  el("sinNotas").hidden = !!sala.notas.length;
  const ids = new Set(sala.notas.map(n => n.id));
  for (const nodo of [...historial.children]) if (!ids.has(nodo.id)) nodo.remove();
  for (const nota of sala.notas) {
    if (el(nota.id)) continue;
    const fila = crear("article");
    fila.id = nota.id;
    const cabecera = crear("div", nota.nombre);
    const fecha = new Date(nota.fecha);
    const hora = crear("time", fecha.toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit" }));
    hora.dateTime = fecha.toISOString();
    hora.title = fecha.toLocaleString("es-AR");
    cabecera.append(hora);
    if (nota.autor === yo.id) {
      fila.className = "mia";
      cabecera.append(boton("Borrar mi notita", () => enviar("borrarNota", { id: nota.id }), "borrar"));
    }
    fila.append(cabecera, contenido(nota));
    historial.append(fila);
  }
  if (abajo || sala.notas.at(-1)?.autor === yo.id) historial.scrollTop = historial.scrollHeight;
  const nueva = sala.notas.at(-1);
  if (nueva && nueva.autor !== yo.id && Date.now() + diferencia - nueva.fecha < 4000 &&
      (document.body.classList.contains("juntos") || el("chat").getBoundingClientRect().top > innerHeight)) mensaje(nueva.nombre + " te dejó una notita.");
}

const posicion = () => sala.posicion + (sala.suena ? Math.max(0, Date.now() + diferencia - sala.desde) / 1000 : 0);
const reloj = () => enviar("reloj", { inicio: Date.now() });
function conectar() {
  const url = new URL("/vivo", location.href);
  url.protocol = location.protocol === "https:" ? "wss:" : "ws:";
  if (import.meta.env.DEV) url.search = location.search;
  socket = new WebSocket(url);
  socket.onmessage = ({ data }) => {
    const dato = JSON.parse(data);
    respuesta = Date.now();
    if (dato.yo) {
      yo = dato.yo;
      diferencia = dato.hora - Date.now();
      vencimiento = dato.vence;
      el("persona").textContent = yo.nombre;
      actualizacion.conectar(yo.id);
      demora = 700;
      mejor = Infinity;
      reloj();
    } else if (dato.eco) {
      actualizacion.comprobar(dato.edicion);
      const latencia = Date.now() - dato.eco;
      if (latencia < mejor) {
        diferencia = dato.hora + latencia / 2 - Date.now();
        mejor = latencia;
        nosotros.sincronizar();
      }
    } else if (dato.recargar) {
      actualizacion.recargar(dato.recargar);
    } else if (dato.accion === "recargar") {
      actualizacion.error(dato.error);
    } else if (dato.sala) {
      if (!sala && mejor === Infinity) diferencia = dato.hora - Date.now();
      sala = dato.sala;
      actualizacion.presencia(dato.presentes.length);
      el("estado").textContent = dato.presentes.length === 2 ? "Los dos en línea" : "En línea";
      el("estado").title = dato.presentes.join(" y ");
      el("estado").parentElement.classList.add("conectado");
      lista();
      notas();
      if (dato.nuevaNota && sala.notas.at(-1)?.sticker !== "extrano") plim();
      if (dato.biblioteca) biblioteca(dato.biblioteca);
      actualizar(sala, posicion, enviar);
    } else if (dato.guardada) {
      el("guardar").hidden = true;
      el("nueva").setAttribute("aria-expanded", "false");
      el("nombreLista").value = "";
      mensaje("Playlist guardada para los dos.");
    } else if (dato.agregada || ["agregar", "importar"].includes(dato.accion)) {
      pendiente(false);
      if (dato.agregada) el("enlace").value = "";
      if (dato.cantidad > 1) mensaje("Se agregaron " + dato.cantidad + " canciones disponibles.");
      el("error").hidden = !dato.error;
      el("error").textContent = dato.error || "";
    } else if (dato.error && !["carta", "momento"].includes(dato.accion)) mensaje(dato.error);
    nosotros.recibir(dato);
    coleccion.recibir(dato);
  };
  socket.onclose = ({ code }) => {
    actualizacion.presencia(0);
    nosotros.desconectar();
    silenciar();
    sala = yo = null;
    pendiente(false);
    el("estado").parentElement.classList.remove("conectado");
    el("estado").textContent = "Reconectando…";
    if (code === 4001 || Date.now() + diferencia > vencimiento) return location.reload();
    setTimeout(conectar, demora);
    demora = Math.min(10000, demora * 2);
  };
}
function comprobar() {
  if (!yo) return;
  if (Date.now() - respuesta > 60000) socket.close();
  else reloj();
}
setInterval(comprobar, 20000);
document.addEventListener("visibilitychange", () => { if (!document.hidden) comprobar(); });
el("play").onclick = () => {
  if (!sala) return;
  if (!sala.suena) activar();
  enviar(sala.suena ? "pausa" : "play");
};
function cambiar(paso) {
  if (!sala) return;
  const tema = sala.lista[sala.lista.findIndex(t => t.id === sala.actual) + paso];
  if (tema) enviar("elegir", { id: tema.id });
}
el("anterior").onclick = () => cambiar(-1);
el("siguiente").onclick = () => cambiar(1);
function pendiente(valor) {
  el("agregar").querySelector("button").disabled = valor;
  el("agregar").querySelector("button span").textContent = valor ? "Buscando…" : "Agregar";
  el("enlace").readOnly = valor;
}
el("agregar").onsubmit = async e => {
  e.preventDefault();
  el("error").hidden = true;
  if (el("enlace").readOnly) return;
  pendiente(true);
  const url = el("enlace").value;
  const playlist = analizarLista(url);
  if (playlist) {
    try {
      const respuesta = await fetch("/api/lista?id=" + playlist.id, { signal: AbortSignal.timeout(14000) });
      const datos = await respuesta.json();
      if (!respuesta.ok || !datos.temas?.length) throw Error(datos.error || "YouTube no mostró canciones disponibles.");
      if (datos.parcial) throw Error("YouTube solo devolvió una parte de la lista. Probá con una playlist más corta.");
      if (!enviar("importar", { url, temas: datos.temas, titulo: datos.titulo })) pendiente(false);
    } catch (error) {
      pendiente(false);
      el("error").hidden = false;
      el("error").textContent = error.name === "Error" ? error.message : "No pudimos leer la playlist. Volvé a intentarlo.";
    }
    return;
  }
  const datos = await consultar(url);
  if (!enviar("agregar", { url, datos })) pendiente(false);
};
el("escribir").onsubmit = e => {
  e.preventDefault();
  const texto = el("texto").value.trim();
  if (texto && enviar("nota", { texto })) el("texto").value = "";
  el("texto").focus();
};
el("corazon").onclick = () => {
  const campo = el("texto");
  if (campo.value.length < 499) campo.setRangeText("❤️", campo.selectionStart, campo.selectionEnd, "end");
  campo.focus();
};
el("copiar").onclick = async () => {
  try { await navigator.clipboard.writeText(location.origin + "/" + (location.hash === "#nosotros" ? "#nosotros" : "")); mensaje("Enlace de la sala copiado."); }
  catch { mensaje("Copiá el enlace desde la barra del navegador."); }
};
let ultimaBiblioteca;
function biblioteca(datos) {
  const marca = JSON.stringify(datos);
  if (marca === ultimaBiblioteca) return;
  ultimaBiblioteca = marca;
  for (const tipo of ["listas", "top"]) {
    const guardada = tipo === "listas";
    el(guardada ? "sinListas" : "sinTop").hidden = !!datos[tipo].length;
    const filas = datos[tipo].map((item, i) => {
      const fila = crear("li");
      fila.className = "fila";
      const tocar = boton("Escuchar " + item.titulo, () => {
        enviar(guardada ? "recuperar" : "repetir", { id: item.id });
      });
      tocar.className = "tema";
      if (!guardada) tocar.append(crear("b", String(i+1)));
      if (item.imagen) {
        const imagen = crear("img");
        imagen.src = item.imagen;
        imagen.alt = "";
        imagen.loading = "lazy";
        imagen.onerror = () => imagen.remove();
        tocar.append(imagen);
      }
      const info = crear("span");
      const detalle = guardada ? (item.cantidad === 1 ? "1 canción" : item.cantidad + " canciones")
        : (item.veces === 1 ? "1 reproducción" : item.veces + " reproducciones");
      info.append(crear("strong", item.titulo), crear("small", detalle));
      tocar.append(info, icono("play"));
      fila.append(tocar);
      if (guardada) fila.append(boton("Eliminar playlist " + item.titulo, () => {
        if (confirm("¿Quitar «" + item.titulo + "» de sus playlists guardadas? La cola actual se conserva.")) {
          enviar("olvidar", { id: item.id });
        }
      }, "borrar"));
      return fila;
    });
    el(tipo).replaceChildren(...filas);
  }
}
el("nueva").onclick = () => {
  if (!sala?.lista.length) return mensaje("Primero agregá una canción.");
  const formulario = el("guardar");
  formulario.hidden = !formulario.hidden;
  el("nueva").setAttribute("aria-expanded", String(!formulario.hidden));
  if (!formulario.hidden) el("nombreLista").focus();
};
el("guardar").onsubmit = e => {
  e.preventDefault();
  enviar("guardar", { titulo: el("nombreLista").value.trim() });
};
conectar();
