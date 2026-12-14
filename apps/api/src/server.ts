import { randomBytes, randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import compress from "@fastify/compress";
import cookie from "@fastify/cookie";
import rateLimit from "@fastify/rate-limit";
import {
  anexos, acoesAplicadas, auditoria, carregarEstado, conferirHash, credenciais, criarBanco, documentos, gerarHash, gravarDiferencas,
  gravarDocumentos, gravarRastros, notificacoes, novoCodigo, sessoes, sha256, type Executor,
} from "@limpebras/db";
import {
  type Acao, type Estado, type Perfil, type Usuario, COM_EXT, COM_MIME, ROT_PERFIL, agoraSP, comExt, comPodeVer, comValidarArquivo, contexto, executar, hojeSP,
} from "@limpebras/domain";
import { config } from "dotenv";
import { and, desc, eq, lt, sql } from "drizzle-orm";
import Fastify, { type FastifyReply, type FastifyRequest } from "fastify";
import { z } from "zod";
import { armazenamento } from "./arquivos.ts";
import { recortar } from "./visao.ts";

const raiz = (a: string) => fileURLToPath(new URL(`../../../${a}`, import.meta.url));
config({ path: [raiz(".env.local"), raiz(".env")], quiet: true });

const env = z.object({ DATABASE_URL: z.string().min(1), PORT: z.coerce.number().default(3001), NODE_ENV: z.string().optional() }).parse(process.env);
const { db } = criarBanco(env.DATABASE_URL);
const arquivos = armazenamento(process.env);
const producao = env.NODE_ENV === "production";

const app = Fastify({ logger: { redact: ["req.headers.cookie", "req.headers.authorization"] }, bodyLimit: 1024 * 1024 });
await app.register(cookie);
await app.register(compress);
const ipDe = (req: FastifyRequest) => String(req.headers["x-cliente-ip"] ?? req.headers["fly-client-ip"] ?? req.ip);
await app.register(rateLimit, { max: 300, timeWindow: "1 minute", keyGenerator: ipDe });
const limiteLogin = { config: { rateLimit: { max: 20, timeWindow: "1 minute", keyGenerator: ipDe } } };

const ambiente = () => ({ hoje: hojeSP(), agora: agoraSP(), id: () => randomUUID() });
const recusar = (res: FastifyReply, codigo: number, erro: string) => res.code(codigo).send({ erro });

async function registrar(exec: Executor, por: string, acao: string, ent: string, depois = "", just = "", antes = "") {
  await exec.insert(auditoria).values({ id: randomUUID(), em: agoraSP(), por, acao, ent, antes, depois, just });
}
/** Escritas são uma por vez: o volume é pequeno e isso evita aprovação em cima de edição. */
function escrever<T>(fn: (tx: Executor) => Promise<T>) {
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(4242)`);
    return fn(tx);
  });
}

/* ---------- sessão ---------- */
const diasSessao = (p: Perfil) => (p === "RH" ? 0.5 : 30);
async function abrirSessao(res: FastifyReply, u: Usuario) {
  const token = randomBytes(32).toString("base64url");
  const expira = new Date(Date.now() + diasSessao(u.perfil) * 864e5);
  await db.insert(sessoes).values({ token: sha256(token), mat: u.mat, expira });
  await db.delete(sessoes).where(lt(sessoes.expira, new Date()));
  res.setCookie("sid", token, { path: "/", httpOnly: true, sameSite: "lax", secure: producao, expires: expira });
}
async function quem(req: FastifyRequest, st: Estado, exec: Executor = db): Promise<Usuario | null> {
  const token = req.cookies.sid;
  if (!token) return null;
  const [s] = await exec.select().from(sessoes).where(eq(sessoes.token, sha256(token)));
  if (!s || s.expira < new Date()) return null;
  return st.usuarios.find((u) => u.mat === s.mat && u.ativo) ?? null;
}

async function bloqueado(mat: string) {
  const [c] = await db.select().from(credenciais).where(eq(credenciais.mat, mat));
  const segundos = c?.bloqueadoAte ? Math.ceil((c.bloqueadoAte.getTime() - Date.now()) / 1000) : 0;
  return { c, segundos: Math.max(0, segundos) };
}
async function falha(st: Estado, mat: string) {
  const [c] = await db.select().from(credenciais).where(eq(credenciais.mat, mat));
  if (!c) return;
  const n = c.tentativas + 1;
  const espera = n >= 10 ? 900 : n >= st.config.tentativas2 ? 120 : n >= st.config.tentativas1 ? 30 : 0;
  await db.update(credenciais).set({ tentativas: n, bloqueadoAte: espera ? new Date(Date.now() + espera * 1000) : null }).where(eq(credenciais.mat, mat));
  await registrar(db, mat, "Tentativa de acesso inválida", "Login", `${n}ª tentativa`);
}
const msgBloqueio = (s: number) => `Acesso bloqueado temporariamente por excesso de tentativas. Tente de novo em ${s} segundos ou peça ao RH para liberar.`;

const corpoLogin = z.object({ mat: z.string().trim().min(1).max(12), senha: z.string().max(200) });
app.post("/entrar", limiteLogin, async (req, res) => {
  const b = corpoLogin.safeParse(req.body);
  if (!b.success) return recusar(res, 400, "Informe matrícula e senha.");
  const { mat, senha } = b.data;
  const { c, segundos } = await bloqueado(mat);
  if (segundos) return recusar(res, 429, msgBloqueio(segundos));
  const st = await carregarEstado(db);
  const u = st.usuarios.find((x) => x.mat === mat);
  if (!u || !c?.senha || !(await conferirHash(senha, c.senha))) {
    await falha(st, mat);
    return recusar(res, 401, "Matrícula ou senha incorretos. No primeiro acesso, use a aba “Primeiro acesso”.");
  }
  if (!u.ativo) return recusar(res, 403, "Este acesso está bloqueado. Procure o RH.");
  await db.update(credenciais).set({ tentativas: 0, bloqueadoAte: null }).where(eq(credenciais.mat, mat));
  await abrirSessao(res, u);
  await escrever((tx) => gravarDocumentos(tx, [{ colecao: "usuarios", id: u.mat, json: JSON.stringify({ ...u, ultimo: agoraSP() }) }]));
  await registrar(db, mat, "Entrou no sistema", "Login");
  return { ok: true };
});

const corpoPrimeiro = z.object({ mat: z.string().trim().min(1).max(12), codigo: z.string().trim().max(20), senha: z.string().max(200) });
app.post("/primeiro", limiteLogin, async (req, res) => {
  const b = corpoPrimeiro.safeParse(req.body);
  if (!b.success) return recusar(res, 400, "Preencha matrícula, código e senha.");
  const { mat, codigo, senha } = b.data;
  const { c, segundos } = await bloqueado(mat);
  if (segundos) return recusar(res, 429, msgBloqueio(segundos));
  const st = await carregarEstado(db);
  const u = st.usuarios.find((x) => x.mat === mat && x.ativo);
  if (!u || !c?.codigo || c.codigo !== sha256(codigo.toUpperCase())) {
    await falha(st, mat);
    return recusar(res, 401, "Matrícula ou código de ativação inválidos. Confira com o RH.");
  }
  if (senha.length < 8 || !/[A-Za-z]/.test(senha) || !/\d/.test(senha)) return recusar(res, 400, "A senha precisa de 8 caracteres ou mais, com letras e números.");
  await db.update(credenciais).set({ senha: await gerarHash(senha), codigo: null, tentativas: 0, bloqueadoAte: null }).where(eq(credenciais.mat, mat));
  await registrar(db, mat, "Ativou o acesso e criou senha", `Usuário ${mat}`);
  await abrirSessao(res, u);
  return { ok: true };
});

app.post("/sair", async (req, res) => {
  if (req.cookies.sid) await db.delete(sessoes).where(eq(sessoes.token, sha256(req.cookies.sid)));
  res.clearCookie("sid", { path: "/" });
  return { ok: true };
});

/* ---------- leitura ---------- */
app.get("/estado", async (req, res) => {
  const st = await carregarEstado(db);
  const u = await quem(req, st);
  if (!u) return recusar(res, 401, "Sessão encerrada.");
  const visao = recortar(st, u, hojeSP());
  visao.notif = await db
    .select({ id: notificacoes.id, para: notificacoes.para, em: notificacoes.em, txt: notificacoes.txt, key: notificacoes.key, lida: notificacoes.lida })
    .from(notificacoes).where(eq(notificacoes.para, u.mat)).orderBy(desc(notificacoes.criadoEm)).limit(100);
  visao.notif.reverse();
  let acessos: Record<string, { ativado: boolean; tentativas: number }> | undefined;
  if (u.perfil === "RH") {
    const a = await db
      .select({ id: auditoria.id, em: auditoria.em, por: auditoria.por, acao: auditoria.acao, ent: auditoria.ent, antes: auditoria.antes, depois: auditoria.depois, just: auditoria.just })
      .from(auditoria).orderBy(desc(auditoria.criadoEm)).limit(500);
    visao.audit = a.reverse();
    acessos = Object.fromEntries((await db.select().from(credenciais)).map((c) => [c.mat, { ativado: !!c.senha, tentativas: c.tentativas }]));
  }
  res.header("cache-control", "no-store");
  return { eu: u.mat, estado: visao, acessos };
});

/* ---------- escrita ---------- */
const DATA = /^\d{4}-\d{2}-\d{2}$/;
/** Barreira contra entrada malformada: datas válidas, textos com tamanho limitado, sem chaves de protótipo. */
function entradaValida(v: unknown, chave = "", nivel = 0, livre = false): boolean {
  if (nivel > 8) return false;
  // Nas observações do papel a data vem como dd/mm e é validada pela regra de importação.
  if (typeof v === "string") return !livre && ["data", "ini", "fim"].includes(chave) ? DATA.test(v) && v >= "2026-01-01" && v < "2100-01-01" : v.length <= 200_000;
  if (Array.isArray(v)) return v.length <= 3000 && v.every((x) => entradaValida(x, "", nivel + 1, livre || chave === "obs"));
  if (v && typeof v === "object") return Object.entries(v).every(([k, x]) => !["__proto__", "constructor", "prototype"].includes(k) && entradaValida(x, k, nivel + 1, livre));
  return true;
}

const corpoAcao = z.object({ id: z.uuid(), acao: z.looseObject({ tipo: z.string() }) });
app.post("/acao", { bodyLimit: 4 * 1024 * 1024 }, async (req, res) => {
  const b = corpoAcao.safeParse(req.body);
  if (!b.success || !entradaValida(b.data.acao)) return recusar(res, 400, "Dados inválidos.");
  const acao = b.data.acao as unknown as Acao;
  const saida = await escrever(async (tx) => {
    const st = await carregarEstado(tx);
    const u = await quem(req, st, tx);
    if (!u) return { status: 401, corpo: { erro: "Sessão encerrada." } };
    const [feita] = await tx.select().from(acoesAplicadas).where(and(eq(acoesAplicadas.id, b.data.id), eq(acoesAplicadas.mat, u.mat)));
    if (feita) return { status: 200, corpo: feita.resultado };

    if (acao.tipo === "notif.ler") {
      const filtro = acao.id ? and(eq(notificacoes.para, u.mat), eq(notificacoes.id, acao.id)) : eq(notificacoes.para, u.mat);
      await tx.update(notificacoes).set({ lida: true }).where(filtro);
      return { status: 200, corpo: { msg: "" } };
    }
    if (acao.tipo === "comunicado.enviar") {
      // Anexos só valem se foram enviados por quem está mandando o comunicado.
      const meus = await tx.select().from(anexos).where(eq(anexos.enviadoPor, u.mat));
      const pedidos = (acao.anexos ?? []).map((a) => meus.find((m) => m.id === a.id));
      if (pedidos.some((p) => !p)) return { status: 400, corpo: { erro: "Anexo não reconhecido. Envie o arquivo novamente." } };
      acao.anexos = pedidos.map((p) => ({ id: p!.id, nome: p!.nome, ext: p!.ext, tipo: p!.tipo, tam: p!.tam, sha: p!.sha }));
    }

    const antes = documentos(st);
    let r;
    try {
      r = executar(st, u, acao, ambiente());
    } catch (erro) {
      app.log.error(erro);
      return { status: 400, corpo: { erro: "Não foi possível executar. Atualize a tela e tente de novo." } };
    }
    await gravarDiferencas(tx, antes, st);
    await gravarRastros(tx, st);
    let codigos: { mat: string; nome: string; codigo: string }[] | undefined;
    const novos = "novosUsuarios" in r ? r.novosUsuarios ?? [] : [];
    if (novos.length) {
      codigos = [];
      for (const mat of novos) codigos.push({ mat, nome: st.usuarios.find((x) => x.mat === mat)!.nome, codigo: await gerarCodigo(tx, mat) });
    }
    const corpo = r.erro ? { erro: r.erro } : { msg: r.msg, codigos };
    // Só o que não tem segredo é guardado para repetição.
    await tx.insert(acoesAplicadas).values({ id: b.data.id, mat: u.mat, resultado: r.erro ? { erro: r.erro } : { msg: r.msg } }).onConflictDoNothing();
    return { status: r.erro ? 422 : 200, corpo };
  });
  return res.code(saida.status).send(saida.corpo);
});

/* ---------- usuários e acessos (só RH) ---------- */
async function gerarCodigo(exec: Executor, mat: string) {
  const codigo = novoCodigo();
  const v = { mat, senha: null, codigo: sha256(codigo), tentativas: 0, bloqueadoAte: null };
  await exec.insert(credenciais).values(v).onConflictDoUpdate({ target: credenciais.mat, set: v });
  await exec.delete(sessoes).where(eq(sessoes.mat, mat));
  return codigo;
}
const PERFIS = ["FISCAL", "ENCARREGADO", "SUPERVISOR", "GERENCIA", "RH"] as const;
const corpoUsuario = z.discriminatedUnion("op", [
  z.object({ op: z.literal("novo"), mat: z.string().regex(/^\d{1,10}$/, "A matrícula deve ter só números."), nome: z.string().trim().min(5, "Informe o nome completo.").max(120), perfil: z.enum(PERFIS) }),
  z.object({ op: z.literal("codigo"), mat: z.string(), motivo: z.string().trim().min(10, "Escreva o motivo com pelo menos 10 caracteres.") }),
  z.object({ op: z.literal("bloquear"), mat: z.string(), motivo: z.string().trim().min(10, "Escreva o motivo com pelo menos 10 caracteres.") }),
  z.object({ op: z.literal("liberar"), mat: z.string(), motivo: z.string().trim().min(10, "Escreva o motivo com pelo menos 10 caracteres.") }),
]);
app.post("/usuarios", async (req, res) => {
  const b = corpoUsuario.safeParse(req.body);
  if (!b.success) return recusar(res, 400, b.error.issues[0]?.message ?? "Dados inválidos.");
  const saida = await escrever(async (tx) => {
    const st = await carregarEstado(tx);
    const eu = await quem(req, st, tx);
    if (eu?.perfil !== "RH") return { status: 403, corpo: { erro: "Somente o RH administra usuários." } };
    const d = b.data;
    const alvo = st.usuarios.find((x) => x.mat === d.mat);
    if (d.op === "novo") {
      if (alvo) return { status: 422, corpo: { erro: "Já existe usuário com esta matrícula." } };
      await gravarDocumentos(tx, [{ colecao: "usuarios", id: d.mat, json: JSON.stringify({ mat: d.mat, nome: d.nome, perfil: d.perfil, ativo: true }) }]);
      await registrar(tx, eu.mat, "Criou usuário", `Usuário ${d.mat}`, `${d.nome} · ${ROT_PERFIL[d.perfil]}`);
      return { status: 200, corpo: { msg: "Usuário criado.", codigo: await gerarCodigo(tx, d.mat) } };
    }
    if (!alvo) return { status: 404, corpo: { erro: "Usuário não encontrado." } };
    if (d.op === "codigo") {
      const codigo = await gerarCodigo(tx, alvo.mat);
      await registrar(tx, eu.mat, "Gerou código de ativação", `Usuário ${alvo.mat}`, "código gerado (não registrado)", d.motivo);
      return { status: 200, corpo: { msg: "Código gerado.", codigo } };
    }
    if (d.op === "liberar") {
      await tx.update(credenciais).set({ tentativas: 0, bloqueadoAte: null }).where(eq(credenciais.mat, alvo.mat));
      await registrar(tx, eu.mat, "Liberou tentativas de acesso", `Usuário ${alvo.mat}`, "0", d.motivo);
      return { status: 200, corpo: { msg: "Tentativas liberadas." } };
    }
    if (alvo.mat === eu.mat) return { status: 422, corpo: { erro: "Você não pode bloquear o próprio acesso." } };
    const ativo = !alvo.ativo;
    const c = contexto(st, eu, ambiente());
    c.aud(ativo ? "Desbloqueou usuário" : "Bloqueou usuário", `Usuário ${alvo.mat}`, ativo ? "Bloqueado" : "Ativo", ativo ? "Ativo" : "Bloqueado", d.motivo);
    await gravarDocumentos(tx, [{ colecao: "usuarios", id: alvo.mat, json: JSON.stringify({ ...alvo, ativo }) }]);
    await gravarRastros(tx, st);
    if (!ativo) await tx.delete(sessoes).where(eq(sessoes.mat, alvo.mat));
    return { status: 200, corpo: { msg: "Situação do usuário atualizada." } };
  });
  return res.code(saida.status).send(saida.corpo);
});

/* ---------- anexos ---------- */
const corpoAnexo = z.object({ nome: z.string().min(1).max(200), base64: z.string().max(14_500_000) });
app.post("/anexos", { bodyLimit: 15 * 1024 * 1024 }, async (req, res) => {
  const st = await carregarEstado(db);
  const u = await quem(req, st);
  if (!u || u.perfil === "FISCAL") return recusar(res, 403, "Seu perfil não envia anexos.");
  if (!arquivos) return recusar(res, 503, "Armazenamento de anexos não configurado.");
  const b = corpoAnexo.safeParse(req.body);
  if (!b.success) return recusar(res, 400, "Arquivo inválido ou grande demais.");
  const by = Buffer.from(b.data.base64, "base64");
  const erro = comValidarArquivo(b.data.nome, by);
  if (erro) return recusar(res, 422, erro);
  const ext = comExt(b.data.nome);
  const a = { id: randomUUID(), nome: b.data.nome.replace(/[\\/:*?"<>|\x00-\x1f]/g, "_").slice(0, 150), ext, tipo: COM_EXT[ext]!, tam: by.length, sha: sha256(by) };
  try {
    await arquivos.gravar(`comunicados/${a.id}`, by, COM_MIME[ext]!);
  } catch (e) {
    app.log.error(e);
    return recusar(res, 502, "Não foi possível guardar o arquivo agora.");
  }
  await db.insert(anexos).values({ ...a, enviadoPor: u.mat });
  return a;
});

app.get<{ Params: { com: string; anexo: string } }>("/anexos/:com/:anexo", async (req, res) => {
  const st = await carregarEstado(db);
  const u = await quem(req, st);
  const c = st.com.find((x) => x.id === req.params.com);
  const a = c?.anexos.find((x) => x.id === req.params.anexo);
  if (!u || !comPodeVer(u, c) || !a || !arquivos) return recusar(res, 404, "Arquivo não encontrado ou sem permissão.");
  await registrar(db, u.mat, "Baixou anexo de comunicado", `Comunicado ${c!.num}`, a.nome);
  return res
    .header("content-type", COM_MIME[a.ext]!)
    .header("content-disposition", `attachment; filename*=UTF-8''${encodeURIComponent(a.nome)}`)
    .send(await arquivos.ler(`comunicados/${a.id}`));
});

app.get("/health", async (_req, res) => {
  try {
    await db.execute(sql`select 1`);
    return { ok: true, banco: "ok", anexos: arquivos ? "ok" : "desligado" };
  } catch (erro) {
    app.log.error(erro);
    return res.code(503).send({ ok: false, banco: "indisponivel" });
  }
});

await app.listen({ host: "0.0.0.0", port: env.PORT });
