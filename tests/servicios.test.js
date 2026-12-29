import assert from "node:assert/strict";
import test from "node:test";
import { exportJWK, generateKeyPair, SignJWT } from "jose";
import { identificar } from "../servidor/acceso.js";
import { consultar } from "../servidor/musica.js";
import { formatoValido } from "../servidor/adjuntos.js";
import { importar } from "../servidor/playlist.js";

test("La identidad de desarrollo se limita al equipo local y Access exige un usuario de la sala", async (t) => {
  const emisor = "https://ejemplo.cloudflareaccess.com";
  const env = {
    ACCESO: JSON.stringify({
      emisor,
      audiencia: "prueba",
      usuarios: [
        { nombre: "Sol", correo: "sol@example.test" },
        { nombre: "Luna", correo: "luna@example.test" },
      ],
    }),
  };
  const { publicKey, privateKey } = await generateKeyPair("RS256");
  const clave = { ...(await exportJWK(publicKey)), kid: "local", alg: "RS256" };
  const red = t.mock.method(globalThis, "fetch", async (url) => {
    assert.equal(String(url), emisor + "/cdn-cgi/access/certs");
    return Response.json({ keys: [clave] });
  });
  const local = new Request("http://localhost:5196/?prueba=2");
  if (import.meta.env?.DEV === true) {
    assert.equal((await identificar(local, env)).nombre, "Luna");
    assert.equal((await identificar(new Request("http://127.0.0.1/"), env)).id, 0);
  } else {
    await assert.rejects(identificar(local, env), /Falta la sesión/);
  }
  const sitio = "https://sala.example.test/?prueba=2";
  await assert.rejects(identificar(new Request(sitio), env), /Falta la sesión/);
  const token = await new SignJWT({ type: "app", email: "sol@example.test" })
    .setProtectedHeader({ alg: "RS256", kid: "local" })
    .setIssuer(emisor)
    .setAudience("prueba")
    .setExpirationTime("2m")
    .sign(privateKey);
  await assert.rejects(
    identificar(new Request(sitio, { headers: { "Cf-Access-Jwt-Assertion": token } }), {
      ACCESO: JSON.stringify({ emisor, audiencia: "prueba", usuarios: [] }),
    }),
    /Configuración inválida/,
  );
  assert.equal(red.mock.callCount(), 0);
  const sesion = await identificar(
    new Request(sitio, { headers: { "Cf-Access-Jwt-Assertion": token } }),
    env,
  );
  assert.equal(sesion.nombre, "Sol");
  assert.equal(red.mock.callCount(), 1);
});
test("Las firmas de fotos y audio deben corresponder al formato declarado", () => {
  for (const [tipo, inicio] of [
    ["image/jpeg", "\xff\xd8\xff"],
    ["image/webp", "RIFF1234WEBP"],
    ["audio/mp4", "0000ftyp"],
    ["audio/ogg", "OggS"],
  ]) {
    const datos = Uint8Array.from(inicio, (c) => c.charCodeAt(0));
    assert.ok(formatoValido(tipo, datos));
    datos[0] = 0;
    datos[4] = 0;
    assert.equal(formatoValido(tipo, datos), false);
  }
});
test("Los metadatos solo se consultan para canciones permitidas y toleran cortes", async (t) => {
  const red = t.mock.method(globalThis, "fetch", async (url, opciones) => {
    assert.equal(opciones.redirect, "error");
    assert.equal(opciones.credentials, "omit");
    if (url.startsWith("https://open.spotify.com/oembed"))
      return new Response(null, { status: 503 });
    if (url.includes("abcdefghijk")) throw Error("sin conexión");
    return Response.json({
      title: "Una canción",
      author_name: "Prueba",
      thumbnail_url: "miniatura",
    });
  });
  assert.equal(await consultar("https://otro.test"), undefined);
  assert.equal(red.mock.callCount(), 0);
  assert.equal(
    (await consultar("https://music.youtube.com/watch?v=M7lc1UVf-VE")).title,
    "Una canción",
  );
  assert.match(decodeURIComponent(red.mock.calls[0].arguments[0]), /www\.youtube\.com\/watch/);
  assert.equal(
    (await consultar("https://open.spotify.com/track/0VjIjW4GlUZAMYd2vXMi3b")).title,
    undefined,
  );
  assert.equal((await consultar("https://youtu.be/abcdefghijk")).title, undefined);
});
test("La importación valida la lista, conserva el orden y gestiona respuestas fallidas", async (t) => {
  const id = "PL12345678901234";
  const videos = ["abcdefghijk", "01234567890"].map((videoId) => ({
    playlistVideoRenderer: { videoId },
  }));
  const content = {
    sectionListRenderer: {
      contents: [
        {
          itemSectionRenderer: { contents: [{ playlistVideoListRenderer: { contents: videos } }] },
        },
      ],
    },
  };
  const datos = {
    contents: { twoColumnBrowseResultsRenderer: { tabs: [{ tabRenderer: { content } }] } },
  };
  let disponible = true;
  const red = t.mock.method(globalThis, "fetch", async (url, opciones) => {
    assert.equal(url, "https://www.youtube.com/playlist?list=" + id);
    assert.equal(opciones.redirect, "manual");
    return disponible
      ? new Response("var ytInitialData = " + JSON.stringify(datos) + ";</script>")
      : new Response(null, { status: 404 });
  });
  assert.equal((await importar("!")).status, 400);
  assert.equal(red.mock.callCount(), 0);
  const respuesta = await importar(id);
  assert.equal(respuesta.status, 200);
  assert.equal(respuesta.headers.get("cache-control"), "private, no-store");
  assert.deepEqual(
    (await respuesta.json()).temas.map((t) => t.codigo),
    ["abcdefghijk", "01234567890"],
  );
  disponible = false;
  assert.equal((await importar(id)).status, 422);
});
