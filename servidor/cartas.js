// El calendario de la pareja sigue la hora argentina en los dos dispositivos.
export function diaArgentino(ahora) {
  return new Date(ahora - 3 * 3600000).toISOString().slice(0, 10);
}

export function diasJuntos(inicio, ahora) {
  return Math.max(0, (Date.parse(diaArgentino(ahora)) - Date.parse(inicio)) / 86400000);
}

export class Cartas {
  constructor(sql) {
    this.sql = sql;
    sql.exec("CREATE TABLE IF NOT EXISTS cartas (id TEXT PRIMARY KEY, autor INTEGER, apertura INTEGER, texto TEXT, leida INTEGER DEFAULT 0)");
  }

  // La sala comparte solo los sobres. El contenido se pide aparte.
  sobres() {
    return this.sql.exec("SELECT id,autor,apertura,leida FROM cartas ORDER BY apertura DESC").toArray();
  }

  guardar({ texto, apertura }, autor, ahora = Date.now()) {
    if (typeof texto !== "string" || !texto.trim() || texto.length > 3000 ||
        !Number.isSafeInteger(apertura) || apertura <= ahora || apertura > 253402300799999) return false;
    this.sql.exec("INSERT INTO cartas(id,autor,apertura,texto) VALUES(?,?,?,?)",
      crypto.randomUUID(), autor, apertura, texto.trim());
    return true;
  }

  abrir(id, lector, ahora = Date.now()) {
    if (typeof id !== "string") return;
    const carta = this.sql.exec("SELECT * FROM cartas WHERE id=?", id).toArray()[0];
    if (!carta || (carta.autor !== lector && carta.apertura > ahora)) return;
    if (carta.autor !== lector && !carta.leida) {
      this.sql.exec("UPDATE cartas SET leida=1 WHERE id=?", id);
    }
    return carta;
  }
}
