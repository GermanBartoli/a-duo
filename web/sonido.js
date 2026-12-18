let contexto;
let activo = localStorage.getItem("plim") !== "no";
const boton = document.getElementById("sonido");

function mostrar() {
  boton.setAttribute("aria-pressed", String(activo));
  boton.setAttribute("aria-label", activo ? "Silenciar notitas" : "Activar sonido de notitas");
  boton.title = boton.getAttribute("aria-label");
  boton.querySelector("use").setAttribute("href", activo ? "#i-campana" : "#i-silencio");
}

function habilitar() {
  if (!activo || !window.AudioContext) return;
  contexto ??= new AudioContext();
  if (contexto.state === "suspended") contexto.resume().catch(() => {});
}

export function plim(especial = false) {
  if (!activo || contexto?.state !== "running") return;
  const inicio = contexto.currentTime;
  const notas = especial ? [[659, 0, .1], [831, .14, .09], [988, .28, .07], [1319, .48, .07]] : [[987.77, 0, .11], [1479.98, .055, .054]];
  for (const [frecuencia, retraso, volumen] of notas) {
    const tono = contexto.createOscillator();
    const nivel = contexto.createGain();
    const t = inicio + retraso;
    tono.frequency.value = frecuencia;
    nivel.gain.setValueAtTime(0, t);
    nivel.gain.linearRampToValueAtTime(volumen, t + .008);
    nivel.gain.exponentialRampToValueAtTime(.0001, t + .42);
    tono.connect(nivel).connect(contexto.destination);
    tono.start(t);
    tono.stop(t + .45);
  }
}

document.addEventListener("pointerdown", habilitar);
document.addEventListener("keydown", habilitar);
boton.onclick = () => {
  activo = !activo;
  localStorage.setItem("plim", activo ? "sí" : "no");
  mostrar();
  habilitar();
  if (activo) contexto?.resume().then(plim).catch(() => {});
};
mostrar();
