const el = id => document.getElementById(id);
const campos = ["texto", "enlace", "nombreLista", "contenidoCarta", "fechaCarta"];

function guardarBorradores(id) {
  try {
    const datos = { id, fecha: Date.now() };
    for (const campo of campos) datos[campo] = el(campo).value;
    sessionStorage.setItem("borradores", JSON.stringify(datos));
  } catch { /* La recarga también funciona con el almacenamiento desactivado. */ }
}

function recuperarBorradores(id) {
  try {
    const datos = JSON.parse(sessionStorage.getItem("borradores"));
    sessionStorage.removeItem("borradores");
    if (datos?.id !== id || Date.now() - datos.fecha > 120000) return;
    for (const campo of campos) {
      if (datos[campo] && !el(campo).value) el(campo).value = datos[campo];
    }
    if (datos.nombreLista) {
      el("guardar").hidden = false;
      el("nueva").setAttribute("aria-expanded", "true");
    }
  } catch { /* Los borradores son opcionales. */ }
}

export function iniciarActualizacion(enviar) {
  const boton = el("actualizar");
  const modal = el("actualizacion");
  const titulo = el("titulo-actualizacion");
  const detalle = el("detalle-actualizacion");
  const confirmar = el("confirmar");
  const despues = el("despues");
  let usuario, pendiente, espera, presentes = 0, recargando = false;

  function mostrar() {
    if (recargando) return;
    const ambos = presentes > 1;
    titulo.textContent = pendiente ? "Hay una nueva versión de A Dúo" :
      ambos ? "¿Actualizar las dos pantallas?" : "¿Actualizar la sala?";
    detalle.textContent = !presentes ? "Esperando a que se reconecte la sala…" :
      (ambos ? "La página se va a recargar para los dos." : "Se va a recargar tu pantalla.") +
      " La música puede cortarse unos segundos. Se conservan la playlist y las notitas.";
    despues.textContent = pendiente ? "Más tarde" : "Cancelar";
    confirmar.textContent = ambos ? "Actualizar ambas" : "Actualizar ahora";
    confirmar.disabled = !presentes || !!espera;
    if (!modal.open) modal.showModal();
  }

  function error(texto) {
    clearTimeout(espera);
    espera = null;
    confirmar.disabled = !presentes;
    despues.disabled = false;
    detalle.textContent = texto;
  }

  modal.oncancel = evento => { if (espera || recargando) evento.preventDefault(); };
  boton.onclick = mostrar;
  despues.onclick = () => modal.close();
  confirmar.onclick = () => {
    if (!enviar("recargar")) return error("Esperá a que se reconecte la sala.");
    confirmar.disabled = despues.disabled = true;
    espera = setTimeout(() => error("La sala no respondió. Volvé a intentarlo."), 6000);
  };

  return {
    conectar(id) {
      usuario = id;
      recuperarBorradores(id);
    },
    presencia(cantidad) {
      boton.disabled = !cantidad || recargando;
      if (cantidad === presentes) return;
      presentes = cantidad;
      if (modal.open) mostrar();
    },
    comprobar(edicion) {
      if (!edicion || edicion === __EDICION__ || edicion === pendiente) return;
      pendiente = edicion;
      modal.classList.add("nuevaVersion");
      boton.classList.add("pendiente");
      boton.title = "Nueva versión disponible";
      boton.setAttribute("aria-label", "Actualizar la sala a la nueva versión");
      mostrar();
    },
    recargar(nombre) {
      if (recargando) return;
      recargando = true;
      clearTimeout(espera);
      modal.classList.add("recargando");
      titulo.textContent = "Actualizando A Dúo…";
      detalle.textContent = nombre + " pidió actualizar la sala.";
      el("acciones-actualizacion").hidden = true;
      if (!modal.open) modal.showModal();
      guardarBorradores(usuario);
      setTimeout(() => location.reload(), document.hidden ? 0 : 650);
    },
    error
  };
}
