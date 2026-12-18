export function analizar(valor) {
  if (typeof valor !== "string" || valor.length > 1600) return;
  let url;
  try { url = new URL(valor.trim()); } catch { return; }
  if (!["https:", "http:"].includes(url.protocol) || url.username || url.password || url.port) return;
  const dominio = url.hostname.replace(/^www\./, "");
  const ruta = url.pathname;
  if (dominio === "open.spotify.com") {
    const codigo = ruta.match(/^\/(?:intl-[a-z-]+\/)?(?:embed\/)?track\/([a-zA-Z0-9]{22})\/?$/)?.[1];
    if (codigo) return { codigo, fuente: "Spotify", url: "https://open.spotify.com/track/" + codigo };
    return;
  }
  let codigo;
  if (dominio === "youtu.be") codigo = ruta.split("/")[1];
  else if (["youtube.com", "m.youtube.com", "music.youtube.com", "youtube-nocookie.com"].includes(dominio)) {
    codigo = ruta === "/watch" ? url.searchParams.get("v") : ruta.match(/^\/(?:shorts|embed|live)\/([\w-]+)\/?$/)?.[1];
  }
  if (!codigo || !/^[\w-]{11}$/.test(codigo)) return;
  const music = dominio === "music.youtube.com";
  return { codigo, fuente: music ? "YouTube Music" : "YouTube",
    url: (music ? "https://music" : "https://www") + ".youtube.com/watch?v=" + codigo };
}

export async function consultar(valor) {
  const tema = analizar(valor);
  if (!tema) return;
  const spotify = tema.fuente === "Spotify";
  const consulta = spotify ? "https://open.spotify.com/oembed?url=" : "https://www.youtube.com/oembed?format=json&url=";
  const url = tema.url.replace("music.youtube.com", "www.youtube.com");
  const datos = await fetch(consulta + encodeURIComponent(url), {
    credentials: "omit", redirect: "error", signal: AbortSignal.timeout(4000)
  }).then(r => r.ok ? r.json() : {}).catch(() => ({}));
  return { title: datos.title, author_name: datos.author_name, thumbnail_url: datos.thumbnail_url };
}

export function cancion(valor, datos) {
  const tema = analizar(valor);
  if (!tema) return;
  const spotify = tema.fuente === "Spotify";
  if (!datos || typeof datos !== "object") datos = {};
  return { ...tema, id: crypto.randomUUID(), titulo: (typeof datos.title === "string" && datos.title || tema.fuente + " · " + tema.codigo).slice(0, 150),
    artista: (typeof datos.author_name === "string" ? datos.author_name : "").slice(0, 80),
    imagen: spotify ? (typeof datos.thumbnail_url === "string" && /^https:\/\/i\.scdn\.co\/image\/[a-z0-9]+$/i.test(datos.thumbnail_url) ? datos.thumbnail_url : "")
      : "https://i.ytimg.com/vi/" + tema.codigo + "/mqdefault.jpg" };
}
