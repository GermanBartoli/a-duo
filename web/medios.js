import { stickers } from "../servidor/detalles.js";
import { limite } from "../servidor/adjuntos.js";
const el = id => document.getElementById(id);

function sticker(tipo) {
  const figura = document.createElement("span");
  figura.className = "sticker " + tipo;
  figura.setAttribute("role", "img");
  figura.setAttribute("aria-label", stickers[tipo]);
  const cara = document.createElement("b");
  cara.textContent = { abrazo: "つ◕‿◕つ", beso: "˘ ³˘", amor: "♥‿♥", dormir: "ᵕ . ᵕ", feliz: "◠ ∇ ◠", extrano: "╥ ﹏ ╥" }[tipo];
  const titulo = document.createElement("small");
  titulo.textContent = stickers[tipo];
  figura.append(cara, titulo);
  return figura;
}

export function contenido(nota) {
  if (nota.sticker) return sticker(nota.sticker);
  if (!nota.adjunto) {
    const texto = document.createElement("p");
    texto.textContent = nota.texto;
    return texto;
  }
  const url = "/api/adjuntos/" + nota.id;
  if (nota.adjunto.startsWith("audio/")) {
    const audio = document.createElement("audio");
    audio.controls = true;
    audio.preload = "none";
    audio.src = url;
    audio.setAttribute("aria-label", "Mensaje de voz de " + nota.nombre);
    return audio;
  }
  const boton = document.createElement("button");
  boton.className = "miniatura";
  const imagen = document.createElement("img");
  imagen.src = url;
  imagen.alt = "Ver foto o GIF de " + nota.nombre;
  imagen.loading = "lazy";
  boton.append(imagen);
  boton.onclick = () => {
    el("fotoGrande").querySelector("img").src = url;
    el("fotoGrande").showModal();
  };
  return boton;
}

export function iniciarMedios(enviar, mensaje) {
  const dialogo = el("medios");
  const vista = el("vista");
  const detalle = el("detalleMedio");
  const subir = el("subir");
  const parar = el("parar");
  let archivo, url, grabador, reloj, subiendo = false;
  function limpiar() {
    clearInterval(reloj);
    if (grabador?.state === "recording") grabador.stop();
    grabador?.stream.getTracks().forEach(t => t.stop());
    grabador = archivo = null;
    if (url) URL.revokeObjectURL(url);
    vista.replaceChildren();
  }
  dialogo.onclose = limpiar;
  dialogo.oncancel = e => { if (subiendo) e.preventDefault(); };
  function preparar(titulo) {
    limpiar();
    el("titulo-medios").textContent = titulo;
    detalle.textContent = "";
    parar.hidden = subir.hidden = true;
    dialogo.showModal();
  }
  function previsualizar(blob) {
    parar.hidden = true;
    if (!blob.size || blob.size > limite) {
      detalle.textContent = "Elegí un archivo de hasta 8 MB.";
      return;
    }
    archivo = blob;
    const audio = blob.type.startsWith("audio/");
    const medio = document.createElement(audio ? "audio" : "img");
    if (audio) medio.controls = true;
    else medio.alt = "Vista previa";
    url = URL.createObjectURL(blob);
    medio.src = url;
    vista.replaceChildren(medio);
    detalle.textContent = "";
    subir.hidden = false;
  }
  function foto(blob) {
    if (!blob) return;
    if (!["image/jpeg","image/png","image/webp","image/gif"].includes(blob.type)) return mensaje("Usá una imagen JPG, PNG, WebP o GIF.");
    preparar("Enviar foto o GIF");
    previsualizar(blob);
  }
  el("foto").onclick = () => el("archivo").click();
  el("archivo").onchange = e => { foto(e.target.files[0]); e.target.value = ""; };
  el("texto").onpaste = e => {
    if (e.clipboardData.files.length) { e.preventDefault(); foto(e.clipboardData.files[0]); }
  };
  el("voz").onclick = async () => {
    preparar("Mensaje de voz");
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      detalle.textContent = "Este navegador no permite grabar audio.";
      return;
    }
    detalle.textContent = "Esperando permiso para usar el micrófono…";
    let pista;
    try {
      pista = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!dialogo.open || archivo || grabador) { pista.getTracks().forEach(t => t.stop()); return; }
      const mimeType = ["audio/webm;codecs=opus","audio/mp4","audio/ogg;codecs=opus"].find(t => MediaRecorder.isTypeSupported(t));
      if (!mimeType) {
        pista.getTracks().forEach(t => t.stop());
        detalle.textContent = "Este navegador no ofrece un formato de audio compatible.";
        return;
      }
      const grabacion = grabador = new MediaRecorder(pista, { mimeType });
      const partes = [];
      grabacion.ondataavailable = e => partes.push(e.data);
      grabacion.onstop = () => {
        pista.getTracks().forEach(t => t.stop());
        if (grabador !== grabacion) return;
        clearInterval(reloj);
        previsualizar(new Blob(partes, { type: mimeType.split(";")[0] }));
      };
      grabacion.start();
      parar.hidden = false;
      const inicio = Date.now();
      detalle.textContent = "Grabando…";
      reloj = setInterval(() => {
        const s = Math.floor((Date.now() - inicio) / 1000);
        detalle.textContent = "Grabando · " + Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
        if (s >= 180) parar.click();
      }, 500);
    } catch {
      pista?.getTracks().forEach(t => t.stop());
      limpiar();
      detalle.textContent = "No se pudo grabar. Revisá el permiso del micrófono.";
    }
  };
  parar.onclick = () => {
    if (grabador?.state === "recording") grabador.stop();
    parar.hidden = true;
  };
  subir.onclick = async () => {
    if (!archivo || subiendo) return;
    const cancelar = dialogo.querySelector("[data-cerrar]");
    subiendo = subir.disabled = cancelar.disabled = true;
    detalle.textContent = "Enviando…";
    try {
      const respuesta = await fetch("/api/adjuntos", { method: "POST", body: archivo, redirect: "error" });
      if (respuesta.status !== 201) throw Error();
      dialogo.close();
    } catch {
      detalle.textContent = "No se pudo enviar. Revisá la conexión o el formato y volvé a intentar.";
    } finally {
      subiendo = subir.disabled = cancelar.disabled = false;
    }
  };
  el("pegatinas").onclick = () => el("selector").showModal();
  for (const tipo of Object.keys(stickers)) {
    const b = document.createElement("button");
    b.append(sticker(tipo));
    b.onclick = () => { if (enviar("sticker", { sticker: tipo })) el("selector").close(); };
    el("galeria").append(b);
  }
}
