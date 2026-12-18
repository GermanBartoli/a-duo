export function inicial() {
  return { lista: [], notas: [], actual: null, version: 0, suena: false, posicion: 0, desde: 0 };
}

export function posicion(sala, ahora) {
  return sala.posicion + (sala.suena ? Math.max(0, ahora - sala.desde) / 1000 : 0);
}

// Las dos pestañas pueden desconectarse a la vez durante una actualización.
export function iniciarRecarga(sala, ahora = Date.now()) {
  if (sala.recargaHasta > ahora) return false;
  sala.recargaHasta = ahora + 12000;
  return true;
}

export function pausarSiVacia(sala, ahora = Date.now()) {
  if (!sala.suena || sala.recargaHasta > ahora) return false;
  return aplicar(sala, { tipo: "pausa", id: sala.actual, version: sala.version }, null, ahora);
}

function mover(sala, id, suena, segundos, ahora) {
  sala.terminada = false;
  if (id !== sala.actual) sala.registrada = false;
  if (id !== sala.actual || segundos === 0) sala.directo = false;
  Object.assign(sala, { actual: id, suena, posicion: segundos, desde: ahora, version: sala.version + 1 });
}

// Solo el servidor asigna identidades, fechas y versiones de reproducción.
export function aplicar(sala, evento, usuario, ahora = Date.now()) {
  const { tipo, id, segundos } = evento;
  const indice = sala.lista.findIndex(t => t.id === id);
  if (tipo === "nota") {
    if (typeof evento.texto !== "string" || !evento.texto.trim() || evento.texto.length > 500) return false;
    sala.notas.push({ id: crypto.randomUUID(), autor: usuario.id, nombre: usuario.nombre, texto: evento.texto.trim(), fecha: ahora });
    sala.notas = sala.notas.slice(-100);
  } else if (tipo === "borrarNota") {
    const i = sala.notas.findIndex(n => n.id === id && n.autor === usuario.id);
    if (i === -1) return false;
    sala.notas.splice(i, 1);
  } else if (tipo === "agregar" || tipo === "importar") {
    const temas = tipo === "importar" ? evento.temas : [evento.tema];
    if (!temas?.length || !temas.every(Boolean) || sala.lista.length + temas.length > 500) return false;
    sala.lista.push(...temas);
    if (!sala.actual || sala.terminada) mover(sala, temas[0].id, true, 0, ahora);
  } else if (tipo === "quitar" && indice >= 0) {
    sala.lista.splice(indice, 1);
    if (id === sala.actual) {
      const siguiente = sala.lista[indice];
      mover(sala, siguiente?.id ?? sala.lista.at(-1)?.id ?? null, !!siguiente && sala.suena, 0, ahora);
    }
  } else if (tipo === "elegir" && indice >= 0) {
    sala.registrada = false;
    mover(sala, id, true, 0, ahora);
  } else if (id && sala.actual === id && evento.version === sala.version) {
    if (tipo === "fin" && sala.suena) {
      sala.registrada = false;
      const siguiente = sala.lista[indice + 1];
      mover(sala, siguiente?.id ?? id, !!siguiente, 0, ahora);
      sala.terminada = !siguiente;
    } else if (tipo === "pausa" || tipo === "play") {
      const alAire = sala.directo && sala.posicion === 0;
      mover(sala, id, tipo === "play", alAire ? 0 : posicion(sala, ahora), ahora);
      if (alAire) sala.directo = true;
    } else if (tipo === "vivo") {
      mover(sala, id, true, 0, ahora);
      sala.directo = true;
    } else if (tipo === "buscar" && Number.isFinite(segundos) && segundos >= 0 && segundos < (evento.directo === true ? 1e9 : 86400)) {
      mover(sala, id, sala.suena, segundos, ahora);
      sala.directo = evento.directo === true;
    } else return false;
  } else return false;
  return true;
}
