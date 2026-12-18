// Guarda as telas do app para abrirem sem sinal. Dados da API nunca vão para o cache.
const CACHE = "estatistica-v4";
const TELAS = ["/"];

async function preparar() {
  const cache = await caches.open(CACHE);
  const arquivos = new Set(["/manifest.webmanifest", "/icons/icon-192.png", "/icons/icon-512.png", "/logotipo.png", "/logotipo-white.png"]);
  for (const tela of TELAS) {
    const resposta = await fetch(tela, { cache: "reload" });
    if (!resposta.ok) throw new Error(`falha ao guardar ${tela}`);
    const html = await resposta.clone().text();
    for (const achado of html.matchAll(/\/_next\/static\/[^"'\\\s)]+/g)) arquivos.add(achado[0]);
    await cache.put(tela, resposta);
  }
  await cache.addAll([...arquivos]);
}

self.addEventListener("install", (e) => e.waitUntil(preparar().then(() => self.skipWaiting())));

self.addEventListener("activate", (e) =>
  e.waitUntil(
    caches
      .keys()
      .then((nomes) => Promise.all(nomes.filter((n) => n !== CACHE).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()),
  ),
);

async function redePrimeiro(req) {
  const cache = await caches.open(CACHE);
  try {
    const resposta = await fetch(req);
    if (resposta.ok) await cache.put(req, resposta.clone());
    return resposta;
  } catch {
    return (await cache.match(req, { ignoreSearch: true })) ?? (await cache.match("/")) ?? Response.error();
  }
}

async function cachePrimeiro(req) {
  const cache = await caches.open(CACHE);
  const guardado = await cache.match(req);
  if (guardado) return guardado;
  const resposta = await fetch(req);
  if (resposta.ok) await cache.put(req, resposta.clone());
  return resposta;
}

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin || url.pathname.startsWith("/api/")) return;
  if (e.request.mode === "navigate") e.respondWith(redePrimeiro(e.request));
  else if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/") || url.pathname === "/logotipo.png")
    e.respondWith(cachePrimeiro(e.request));
});
