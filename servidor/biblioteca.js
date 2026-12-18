import { aplicar } from "./estado.js";

export class Biblioteca {
  constructor(sql) {
    this.sql = sql;
    sql.exec("CREATE TABLE IF NOT EXISTS listas (id TEXT PRIMARY KEY, titulo TEXT, cantidad INTEGER, imagen TEXT, temas TEXT, fecha INTEGER)");
    sql.exec("CREATE TABLE IF NOT EXISTS escuchas (id TEXT PRIMARY KEY, tema TEXT, veces INTEGER, fecha INTEGER)");
  }

  resumen() {
    const listas = this.sql.exec("SELECT id, titulo, cantidad, imagen FROM listas ORDER BY fecha DESC LIMIT 100").toArray();
    const top = this.sql.exec("SELECT id, tema, veces FROM escuchas ORDER BY veces DESC, fecha DESC LIMIT 5").toArray()
      .map(fila => ({ ...JSON.parse(fila.tema), id: fila.id, veces: fila.veces }));
    return { listas, top };
  }

  guardar(id, titulo, temas) {
    if (typeof titulo !== "string" || !titulo.trim() || !temas.length) return false;
    this.sql.exec("INSERT OR REPLACE INTO listas VALUES (?,?,?,?,?,?)", id, titulo.trim().slice(0, 80),
      temas.length, temas[0].imagen, JSON.stringify(temas), Date.now());
    return true;
  }

  quitar(id) {
    return this.sql.exec("DELETE FROM listas WHERE id=?", id).rowsWritten === 1;
  }

  contar(sala, evento) {
    if (!sala.suena || sala.registrada || sala.actual !== evento.id || evento.version !== sala.version) return false;
    const tema = sala.lista.find(t => t.id === evento.id);
    if (!tema) return false;
    const clave = (tema.fuente === "Spotify" ? "s:" : "y:") + tema.codigo;
    this.sql.exec(`INSERT INTO escuchas VALUES (?,?,1,?)
      ON CONFLICT(id) DO UPDATE SET veces=veces+1, fecha=excluded.fecha, tema=excluded.tema`,
      clave, JSON.stringify(tema), Date.now());
    sala.registrada = true;
    return true;
  }

  reproducir(sala, evento) {
    const consulta = evento.tipo === "recuperar" ? "SELECT temas FROM listas WHERE id=?" : "SELECT tema FROM escuchas WHERE id=?";
    const fila = this.sql.exec(consulta, evento.id).toArray()[0];
    if (!fila) return false;
    const temas = fila.temas ? JSON.parse(fila.temas) : [JSON.parse(fila.tema)];
    // Si la lista ya está completa y en el mismo orden, reutilizarla.
    const indice = sala.lista.findIndex((_, i) => temas.every((t, j) => sala.lista[i+j]?.url === t.url));
    let id = sala.lista[indice]?.id;
    if (!id) {
      if (sala.lista.length + temas.length > 500) return false;
      const nuevos = temas.map(t => ({ ...t, id: crypto.randomUUID() }));
      sala.lista.push(...nuevos);
      id = nuevos[0].id;
    }
    return aplicar(sala, { tipo: "elegir", id });
  }
}
