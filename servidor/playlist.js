export function analizarLista(valor) {
  let url;
  try { url = new URL(valor); } catch { return; }
  if (!["https:", "http:"].includes(url.protocol) || url.username || url.password || url.port) return;
  const host = url.hostname.replace(/^www\./, "");
  if (!["music.youtube.com", "m.youtube.com", "youtube.com"].includes(host) || !/^\/playlist\/?$/.test(url.pathname)) return;
  const id = url.searchParams.get("list");
  if (!/^[\w-]{10,100}$/.test(id || "")) return;
  return { id, music: host === "music.youtube.com" };
}

// Lee solo las filas de la lista pública. Las recomendaciones no pertenecen a la cola.
export function extraerLista(html) {
  const marca = "var ytInitialData = ";
  const inicio = html.indexOf(marca);
  const fin = html.indexOf(";</script>", inicio);
  if (inicio < 0 || fin < 0) throw Error("Lista no disponible");
  const datos = JSON.parse(html.slice(inicio + marca.length, fin));
  const pestañas = datos.contents?.twoColumnBrowseResultsRenderer?.tabs ?? [];
  const bloques = pestañas[0]?.tabRenderer?.content?.sectionListRenderer?.contents ?? [];
  const temas = [];
  let parcial = false;
  for (const bloque of bloques) {
    const filas = bloque.itemSectionRenderer?.contents ?? [];
    for (const fila of filas) {
      for (const item of fila.playlistVideoListRenderer?.contents ?? [fila]) {
        if (item.continuationItemRenderer) parcial = true;
        const ficha = item.lockupViewModel;
        const video = item.playlistVideoRenderer;
        const codigo = ficha?.contentId ?? video?.videoId;
        if (!/^[\w-]{11}$/.test(codigo || "") || video?.isPlayable === false) continue;
        const meta = ficha?.metadata?.lockupMetadataViewModel;
        const autor = meta?.metadata?.contentMetadataViewModel?.metadataRows?.[0]?.metadataParts?.[0]?.text?.content;
        temas.push({ codigo, title: meta?.title?.content || video?.title?.runs?.[0]?.text,
          author_name: autor || video?.shortBylineText?.runs?.[0]?.text });
      }
    }
  }
  if (!temas.length) throw Error("Sin canciones públicas");
  return { temas, parcial, titulo: datos.metadata?.playlistMetadataRenderer?.title || "Playlist de YouTube" };
}

export async function importar(id) {
  if (!/^[\w-]{10,100}$/.test(id)) return new Response(null, { status: 400 });
  try {
    const respuesta = await fetch("https://www.youtube.com/playlist?list=" + id, {
      headers: { "User-Agent": "A-Duo/1.0", "Accept-Language": "es-AR,es;q=0.9" },
      redirect: "manual", signal: AbortSignal.timeout(10000)
    });
    if (!respuesta.ok) throw Error("Estado " + respuesta.status);
    const lector = respuesta.body.getReader();
    const decoder = new TextDecoder();
    let html = "";
    while (html.length < 6000000) {
      const { done, value } = await lector.read();
      if (done) break;
      html += decoder.decode(value, { stream: true });
    }
    await lector.cancel();
    return Response.json(extraerLista(html), { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return Response.json({ error: "YouTube no mostró las canciones. Verificá que la playlist sea pública o no listada." }, { status: 422 });
  }
}
