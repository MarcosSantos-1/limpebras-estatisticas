// Guarda as telas do app para abrirem sem sinal. Dados da API nunca vão para o cache.
const CACHE = "estatistica-v6";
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

// Avisos do servidor (Web Push). Com o app aberto e à vista, quem avisa é a própria tela.
self.addEventListener("push", (e) => {
  let d = {};
  try {
    d = e.data ? e.data.json() : {};
  } catch {
    d = { corpo: e.data ? e.data.text() : "" };
  }
  e.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((abertas) => {
      // Teste de diagnóstico sempre mostra a notificação do sistema; os demais avisos, com a tela à vista, aparecem na própria tela.
      if (!d.teste && abertas.some((c) => c.visibilityState === "visible" && c.focused)) {
        abertas.forEach((c) => c.postMessage({ tipo: "push" }));
        return;
      }
      abertas.forEach((c) => c.postMessage({ tipo: "push", teste: !!d.teste, corpo: d.corpo }));
      return self.registration.showNotification(d.titulo || "ESTATÍSTICA", {
        body: d.corpo || "Você tem um novo aviso.",
        icon: "/icons/icon-192.png",
        badge: "/icons/icon-192.png",
        tag: d.tag || "estatistica",
        renotify: true,
        data: { url: d.url || "/" },
      });
    }),
  );
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || "/", self.location.origin).href;
  e.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(async (abertas) => {
      const aberta = abertas.find((c) => new URL(c.url).origin === self.location.origin);
      if (aberta) {
        await aberta.focus();
        return aberta.navigate(url).catch(() => aberta.postMessage({ tipo: "ir", url }));
      }
      return self.clients.openWindow(url);
    }),
  );
});

// Se o sistema trocar a assinatura, a tela cadastra de novo ao abrir.
self.addEventListener("pushsubscriptionchange", (e) => {
  e.waitUntil(self.clients.matchAll({ includeUncontrolled: true }).then((cs) => cs.forEach((c) => c.postMessage({ tipo: "renovar" }))));
});
