// Repassa /api/* para a API: mesma origem no navegador, cookie de sessão sem CORS.
export const dynamic = "force-dynamic";

async function repassar(req: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params;
  if (path.some((p) => p === "." || p === "..")) return Response.json({ erro: "Caminho inválido" }, { status: 400 });
  const base = process.env.API_URL ?? "http://localhost:3001";
  const envio = new Headers();
  for (const h of ["cookie", "content-type"]) {
    const v = req.headers.get(h);
    if (v) envio.set(h, v);
  }
  envio.set("x-cliente-ip", req.headers.get("fly-client-ip") ?? req.headers.get("x-nf-client-connection-ip") ?? "local");
  try {
    const r = await fetch(`${base}/${path.map(encodeURIComponent).join("/")}${new URL(req.url).search}`, {
      method: req.method,
      headers: envio,
      body: req.method === "GET" ? undefined : await req.arrayBuffer(),
      cache: "no-store",
      signal: AbortSignal.timeout(60_000),
    });
    const volta = new Headers({ "cache-control": "no-store" });
    for (const h of ["content-type", "content-disposition"]) {
      const v = r.headers.get(h);
      if (v) volta.set(h, v);
    }
    for (const c of r.headers.getSetCookie()) volta.append("set-cookie", c);
    return new Response(r.body, { status: r.status, headers: volta });
  } catch {
    return Response.json({ erro: "API indisponível" }, { status: 502 });
  }
}

export { repassar as GET, repassar as POST };
