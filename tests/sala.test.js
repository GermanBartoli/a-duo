import test from "node:test";
import assert from "node:assert/strict";
import { generateKeyPair, SignJWT } from "jose";
import { analizarLista, extraerLista } from "../servidor/playlist.js";
import { verificar } from "../servidor/acceso.js";
import { analizar, cancion } from "../servidor/musica.js";
import { aplicar, inicial, iniciarRecarga, pausarSiVacia, posicion } from "../servidor/estado.js";

const sol = { id: 0, nombre: "Sol" };
const luna = { id: 1, nombre: "Luna" };
function preparar() {
  const sala = inicial();
  for (const id of ["uno","dos","tres"]) aplicar(sala, { tipo: "agregar", tema: { id } }, sol, 10);
  return sala;
}

test("convierte enlaces compartidos y descarta parámetros de seguimiento", () => {
  assert.equal(analizar("https://youtu.be/M7lc1UVf-VE?si=ejemplo").codigo, "M7lc1UVf-VE");
  assert.equal(analizar("https://music.youtube.com/watch?v=M7lc1UVf-VE&list=otra").fuente, "YouTube Music");
  assert.equal(analizar("https://www.youtube.com/shorts/M7lc1UVf-VE").fuente, "YouTube");
  assert.equal(analizar("https://open.spotify.com/intl-es/track/0VjIjW4GlUZAMYd2vXMi3b?si=x").url,
    "https://open.spotify.com/track/0VjIjW4GlUZAMYd2vXMi3b");
});

test("rechaza dominios falsos, enlaces incompletos y recursos externos", () => {
  for (const url of ["javascript:alert(1)", "https://youtube.com.ejemplo.org/watch?v=M7lc1UVf-VE",
    "https://youtube.com/playlist?list=123", "https://open.spotify.com/track/invalido"]) assert.equal(analizar(url), undefined);
  const tema = cancion("https://open.spotify.com/track/0VjIjW4GlUZAMYd2vXMi3b", { thumbnail_url: "https://ejemplo.org/foto" });
  assert.equal(tema.imagen, "");
});

test("la primera canción arranca sola y las demás se encolan sin interrumpirla", () => {
  const s = preparar();
  assert.equal(s.suena, true);
  assert.equal(s.actual, "uno");
  assert.equal(s.version, 1);
});

test("agregar después del último tema inicia el siguiente y respeta la pausa manual", () => {
  const s = inicial();
  const sumar = id => aplicar(s, { tipo: "agregar", tema: { id } }, sol);
  sumar("uno");
  aplicar(s, { tipo: "fin", id: "uno", version: s.version }, sol);
  assert.equal(s.suena, false);
  sumar("dos");
  assert.ok(s.suena && s.actual === "dos");
  aplicar(s, { tipo: "pausa", id: "dos", version: s.version }, luna);
  sumar("tres");
  assert.ok(!s.suena && s.actual === "dos");
});

test("el vivo admite saltos por encima de 24 horas y permite volver al aire", () => {
  const s = preparar();
  const mover = (tipo, otros) => aplicar(s, { tipo, id: s.actual, version: s.version, ...otros }, sol, 1000);
  assert.equal(mover("buscar", { segundos: 10478944 }), false);
  assert.ok(mover("buscar", { segundos: 10478944, directo: true }));
  assert.equal(posicion(s, 3000), 10478946);
  assert.ok(mover("vivo"));
  assert.ok(s.directo && s.suena);
  assert.equal(s.posicion, 0);
  aplicar(s, { tipo: "pausa", id: s.actual, version: s.version }, sol, 7000);
  aplicar(s, { tipo: "play", id: s.actual, version: s.version }, luna, 8000);
  assert.equal(s.posicion, 0);
  assert.equal(s.directo, true);
  aplicar(s, { tipo: "elegir", id: "dos" }, luna);
  assert.equal(s.directo, false);
});

test("importa listas de YouTube y Music en orden, sin importar la sesión ni las sugerencias", () => {
  const id = "PL12345678901234";
  const url = "https://music.youtube.com/playlist?list=" + id + "&si=muestra&drli=1";
  assert.deepEqual(analizarLista(url), { id, music: true });
  assert.deepEqual(analizarLista(url.replace("music", "www")), { id, music: false });
  assert.equal(analizarLista(url.replace("youtube.com", "youtube.com.example.org")), undefined);
  const filas = [{ lockupViewModel: { contentId: "abcdefghijk", metadata: { lockupMetadataViewModel: {
    title: { content: "Tema uno" } } } } }, { playlistVideoListRenderer: { contents: [
      { playlistVideoRenderer: { videoId: "zzzzzzzzzzz", isPlayable: false } },
      { playlistVideoRenderer: { videoId: "01234567890" } }
    ] } }];
  const content = { sectionListRenderer: { contents: [{ itemSectionRenderer: { contents: filas } }] } };
  const datos = { contents: { twoColumnBrowseResultsRenderer: { tabs: [{ tabRenderer: { content } }] } } };
  const lista = extraerLista("var ytInitialData = " + JSON.stringify(datos) + ";</script>");
  assert.deepEqual(lista.temas.map(t => t.codigo), ["abcdefghijk", "01234567890"]);
  assert.equal(lista.temas[0].title, "Tema uno");
  assert.equal(lista.parcial, false);
  const s = inicial();
  const temas = lista.temas.map(t => ({ id: t.codigo }));
  assert.ok(aplicar(s, { tipo: "importar", temas }, sol));
  assert.ok(s.suena && s.actual === "abcdefghijk");
  assert.ok(aplicar(s, { tipo: "importar", temas: [{ id: "otro" }] }, luna));
  assert.equal(s.actual, "abcdefghijk");
  assert.equal(s.lista.length, 3);
});

test("la recarga simultánea conserva la canción, el reloj y las notas sin repetir la orden", () => {
  const s = preparar();
  aplicar(s, { tipo: "nota", texto: "¡Hola!" }, sol, 100);
  const antes = structuredClone(s);
  assert.ok(iniciarRecarga(s, 2000));
  const limite = s.recargaHasta;
  assert.equal(iniciarRecarga(s, 2001), false);
  assert.equal(pausarSiVacia(s, limite - 1), false);
  assert.deepEqual(s, { ...antes, recargaHasta: limite });
  assert.equal(posicion(s, 4010), 4);
  assert.ok(pausarSiVacia(s, limite));
  assert.equal(s.suena, false);
  assert.equal(posicion(s, limite + 5000), (limite - 10) / 1000);
  assert.ok(iniciarRecarga(s, limite + 1));
  assert.equal(s.suena, false);
});

test("al salir normalmente la sala se pausa de inmediato", () => {
  const s = preparar();
  assert.ok(pausarSiVacia(s, 3010));
  assert.equal(posicion(s, 9999), 3);
  assert.equal(pausarSiVacia(s, 10000), false);
});

test("el reloj resuelve inicio, pausa, reanudación, salto y comandos atrasados", () => {
  const s = preparar();
  const mover = (tipo, tiempo, segundos) => aplicar(s, { tipo, id: s.actual, version: s.version, segundos }, sol, tiempo);
  mover("pausa", 10);
  mover("play", 1000);
  mover("pausa", 5200);
  assert.equal(posicion(s, 9000), 4.2);
  mover("play", 9100);
  mover("buscar", 9500, 21);
  assert.equal(posicion(s, 10500), 22);
  assert.equal(mover("buscar", 10600, -1), false);
  assert.equal(aplicar(s, { tipo: "pausa", id: s.actual, version: 1 }, luna), false);
});

test("dos finales simultáneos avanzan una sola canción y quitar una anterior conserva el reloj", () => {
  const s = preparar();
  aplicar(s, { tipo: "elegir", id: "uno" }, sol, 25);
  const evento = { tipo: "fin", id: "uno", version: s.version };
  assert.ok(aplicar(s, evento, sol, 50));
  assert.equal(aplicar(s, evento, luna, 55), false);
  aplicar(s, { tipo: "quitar", id: "uno" }, luna, 100);
  assert.equal(s.actual, "dos");
  assert.equal(posicion(s, 3050), 3);
  aplicar(s, { tipo: "quitar", id: "dos" }, sol);
  assert.equal(s.actual, "tres");
  aplicar(s, { tipo: "quitar", id: "tres" }, luna);
  assert.equal(s.actual, null);
  assert.equal(s.suena, false);
});

test("las notas se firman con el usuario conectado y solo él puede quitarlas", () => {
  const s = inicial();
  aplicar(s, { tipo: "nota", nombre: "Luna", autor: 1, texto: " Hola " }, sol);
  assert.equal(s.notas[0].nombre, "Sol");
  const borrar = { tipo: "borrarNota", id: s.notas[0].id };
  assert.equal(aplicar(s, borrar, luna), false);
  assert.equal(aplicar(s, borrar, sol), true);
  assert.equal(aplicar(s, { tipo: "nota", texto: " " }, luna), false);
  for (let i=0; i<105; i++) aplicar(s, { tipo: "nota", texto: String(i) }, luna);
  assert.equal(s.notas.length, 100);
  assert.equal(s.notas[0].texto, "5");
});

test("Access valida la firma, emisor, audiencia, vencimiento, tipo y los dos correos", async () => {
  const config = { emisor: "https://ejemplo.cloudflareaccess.com", audiencia: "sala",
    usuarios: [{ nombre: "Sol", correo: "sol@example.org" }, { nombre: "Luna", correo: "luna@example.org" }] };
  const { privateKey, publicKey } = await generateKeyPair("RS256");
  const firmar = datos => new SignJWT({ type: "app", iss: config.emisor, aud: ["sala"],
    exp: Math.floor(Date.now() / 1000) + 180, email: "sol@example.org", ...datos })
    .setProtectedHeader({ alg: "RS256" }).sign(privateKey);
  assert.equal((await verificar(await firmar({}), config, publicKey)).id, 0);
  assert.equal((await verificar(await firmar({ email: "Luna@example.org" }), config, publicKey)).id, 1);
  for (const cambio of [{ aud: "otro" }, { iss: "otro" }, { type: "otro" }, { exp: 1 }, { email: "otra@example.org" }]) {
    await assert.rejects(verificar(await firmar(cambio), config, publicKey));
  }
  const otra = await generateKeyPair("RS256");
  await assert.rejects(verificar(await firmar({}), config, otra.publicKey));
});
