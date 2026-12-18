const cargando = new Map();
export function cargar(url, evento) {
  if (!cargando.has(url)) {
    cargando.set(url, new Promise((resolve, reject) => {
      const script = document.createElement("script");
      const limite = setTimeout(reject, 12000);
      window[evento] = api => { clearTimeout(limite); resolve(api); };
      script.src = url;
      script.onerror = reject;
      document.head.append(script);
    }).catch(() => { cargando.delete(url); throw Error("No se pudo cargar el reproductor."); }));
  }
  return cargando.get(url);
}

const elemento = id => document.getElementById(id);
const medio = elemento("medio");
let avisoEscucha, muestra, pendienteVivo = false, ultimaOrden = 0;
let reproductor, tema, generacion = 0, error = "", bloqueo = false, espera;
let estado, control, posicion, ultimoCambio = 0, ultimoAjuste = 0;
const ahora = () => performance.now();
const tiempo = segundos => Math.floor(segundos / 60) + ":" + String(Math.floor(segundos % 60)).padStart(2, "0");

function aviso() {
  const spotify = tema?.fuente === "Spotify";
  elemento("auxiliar").hidden = !tema || !(error || bloqueo || spotify);
  elemento("escuchar").hidden = !bloqueo || !!error;
  elemento("aviso").textContent = error || (spotify ? "Spotify puede reproducir solo un fragmento." : "");
  elemento("alternativa").hidden = !spotify && !error;
  elemento("alternativa").href = "https://www.youtube.com/results?search_query=" + encodeURIComponent(tema?.titulo || "");
}

function comprobarAudio() {
  clearTimeout(espera);
  if (estado.suena) espera = setTimeout(() => {
    if (estado.suena && !reproductor?.activo()) { bloqueo = true; aviso(); }
  }, 3400);
}

function esVivo() {
  return !!(reproductor?.vivo?.() || estado?.directo);
}

function buscar(segundos) {
  ultimaOrden = ahora();
  muestra = null;
  reproductor.buscar(segundos);
}

// Un salto en la barra propia del iframe también debe viajar a la otra pantalla.
function captarSalto() {
  if (!reproductor?.activo() || !estado.suena || !reproductor.duracion() || error) {
    if (!estado.suena) muestra = null;
    return false;
  }
  const t = ahora();
  const segundos = reproductor.actual();
  const anterior = muestra;
  muestra = { segundos, t };
  if (!anterior || t - ultimaOrden < 1800 || t - anterior.t > 10000 || segundos < 0) return false;
  const salto = segundos - anterior.segundos;
  if (Math.abs(salto) < 2.8 || Math.abs(salto - (t - anterior.t) / 1000) < 2.8) return false;
  ultimoAjuste = t;
  control("buscar", { segundos, directo: esVivo() });
  return true;
}

function ajustar(forzar = false) {
  if (!estado || !reproductor || error) return;
  const duracion = reproductor.duracion();
  // Hasta conocer la duración, un directo de YouTube también se presenta como un video de cero segundos.
  const vivo = esVivo();
  const listo = duracion > 0;
  if (vivo && estado.suena && (forzar || pendienteVivo) && reproductor.activo()) {
    pendienteVivo = false;
    if (estado.directo) {
      if (!estado.posicion && reproductor.alVivo) {
        muestra = null;
        ultimaOrden = ahora();
        reproductor.alVivo();
      } else if (Math.abs(posicion() - reproductor.actual()) > 1.5) buscar(posicion());
    }
  } else if (forzar) pendienteVivo = !!(estado.directo && estado.suena);
  const objetivo = posicion();
  if (!vivo && listo && objetivo >= duracion && estado.suena && reproductor.actual() > duracion - 1) {
    control("fin");
    return;
  }
  const desvio = Math.abs(objetivo - reproductor.actual());
  if (listo && !vivo && (forzar || (desvio > 1.2 && ahora() - ultimoAjuste > 4500 && reproductor.activo()))) {
    if (desvio > .35 && objetivo < duracion && (estado.suena || reproductor.actual() > 0)) buscar(objetivo);
    ultimoAjuste = ahora();
  }
  if (!forzar) return;
  ultimoCambio = ahora();
  if (estado.suena) {
    reproductor.play();
    comprobarAudio();
  } else if (reproductor.activo()) reproductor.pausa();
}

// Los ecos de nuestras órdenes no deben producir una nueva orden en el otro equipo.
function cambio(activo) {
  if (!estado) return;
  if (activo) { bloqueo = false; aviso(); }
  if (ahora() - ultimoCambio < 950) return;
  if (activo !== estado.suena && !bloqueo) control(activo ? "play" : "pausa");
}

async function montar(actual, turno) {
  const contenedor = document.createElement("div");
  medio.replaceChildren(contenedor);
  const spotify = actual.fuente === "Spotify";
  medio.classList.toggle("spotify", spotify);
  const vigente = () => turno === generacion;
  const listo = api => {
    if (!vigente()) { api.destruir(); return; }
    reproductor = api;
    ajustar(true);
  };
  const fallar = () => {
    if (!vigente()) return;
    if (actual.nuestra && estado?.suena) control("alternativa");
    error = "Este tema no se puede reproducir acá. Probá otro enlace.";
    aviso();
  };
  try {
    if (spotify) {
      const api = await cargar("https://open.spotify.com/embed/iframe-api/v1", "onSpotifyIframeApiReady");
      if (!vigente()) return;
      api.createController(contenedor, { uri: "spotify:track:" + actual.codigo, width: "100%", height: 152 }, c => {
        let datos = { isPaused: true, duration: 0, position: 0 }, arrancado = false;
        c.addListener("ready", () => listo({
          play: () => c.play(), pausa: () => c.pause(), buscar: s => c.seek(Math.floor(s)),
          duracion: () => datos.duration / 1000, actual: () => datos.position / 1000,
          activo: () => !datos.isPaused, destruir: () => c.destroy()
        }));
        c.addListener("playback_update", ({ data }) => {
          if (!vigente() || data.isBuffering) return;
          const previo = datos;
          datos = data;
          if (!data.isPaused) arrancado = true;
          if (arrancado && data.isPaused && estado.suena && previo.duration > 0 &&
              Math.max(data.position, previo.position) >= previo.duration - 700) {
            arrancado = false;
            control("fin");
          } else if (previo.isPaused !== data.isPaused) cambio(!data.isPaused);
        });
      });
    } else {
      await cargar("https://www.youtube.com/iframe_api", "onYouTubeIframeAPIReady");
      if (!vigente()) return;
      const yt = new window.YT.Player(contenedor, {
        width: "100%", height: "100%", videoId: actual.codigo,
        playerVars: { origin: location.origin, playsinline: 1, rel: 0 },
        events: {
          onReady: () => listo({
            play: () => yt.playVideo(), pausa: () => yt.pauseVideo(), buscar: s => yt.seekTo(s, true),
            vivo: () => yt.getVideoData?.()?.isLive || yt.getDuration() >= 86400,
            alVivo: () => yt.loadVideoById(actual.codigo),
            duracion: () => yt.getDuration(), actual: () => yt.getCurrentTime(),
            activo: () => yt.getPlayerState() === 1, destruir: () => yt.destroy()
          }),
          onAutoplayBlocked: () => { if (vigente() && estado.suena) { bloqueo = true; aviso(); } },
          onStateChange: ({ data }) => {
            if (!vigente() || !reproductor) return;
            if (data === 0 && estado.suena) control("fin");
            if (data === 1 || data === 2) cambio(data === 1);
          },
          onError: fallar
        }
      });
    }
  } catch { fallar(); }
}

export function actualizar(sala, obtenerPosicion, enviar) {
  const diferencia = estado?.version !== sala.version;
  estado = sala;
  control = enviar;
  posicion = obtenerPosicion;
  const indice = sala.lista.findIndex(t => t.id === sala.actual);
  const actual = sala.lista[indice];
  const play = elemento("play");
  play.disabled = !actual;
  play.setAttribute("aria-label", sala.suena ? "Pausar" : "Reproducir");
  play.querySelector("use").setAttribute("href", sala.suena ? "#i-pausa" : "#i-play");
  elemento("anterior").disabled = indice <= 0;
  elemento("siguiente").disabled = indice < 0 || !sala.lista[indice + 1];
  if (tema?.id !== actual?.id || (error && diferencia && sala.suena)) {
    generacion++;
    clearTimeout(espera);
    reproductor?.destruir();
    reproductor = null;
    tema = actual;
    muestra = null;
    pendienteVivo = false;
    error = "";
    bloqueo = false;
    medio.replaceChildren();
    medio.hidden = !tema;
    elemento("portada").hidden = !!tema;
    aviso();
    if (tema) montar(tema, generacion);
  } else if (diferencia) {
    bloqueo = false;
    aviso();
    ajustar(true);
  }
}

export function activar() {
  if (!reproductor) return;
  ultimoCambio = ahora();
  reproductor.play();
  if (estado?.suena) ajustar(true);
}

export function silenciar() {
  ultimoCambio = ahora();
  reproductor?.pausa();
  estado = null;
  generacion++;
  reproductor?.destruir();
  reproductor = tema = undefined;
  medio.replaceChildren();
  medio.hidden = true;
  elemento("portada").hidden = false;
  aviso();
  clearTimeout(espera);
}

elemento("escuchar").onclick = activar;
elemento("directo").onclick = () => control("vivo");
const progreso = elemento("progreso");
let moviendo = false;
progreso.oninput = () => { moviendo = true; elemento("inicio").textContent = tiempo(Number(progreso.value)); };
progreso.onchange = () => { moviendo = false; control("buscar", { segundos: Number(progreso.value) }); };
progreso.onblur = () => { moviendo = false; };
setInterval(() => {
  if (moviendo || !estado) return;
  const vivo = esVivo();
  elemento("directo").hidden = !vivo;
  progreso.parentElement.hidden = vivo;
  if (estado.suena && !estado.registrada && !error && reproductor?.activo() && avisoEscucha !== estado.version) {
    avisoEscucha = estado.version;
    control("escuchando");
  }
  if (captarSalto()) return;
  const total = Math.max(0, reproductor?.duracion() || 0);
  const actual = total ? Math.min(posicion(), total) : 0;
  progreso.disabled = !total;
  progreso.max = total || 1;
  progreso.value = actual;
  progreso.style.setProperty("--avance", (total ? actual / total * 100 : 0) + "%");
  elemento("inicio").textContent = tiempo(actual);
  elemento("duracion").textContent = tiempo(total);
  if (estado.suena && ahora() - ultimoCambio > 1600 && !bloqueo) ajustar();
}, 500);
