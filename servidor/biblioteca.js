import { claveTema, escuchar } from "./detalles.js";
import { seleccion } from "./momentos.js";

export class Biblioteca {
  constructor(sql) {
    this.sql = sql;
    sql.exec("CREATE TABLE IF NOT EXISTS favoritas (autor INTEGER, clave TEXT, tema TEXT, fecha INTEGER, PRIMARY KEY(autor,clave))");
    sql.exec("CREATE TABLE IF NOT EXISTS momentos (id TEXT PRIMARY KEY, temas TEXT)");
    sql.exec("CREATE TABLE IF NOT EXISTS listas (id TEXT PRIMARY KEY, titulo TEXT, cantidad INTEGER, imagen TEXT, temas TEXT, fecha INTEGER)");
    sql.exec("CREATE TABLE IF NOT EXISTS escuchas (id TEXT PRIMARY KEY, tema TEXT, veces INTEGER, fecha INTEGER)");
  }

  favoritas() {
    return this.sql.exec("SELECT autor,clave,tema FROM favoritas ORDER BY fecha DESC").toArray()
      .map(f => ({ autor: f.autor, clave: f.clave, tema: JSON.parse(f.tema) }));
  }

  favorita(sala, evento, autor) {
    if (typeof evento.quitar === "string") {
      return this.sql.exec("DELETE FROM favoritas WHERE autor=? AND clave=?", autor, evento.quitar).rowsWritten > 0;
    }
    const tema = sala.lista.find(t => t.id === evento.id);
    if (!tema) return false;
    this.sql.exec("INSERT OR REPLACE INTO favoritas VALUES (?,?,?,?)", autor, claveTema(tema), JSON.stringify(tema), Date.now());
    return true;
  }

  momento(id) {
    const base = seleccion(id);
    if (!base) return;
    const fila = this.sql.exec("SELECT temas FROM momentos WHERE id=?", id).toArray()[0];
    return fila ? JSON.parse(fila.temas) : base;
  }

  cambiarMomento(sala, evento) {
    const temas = this.momento(evento.momento);
    if (!temas) return false;
    const actual = sala.lista.find(t => t.id === evento.id);
    if (typeof evento.quitar === "string") {
      const i = temas.findIndex(t => claveTema(t) === evento.quitar);
      if (i < 0) return false;
      temas.splice(i, 1);
    } else {
      if (!actual || temas.length >= 500 || temas.some(t => claveTema(t) === claveTema(actual))) return false;
      temas.push(actual);
    }
    this.sql.exec("INSERT OR REPLACE INTO momentos VALUES (?,?)", evento.momento, JSON.stringify(temas));
    return true;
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
    const clave = claveTema(tema);
    this.sql.exec(`INSERT INTO escuchas VALUES (?,?,1,?)
      ON CONFLICT(id) DO UPDATE SET veces=veces+1, fecha=excluded.fecha, tema=excluded.tema`,
      clave, JSON.stringify(tema), Date.now());
    sala.registrada = true;
    return true;
  }

  reproducir(sala, evento) {
    if (evento.tipo === "escucharFavorita") {
      const temas = this.favoritas().filter(f => f.autor === evento.autor && (!evento.clave || evento.clave === f.clave)).map(f => f.tema);
      return escuchar(sala, temas);
    }
    if (evento.tipo === "escucharMomento") {
      const temas = this.momento(evento.momento);
      return escuchar(sala, evento.clave ? temas?.filter(t => claveTema(t) === evento.clave) : temas);
    }
    if (typeof evento.id !== "string") return false;
    const consulta = evento.tipo === "recuperar" ? "SELECT temas FROM listas WHERE id=?" : "SELECT tema FROM escuchas WHERE id=?";
    const fila = this.sql.exec(consulta, evento.id).toArray()[0];
    if (!fila) return false;
    const temas = fila.temas ? JSON.parse(fila.temas) : [JSON.parse(fila.tema)];
    return escuchar(sala, temas);
  }
}
