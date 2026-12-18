import { aplicar } from "./estado.js";
import { cancion } from "./musica.js";

export function claveTema(tema) {
  return (tema.fuente === "Spotify" ? "s:" : "y:") + tema.codigo;
}

export const stickers = {
  abrazo: "Abrazo", beso: "Besito", amor: "Te quiero", dormir: "Buenas noches", feliz: "Qué alegría", extrano: "Te extraño"
};

export function temaEspecial(config, enVivo = false) {
  const url = enVivo ? config.enVivo : config.url;
  return cancion(url, { title: config.titulo + (enVivo ? " (en vivo)" : ""), author_name: config.artista });
}

// Si el video oficial falla en un equipo, cambiar la misma reproducción una sola vez.
export function alternativa(sala, evento, config) {
  const indice = sala.lista.findIndex(t => t.id === sala.actual);
  const anterior = sala.lista[indice];
  if (!anterior?.nuestra || !sala.suena || evento.id !== sala.actual ||
      evento.version !== sala.version || anterior.url !== temaEspecial(config)?.url) return false;
  const tema = temaEspecial(config, true);
  if (!tema || tema.url === anterior.url) return false;
  sala.lista[indice] = tema;
  return aplicar(sala, { tipo: "elegir", id: tema.id });
}

export function escuchar(sala, temas) {
  if (!temas?.length) return false;
  const indice = sala.lista.findIndex((_, i) => temas.every((t, j) => {
    const anterior = sala.lista[i + j];
    return anterior && anterior.codigo === t.codigo && (anterior.fuente === "Spotify") === (t.fuente === "Spotify");
  }));
  let id = sala.lista[indice]?.id;
  if (!id) {
    if (sala.lista.length + temas.length > 500) return false;
    const nuevos = temas.map(t => ({ ...t, id: crypto.randomUUID() }));
    sala.lista.push(...nuevos);
    id = nuevos[0].id;
  }
  return aplicar(sala, { tipo: "elegir", id });
}
