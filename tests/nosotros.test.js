import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { Cartas, diasJuntos } from "../servidor/cartas.js";
import { Biblioteca } from "../servidor/biblioteca.js";
import { Adjuntos, formatoValido, limite } from "../servidor/adjuntos.js";
import { alternativa, claveTema, escuchar, temaEspecial } from "../servidor/detalles.js";
import { inicial } from "../servidor/estado.js";
import { momentos, seleccion } from "../servidor/momentos.js";

function almacenamiento(t) {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  return {
    exec(sql, ...args) {
      const orden = db.prepare(sql);
      if (sql.startsWith("SELECT")) return { toArray: () => orden.all(...args) };
      return { rowsWritten: orden.run(...args).changes };
    },
  };
}

test("el contador cambia a medianoche de Argentina incluso en un año bisiesto", () => {
  assert.equal(diasJuntos("2024-02-28", Date.parse("2024-03-01T02:59:59Z")), 1);
  assert.equal(diasJuntos("2024-02-28", Date.parse("2024-03-01T03:00:00Z")), 2);
});

test("un sobre no revela el texto y solo el servidor determina cuándo se puede leer", (t) => {
  const cartas = new Cartas(almacenamiento(t));
  const datos = { apertura: 200, texto: "Para después", autor: 1 };
  assert.equal(cartas.guardar(datos, 0, 200), false);
  assert.equal(cartas.guardar({ ...datos, texto: " " }, 0, 100), false);
  assert.equal(cartas.guardar({ ...datos, texto: "x".repeat(3001) }, 0, 100), false);
  assert.ok(cartas.guardar(datos, 0, 100));
  const [sobre] = cartas.sobres();
  assert.equal(sobre.autor, 0);
  assert.ok(!Object.hasOwn(sobre, "texto"));
  assert.equal(cartas.abrir(sobre.id, 1, 199), undefined);
  assert.equal(cartas.abrir(sobre.id, 0, 199).texto, datos.texto);
  assert.equal(cartas.sobres()[0].leida, 0);
  assert.equal(cartas.abrir(sobre.id, 1, 200).texto, datos.texto);
  assert.equal(cartas.sobres()[0].leida, 1);
});

test("la canción elegida se reutiliza y cada persona administra solo sus favoritas", (t) => {
  const biblioteca = new Biblioteca(almacenamiento(t));
  const sala = inicial();
  const tema = temaEspecial({
    titulo: "Canción",
    artista: "Artista",
    url: "https://youtu.be/M7lc1UVf-VE",
  });
  assert.ok(escuchar(sala, [tema]));
  assert.ok(escuchar(sala, [tema]));
  assert.equal(sala.lista.length, 1);
  assert.ok(biblioteca.favorita(sala, { id: sala.actual, autor: 1 }, 0));
  assert.equal(biblioteca.favorita(sala, { quitar: claveTema(tema) }, 1), false);
  assert.ok(biblioteca.favorita(sala, { id: sala.actual }, 1));
  assert.equal(biblioteca.favoritas().length, 2);
  const vacia = inicial();
  assert.ok(biblioteca.reproducir(vacia, { tipo: "escucharFavorita", autor: 1 }));
  assert.equal(vacia.lista[0].codigo, tema.codigo);
  assert.ok(biblioteca.favorita(sala, { quitar: claveTema(tema) }, 0));
  assert.equal(biblioteca.favoritas()[0].autor, 1);
});

test("si el video oficial falla en ambas pantallas se pasa una sola vez al vivo", () => {
  const sala = inicial();
  const datos = {
    url: "https://youtu.be/M7lc1UVf-VE",
    enVivo: "https://youtu.be/abcdefghijk",
    titulo: "Tema",
  };
  escuchar(sala, [{ ...temaEspecial(datos), nuestra: true }]);
  const evento = { id: sala.actual, version: sala.version };
  assert.ok(alternativa(sala, evento, datos));
  assert.equal(alternativa(sala, evento, datos), false);
  assert.equal(sala.lista.length, 1);
  assert.equal(sala.lista[0].codigo, "abcdefghijk");
  assert.ok(sala.suena);
});

test("los seis momentos tienen música y permiten agregar, escuchar y quitar sin duplicados", (t) => {
  const biblioteca = new Biblioteca(almacenamiento(t));
  const sala = inicial();
  assert.equal(momentos.length, 6);
  for (const { id } of momentos) assert.ok(seleccion(id).every((t) => t.codigo));
  assert.ok(biblioteca.reproducir(sala, { tipo: "escucharMomento", momento: "dormir" }));
  assert.equal(sala.lista.length, 3);
  const datos = { momento: "viajar", id: sala.actual };
  assert.ok(biblioteca.cambiarMomento(sala, datos));
  assert.equal(biblioteca.cambiarMomento(sala, datos), false);
  assert.equal(biblioteca.momento("viajar").length, 4);
  assert.ok(biblioteca.cambiarMomento(sala, { ...datos, quitar: claveTema(sala.lista[0]) }));
  assert.equal(biblioteca.momento("viajar").length, 3);
  assert.equal(biblioteca.momento("inexistente"), undefined);
});

test("los adjuntos admiten imágenes, GIF y audio válidos sin aceptar contenido activo", () => {
  assert.ok(formatoValido("image/gif", Buffer.from("GIF89a")));
  assert.ok(formatoValido("audio/webm", Buffer.from([26, 69, 223, 163])));
  assert.equal(formatoValido("image/png", Buffer.from("<html>")), false);
  assert.equal(formatoValido("image/svg+xml", Buffer.from("<svg/>")), false);
  assert.equal(formatoValido("image/jpeg", new Uint8Array(limite + 1)), false);
});

test("los archivos se entregan por tramos y se retiran cuando sale su notita", async (t) => {
  const archivos = new Adjuntos(almacenamiento(t));
  const datos = new Uint8Array(530000);
  datos.set([1, 2, 3, 4], 524286);
  const nota = { id: "prueba", tamano: datos.length, adjunto: "audio/webm" };
  archivos.guardar(nota.id, datos);
  archivos.limpiar([nota]);
  const r = archivos.servir(nota, "bytes=524286-524289");
  assert.equal(r.status, 206);
  assert.match(r.headers.get("Cache-Control"), /no-store/);
  assert.deepEqual([...new Uint8Array(await r.arrayBuffer())], [1, 2, 3, 4]);
  assert.equal(archivos.servir(nota, "bytes=999999-").status, 416);
  archivos.limpiar([]);
  assert.equal(archivos.sql.exec("SELECT count(*) AS total FROM adjuntos").toArray()[0].total, 0);
  assert.equal(archivos.servir(undefined).status, 404);
});

test("Elegir un solo tema de un momento respeta la selección y no duplica la lista", (t) => {
  const biblioteca = new Biblioteca(almacenamiento(t));
  const sala = inicial();
  const tema = biblioteca.momento("viajar")[1];
  const seleccion = { tipo: "escucharMomento", momento: "viajar", clave: claveTema(tema) };
  assert.equal(biblioteca.reproducir(sala, { ...seleccion, clave: "inexistente" }), false);
  assert.ok(biblioteca.reproducir(sala, seleccion));
  assert.equal(sala.lista.length, 1);
  assert.equal(claveTema(sala.lista[0]), claveTema(tema));
  assert.ok(biblioteca.reproducir(sala, seleccion));
  assert.equal(sala.lista.length, 1);
});
