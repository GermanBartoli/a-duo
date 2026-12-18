export const limite = 8 * 1024 * 1024;
const bloque = 512 * 1024;

export function formatoValido(tipo, datos) {
  if (!datos.length || datos.length > limite) return false;
  const firma = String.fromCharCode(...datos.slice(0, 12));
  switch (tipo) {
    case "image/jpeg": return firma.startsWith("\xff\xd8\xff");
    case "image/png": return firma.startsWith("\x89PNG\r\n\x1a\n");
    case "image/gif": return /^GIF8[79]a/.test(firma);
    case "image/webp": return firma.startsWith("RIFF") && firma.endsWith("WEBP");
    case "audio/webm": return firma.startsWith("\x1a\x45\xdf\xa3");
    case "audio/mp4": return firma.slice(4,8) === "ftyp";
    case "audio/ogg": return firma.startsWith("OggS");
    default: return false;
  }
}

export class Adjuntos {
  constructor(sql) {
    this.sql = sql;
    sql.exec("CREATE TABLE IF NOT EXISTS adjuntos (id TEXT, parte INTEGER, datos BLOB, PRIMARY KEY(id, parte))");
  }

  guardar(id, datos) {
    for (let i = 0; i < datos.length; i += bloque) {
      this.sql.exec("INSERT INTO adjuntos VALUES (?,?,?)", id, i / bloque, datos.slice(i, i + bloque));
    }
  }

  limpiar(notas) {
    const conservar = notas.filter(n => n.adjunto).map(n => n.id);
    this.sql.exec("DELETE FROM adjuntos WHERE id NOT IN (SELECT value FROM json_each(?))", JSON.stringify(conservar));
  }

  servir(nota, rango) {
    if (!nota?.adjunto) return new Response(null, { status: 404 });
    const total = nota.tamano;
    const headers = new Headers({
      "Content-Type": nota.adjunto, "Cache-Control": "private, no-store", "Accept-Ranges": "bytes",
      "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'; sandbox",
      "Cross-Origin-Resource-Policy": "same-origin"
    });
    // Safari puede pedir los mensajes de voz por tramos.
    let desde = 0, hasta = total - 1;
    if (rango) {
      const partes = /^bytes=(\d*)-(\d*)$/.exec(rango);
      if (partes) {
        desde = partes[1] ? Number(partes[1]) : Math.max(0, total - Number(partes[2]));
        if (partes[1] && partes[2]) hasta = Math.min(hasta, Number(partes[2]));
      }
      if (!partes || desde > hasta) {
        headers.set("Content-Range", "bytes */" + total);
        return new Response(null, { status: 416, headers });
      }
      headers.set("Content-Range", "bytes " + desde + "-" + hasta + "/" + total);
    }
    const salida = new Uint8Array(hasta - desde + 1);
    const filas = this.sql.exec("SELECT parte,datos FROM adjuntos WHERE id=? AND parte BETWEEN ? AND ?",
      nota.id, Math.floor(desde / bloque), Math.floor(hasta / bloque)).toArray();
    for (const { parte, datos } of filas) {
      const inicio = parte * bloque;
      salida.set(new Uint8Array(datos).subarray(Math.max(0, desde - inicio), hasta - inicio + 1), Math.max(0, inicio - desde));
    }
    return new Response(salida, { status: rango ? 206 : 200, headers });
  }
}
