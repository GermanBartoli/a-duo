// La sala siempre consulta la red. Nunca se guardan sesiones, mensajes ni medios en caché.
self.addEventListener("install", evento => evento.waitUntil(self.skipWaiting()));
self.addEventListener("activate", evento => evento.waitUntil(self.clients.claim()));
self.addEventListener("fetch", evento => {
  const pedido = evento.request;
  if (pedido.mode !== "navigate" || pedido.method !== "GET" || new URL(pedido.url).pathname !== "/") return;
  evento.respondWith(fetch(pedido).catch(() => new Response(
    '<!doctype html><html lang="es"><meta name="viewport" content="width=device-width,initial-scale=1"><title>A Dúo</title><body style="background:#241832;color:#fff6ec;font:18px system-ui;text-align:center;padding:20vh 8%"><h1>A Dúo</h1><p>Volvé a conectarte para entrar a la sala.</p><a style="color:#ff97ac" href="/">Reintentar</a></body></html>',
    { status: 503, headers: { "Content-Type": "text/html;charset=UTF-8", "Cache-Control": "no-store" } }
  )));
});
