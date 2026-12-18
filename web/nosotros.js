import { diasJuntos } from "../servidor/cartas.js";
import { analizar } from "../servidor/musica.js";
import { plim } from "./sonido.js";

const el = id => document.getElementById(id);
const fechaLarga = new Intl.DateTimeFormat("es-AR", { dateStyle: "long", timeZone: "UTC" });
const fechaCarta = new Intl.DateTimeFormat("es-AR", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Argentina/Buenos_Aires" });
const campo = hora => new Date(hora - 10800000).toISOString().slice(0,16);

export function iniciarNosotros(enviar, mensaje, ahora, icono) {
  let yo, nombres, historia, sobres = [], enviadas = false, temporizador, aviso, conectados, ultimoExtraño;
  const editor = el("editor");
  const error = editor.querySelector(".falla");
  const efecto = el("efecto");

  function pagina() {
    const juntos = location.hash === "#nosotros";
    document.body.classList.toggle("juntos", juntos);
    document.title = "A Dúo · " + (juntos ? "Nosotros" : "Nuestra sala");
    el(juntos ? "irSala" : "irNosotros").removeAttribute("aria-current");
    el(juntos ? "irNosotros" : "irSala").setAttribute("aria-current", "page");
    window.scrollTo(0, 0);
    if (!juntos) el("notas").scrollTop = el("notas").scrollHeight;
  }
  window.addEventListener("hashchange", pagina);
  pagina();
  document.querySelectorAll("[data-cerrar]").forEach(b => b.onclick = () => b.closest("dialog").close());

  function mostrarSobres() {
    if (!historia) return;
    clearTimeout(temporizador);
    const hora = ahora();
    if (historia.inicio) el("contador").textContent = diasJuntos(historia.inicio, hora).toLocaleString("es-AR");
    const recibidas = sobres.filter(s => s.autor !== yo);
    const disponibles = recibidas.filter(s => s.apertura <= hora && !s.leida).length;
    el("irNosotros").classList.toggle("aviso", !!disponibles);
    el("recibidas").textContent = "Recibidas" + (disponibles ? " · " + disponibles : "");
    el("enviadas").setAttribute("aria-pressed", String(enviadas));
    el("recibidas").setAttribute("aria-pressed", String(!enviadas));
    const lista = enviadas ? sobres.filter(s => s.autor === yo) : recibidas;
    el("sinCartas").hidden = !!lista.length;
    const filas = lista.map(s => {
      const bloqueada = s.apertura > hora;
      const fila = document.createElement("li");
      const abrir = document.createElement("button");
      abrir.disabled = bloqueada && !enviadas;
      const info = document.createElement("span");
      info.textContent = bloqueada ? (enviadas ? "Programada" : "Se abre el") :
        s.leida ? "Leída" : enviadas ? "Entregada" : "Abrir cartita";
      const fecha = document.createElement("small");
      fecha.textContent = fechaCarta.format(s.apertura) + " · Argentina";
      info.append(fecha);
      abrir.append(icono(abrir.disabled ? "seguro" : "sobre"), info);
      abrir.onclick = () => enviar("abrirCarta", { id: s.id });
      fila.append(abrir);
      return fila;
    });
    el("sobres").replaceChildren(...filas);
    const medianoche = Math.floor((hora - 10800000) / 86400000 + 1) * 86400000 + 10800000;
    const siguiente = sobres.reduce((min, s) => s.apertura > hora ? Math.min(min, s.apertura) : min, medianoche);
    temporizador = setTimeout(mostrarSobres, siguiente - hora + 100);
  }
  document.addEventListener("visibilitychange", () => { if (!document.hidden) mostrarSobres(); });
  el("recibidas").onclick = () => { enviadas = false; mostrarSobres(); };
  el("enviadas").onclick = () => { enviadas = true; mostrarSobres(); };
  el("redactar").onclick = () => {
    if (!conectados) return mensaje("Esperá a que se conecte la sala.");
    el("fechaCarta").min = campo(ahora() + 60000);
    if (!el("fechaCarta").value) el("fechaCarta").value = campo(ahora() + 86400000);
    error.textContent = "";
    editor.showModal();
  };
  el("sellar").onsubmit = e => {
    e.preventDefault();
    const texto = el("contenidoCarta").value.trim();
    const apertura = Date.parse(el("fechaCarta").value + ":00-03:00");
    if (!texto || apertura <= ahora()) { error.textContent = "Escribí tu carta y elegí un momento futuro."; return; }
    if (!enviar("carta", { texto, apertura })) { error.textContent = "Esperá a que vuelva la conexión."; return; }
    el("programar").disabled = true;
  };

  function gesto(tipo, autor) {
    clearTimeout(aviso);
    const mio = autor === yo;
    const nombre = nombres[autor];
    const texto = document.createElement("strong");
    const detalle = tipo === "abrazo" ? "un abrazo" : "un besito";
    texto.textContent = tipo === "extrano" ? (mio ? "Le mandaste un «Te extraño»" : nombre + " te extraña") :
      mio ? "Mandaste " + detalle : nombre + " te mandó " + detalle;
    efecto.dataset.tipo = tipo;
    const dibujo = document.createElement("div");
    dibujo.className = "dibujo";
    if (tipo === "abrazo") {
      for (let i = 0; i < 2; i++) {
        const gato = document.createElement("i");
        gato.append(document.createElement("b"));
        dibujo.append(gato);
      }
    }
    dibujo.append(icono(tipo === "beso" ? "labios" : "corazon"));
    efecto.replaceChildren(dibujo, texto);
    for (let i = 0; i < 9; i++) {
      const part = icono(tipo === "beso" && i % 2 ? "labios" : "corazon");
      part.style.setProperty("--x", (i - 4) * 36 + "px");
      part.style.animationDelay = i % 3 * .18 + "s";
      efecto.append(part);
    }
    efecto.hidden = false;
    if (!mio) {
      if (tipo === "abrazo" && !document.hidden) navigator.vibrate?.([160, 80, 240]);
      if (tipo === "extrano") plim(true);
    }
    aviso = setTimeout(() => { efecto.hidden = true; }, tipo === "extrano" ? 4400 : 2700);
  }
  document.querySelectorAll("[data-gesto]").forEach(b => {
    b.onclick = () => enviar("gesto", { gesto: b.dataset.gesto });
  });
  el("tocarNuestra").onclick = () => {
    if (el("tocarNuestra").dataset.actual === "si") el("play").click();
    else enviar("nuestra");
  };

  return {
    desconectar() { conectados = 0; el("programar").disabled = false; },
    sincronizar: mostrarSobres,
    recibir(dato) {
      if (dato.yo) {
        yo = dato.yo.id;
        nombres = dato.nombres;
        historia = dato.historia;
        if (!historia) return;
        el("nombres").textContent = nombres.join("  ♥  ");
        if (historia.inicio) el("desde").textContent = "Desde el " + fechaLarga.format(Date.parse(historia.inicio));
        el("nuestroTema").textContent = historia.titulo || "Sin configurar";
        el("artista").textContent = historia.artista || "";
        el("tocarNuestra").disabled = !historia.url;
      }
      if (dato.sala && historia) {
        conectados = dato.presentes.length;
        const tema = dato.sala.lista.find(t => t.id === dato.sala.actual);
        const enVivo = !!tema && tema.codigo === analizar(historia.enVivo)?.codigo;
        const actual = enVivo || (!!tema && tema.codigo === analizar(historia.url)?.codigo);
        el("artista").textContent = (historia.artista || "") + (enVivo ? " · En vivo" : "");
        const pausa = actual && dato.sala.suena;
        const boton = el("tocarNuestra");
        boton.dataset.actual = actual ? "si" : "no";
        boton.setAttribute("aria-label", (pausa ? "Pausar" : "Reproducir") + " nuestra canción");
        boton.querySelector("use").setAttribute("href", pausa ? "#i-pausa" : "#i-play");
        el("dedicada").classList.toggle("sonando", pausa);
        const nota = dato.sala.notas.at(-1);
        if (nota?.sticker === "extrano" && ultimoExtraño !== nota.id && dato.nuevaNota) {
          ultimoExtraño = nota.id;
          gesto("extrano", nota.autor);
        }
      }
      if (dato.gesto) gesto(dato.gesto, dato.autor);
      if (dato.sobres) {
        sobres = dato.sobres;
        mostrarSobres();
        if (dato.remitente != null && dato.remitente !== yo) mensaje("Tenés una cartita sorpresa en Nosotros.");
      }
      if (dato.accion === "carta") { error.textContent = dato.error; el("programar").disabled = false; }
      if (dato.sellada) {
        editor.close();
        el("sellar").reset();
        el("programar").disabled = false;
        enviadas = true;
        mensaje("Cartita sellada. Se abrirá en la fecha que elegiste.");
      }
      if (dato.carta) {
        el("deQuien").textContent = "De " + nombres[dato.carta.autor] + " para " + nombres[1 - dato.carta.autor];
        el("cuerpoCarta").textContent = dato.carta.texto;
        el("lectura").showModal();
      }
    }
  };
}
