import { createRemoteJWKSet, jwtVerify } from "jose";

export async function verificar(jwt, config, claves) {
  const { emisor, audiencia, usuarios } = config;
  if (
    !/^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/.test(emisor) ||
    !audiencia ||
    !Array.isArray(usuarios) ||
    usuarios.length !== 2
  )
    throw Error("Configuración inválida");
  const { payload } = await jwtVerify(
    jwt,
    claves ?? createRemoteJWKSet(new URL("/cdn-cgi/access/certs", emisor)),
    {
      issuer: emisor,
      audience: audiencia,
      algorithms: ["RS256"],
      requiredClaims: ["exp", "email"],
    },
  );
  const id = usuarios.findIndex((u) => u.correo.toLowerCase() === payload.email.toLowerCase());
  if (id < 0 || payload.type !== "app") throw Error("Sin acceso");
  return { id, nombre: usuarios[id].nombre, vence: payload.exp * 1000 };
}

export async function identificar(request, env) {
  if (
    import.meta.env?.DEV === true &&
    ["localhost", "127.0.0.1"].includes(new URL(request.url).hostname)
  ) {
    const id = Number(new URL(request.url).searchParams.get("prueba") === "2");
    return { id, nombre: ["Sol", "Luna"][id], vence: Date.now() + 3600000 };
  }
  const jwt = request.headers.get("Cf-Access-Jwt-Assertion");
  if (!jwt || !env.ACCESO) throw Error("Falta la sesión");
  return verificar(jwt, JSON.parse(env.ACCESO));
}
