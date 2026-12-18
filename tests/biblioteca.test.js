import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { Biblioteca } from "../servidor/biblioteca.js";
import { aplicar, inicial } from "../servidor/estado.js";
import { cancion } from "../servidor/musica.js";

function preparar(t) {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  const biblioteca = new Biblioteca({
    exec(sql, ...args) {
      const orden = db.prepare(sql);
      if (sql.startsWith("SELECT")) return { toArray: () => orden.all(...args) };
      return { rowsWritten: orden.run(...args).changes };
    }
  });
  const sala = inicial();
  const tema = cancion("https://youtu.be/M7lc1UVf-VE");
  aplicar(sala, { tipo: "agregar", tema });
  return { sala, tema, biblioteca };
}

test("dos pantallas, una pausa y un salto cuentan como una sola escucha", t => {
  const { sala, tema, biblioteca } = preparar(t);
  const informar = () => biblioteca.contar(sala, { id: tema.id, version: sala.version });
  assert.ok(informar());
  assert.equal(informar(), false);
  for (const tipo of ["pausa", "play", "buscar"]) {
    aplicar(sala, { tipo, segundos: 8, version: sala.version, id: tema.id });
    assert.equal(informar(), false);
  }
  assert.equal(biblioteca.resumen().top[0].veces, 1);
  aplicar(sala, { tipo: "elegir", id: tema.id });
  assert.ok(informar());
  assert.equal(biblioteca.resumen().top[0].veces, 2);
});

test("una playlist se puede volver a escuchar sin duplicarla ni perderla al vaciar la cola", t => {
  const { sala, tema, biblioteca } = preparar(t);
  assert.ok(biblioteca.guardar("lista", "Canciones", sala.lista));
  assert.equal(biblioteca.resumen().listas[0].cantidad, 1);
  const evento = { tipo: "recuperar", id: "lista" };
  assert.ok(biblioteca.reproducir(sala, evento));
  assert.equal(sala.lista.length, 1);
  aplicar(sala, { tipo: "quitar", id: tema.id });
  assert.ok(biblioteca.reproducir(sala, evento));
  assert.equal(sala.lista[0].url, tema.url);
  assert.ok(sala.suena);
  assert.ok(biblioteca.quitar("lista"));
  assert.equal(biblioteca.resumen().listas.length, 0);
  assert.equal(sala.lista.length, 1);
});

test("el ranking ignora intentos sin reproducción, agrupa YouTube y Music y conserva el acceso al tema", t => {
  const { sala, tema, biblioteca } = preparar(t);
  assert.equal(biblioteca.contar(sala, { id: "otro", version: sala.version }), false);
  assert.equal(biblioteca.resumen().top.length, 0);
  biblioteca.contar(sala, { id: tema.id, version: sala.version });
  aplicar(sala, { tipo: "quitar", id: tema.id });
  const music = cancion("https://music.youtube.com/watch?v=M7lc1UVf-VE");
  aplicar(sala, { tipo: "agregar", tema: music });
  biblioteca.contar(sala, { id: music.id, version: sala.version });
  const { top } = biblioteca.resumen();
  assert.equal(top.length, 1);
  assert.equal(top[0].veces, 2);
  aplicar(sala, { tipo: "quitar", id: music.id });
  assert.ok(biblioteca.reproducir(sala, { tipo: "repetir", id: top[0].id }));
  assert.equal(sala.lista[0].codigo, tema.codigo);
});
