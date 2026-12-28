import { randomBytes, randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import compress from "@fastify/compress";
import cookie from "@fastify/cookie";
import rateLimit from "@fastify/rate-limit";
import {
  anexos, acoesAplicadas, assinaturasPush, auditoria, carregarEstado, cifrar, conferirHash, credenciais, decifrar, normalizarCodigo, criarBanco, documentos, gerarHash, gravarDiferencas,
  gravarDocumentos, gravarRastros, notificacoes, registros, novoCodigo, sessoes, sha256, type Executor,
} from "@limpebras/db";
import {
  type Acao, type Estado, type Notificacao, type Perfil, type Usuario, APP_NOME, COM_EXT, addDias, avisosExperiencia, dataValida, COM_MIME, ROT_PERFIL, agoraSP, comExt, comPodeVer, comValidarArquivo, contexto, ehAdmin, ehIntocavel, executar, feriadosSP, hojeSP,
} from "@limpebras/domain";
import { config } from "dotenv";
import { and, desc, eq, inArray, lt, sql } from "drizzle-orm";
import Fastify, { type FastifyReply, type FastifyRequest } from "fastify";
import * as webpushModulo from "web-push";
import { z } from "zod";
import { armazenamento } from "./arquivos.ts";
import { recortar } from "./visao.ts";

const raiz = (a: string) => fileURLToPath(new URL(`../../../${a}`, import.meta.url));
config({ path: [raiz(".env.local"), raiz(".env")], quiet: true });

const env = z
  .object({
    DATABASE_URL: z.string().min(1),
    PORT: z.coerce.number().default(3001),
    NODE_ENV: z.string().optional(),
    VAPID_PUBLIC_KEY: z.string().optional(),
    VAPID_PRIVATE_KEY: z.string().optional(),
    CODIGO_SECRET: z.string().optional(),
    VAPID_SUBJECT: z.string().default("mailto:rh@limpebrassp.com.br"),
  })
  .parse(process.env);
const { db } = criarBanco(env.DATABASE_URL);
const arquivos = armazenamento(process.env);
const producao = env.NODE_ENV === "production";

const app = Fastify({ logger: { redact: ["req.headers.cookie", "req.headers.authorization"] }, bodyLimit: 1024 * 1024 });
await app.register(cookie);
await app.register(compress);
const ipDe = (req: FastifyRequest) => String(req.headers["x-cliente-ip"] ?? req.headers["fly-client-ip"] ?? req.ip);
await app.register(rateLimit, { max: 300, timeWindow: "1 minute", keyGenerator: ipDe });
const limiteLogin = { config: { rateLimit: { max: 20, timeWindow: "1 minute", keyGenerator: ipDe } } };

// web-push é CommonJS: conforme o carregador, a API vem em `default` ou direto no módulo.
const webpush = ((webpushModulo as { default?: typeof webpushModulo }).default ?? webpushModulo) as typeof webpushModulo;
const segredoCodigo = env.CODIGO_SECRET ?? env.VAPID_PRIVATE_KEY ?? env.DATABASE_URL;
const pushLigado = !!(env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY);
if (pushLigado) webpush.setVapidDetails(env.VAPID_SUBJECT, env.VAPID_PUBLIC_KEY!, env.VAPID_PRIVATE_KEY!);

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
  const expira = new Date(Date.now() + (u.espelho ? 0.5 : diasSessao(u.perfil)) * 864e5);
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
/** O acesso espelho vê pelos olhos de outra pessoa; os demais, pelos próprios. */
const olhosDe = (st: Estado, u: Usuario | null) => (u?.espelho ? (st.usuarios.find((x) => x.mat === u.espelho && x.ativo && !x.espelho) ?? null) : u);
const SO_CONSULTA = "Acesso espelho: só consulta. Nada foi alterado.";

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
  if (!u || !c?.codigo || c.codigo !== sha256(normalizarCodigo(codigo))) {
    await falha(st, mat);
    return recusar(res, 401, "Matrícula ou código de ativação inválidos. Confira com o RH.");
  }
  if (senha.length < 8 || !/[A-Za-z]/.test(senha) || !/\d/.test(senha)) return recusar(res, 400, "A senha precisa de 8 caracteres ou mais, com letras e números.");
  await db.update(credenciais).set({ senha: await gerarHash(senha), codigo: null, codigoVisivel: null, tentativas: 0, bloqueadoAte: null }).where(eq(credenciais.mat, mat));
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
let feriadosEm = "";
app.get("/estado", async (req, res) => {
  if (feriadosEm !== hojeSP()) {
    feriadosEm = hojeSP();
    void sincronizarFeriados().catch((e) => app.log.error(e));
    void avisarExperiencia().catch((e) => app.log.error(e));
  }
  const st = await carregarEstado(db);
  const logado = await quem(req, st);
  const u = olhosDe(st, logado);
  if (!logado || !u) return recusar(res, 401, "Sessão encerrada.");
  const visao = recortar(st, u, hojeSP());
  visao.notif = await db
    .select({ id: notificacoes.id, para: notificacoes.para, em: notificacoes.em, txt: notificacoes.txt, key: notificacoes.key, lida: notificacoes.lida })
    .from(notificacoes).where(eq(notificacoes.para, u.mat)).orderBy(desc(notificacoes.criadoEm)).limit(100);
  visao.notif.reverse();
  let acessos: Record<string, { ativado: boolean; tentativas: number; temCodigo: boolean }> | undefined;
  if (u.perfil === "RH") {
    const a = await db
      .select({ id: auditoria.id, em: auditoria.em, por: auditoria.por, acao: auditoria.acao, ent: auditoria.ent, antes: auditoria.antes, depois: auditoria.depois, just: auditoria.just })
      .from(auditoria).orderBy(desc(auditoria.criadoEm)).limit(500);
    visao.audit = a.reverse();
    acessos = Object.fromEntries((await db.select().from(credenciais)).map((c) => [c.mat, { ativado: !!c.senha, tentativas: c.tentativas, temCodigo: !!c.codigoVisivel }]));
  }
  res.header("cache-control", "no-store");
  return { eu: u.mat, estado: visao, acessos, espelho: !!logado.espelho, espelhos: u.perfil === "RH" ? st.usuarios.filter((x) => x.espelho) : undefined };
});

/** Lançamentos completos de um período antigo (o aparelho só guarda os últimos 100 dias). Só RH. */
app.get<{ Querystring: { ini?: string; fim?: string } }>("/lancamentos", async (req, res) => {
  const { ini = "", fim = "" } = req.query;
  if (!dataValida(ini) || !dataValida(fim) || fim < ini) return recusar(res, 400, "Período inválido.");
  if (ini < addDias(hojeSP(), -400)) return recusar(res, 400, "O período começa há mais de 400 dias. Escolha uma data mais recente.");
  const st = await carregarEstado(db);
  const u = await quem(req, st);
  if (!u) return recusar(res, 401, "Sessão encerrada.");
  if (u.perfil !== "RH") return recusar(res, 403, "Somente o RH consulta este relatório.");
  res.header("cache-control", "no-store");
  return { est: Object.fromEntries(Object.entries(st.est).filter(([, e]) => e.data >= ini && e.data <= fim).map(([k, e]) => [k, { ...e, hist: [] }])) };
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
    if (u.espelho) return { status: 403, corpo: { erro: SO_CONSULTA } };
    // Fora do estado antes da fotografia: as regras não enxergam os espelhos, e eles não são tocados na gravação.
    st.usuarios = st.usuarios.filter((x) => !x.espelho);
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
    // O aviso traz o título: comunicado apagado some também das notificações.
    if (acao.tipo === "comunicado.apagar" && !r.erro) await tx.delete(notificacoes).where(eq(notificacoes.key, `com:${acao.id}`));
    let codigos: { mat: string; nome: string; codigo: string }[] | undefined;
    const novos = "novosUsuarios" in r ? r.novosUsuarios ?? [] : [];
    if (novos.length) {
      codigos = [];
      for (const mat of novos) codigos.push({ mat, nome: st.usuarios.find((x) => x.mat === mat)!.nome, codigo: await gerarCodigo(tx, mat) });
    }
    const corpo = r.erro ? { erro: r.erro } : { msg: r.msg, codigos };
    // Só o que não tem segredo é guardado para repetição.
    await tx.insert(acoesAplicadas).values({ id: b.data.id, mat: u.mat, resultado: r.erro ? { erro: r.erro } : { msg: r.msg } }).onConflictDoNothing();
    return { status: r.erro ? 422 : 200, corpo, novas: r.erro ? [] : st.notif };
  });
  // Depois de gravar, os avisos chegam também ao aparelho (celular ou computador).
  const novas = "novas" in saida ? (saida.novas ?? []) : [];
  if (novas.length) void enviarPush(novas).catch((e) => app.log.error(e));
  return res.code(saida.status).send(saida.corpo);
});

/* ---------- usuários e acessos (só RH) ---------- */
async function gerarCodigo(exec: Executor, mat: string) {
  const codigo = novoCodigo();
  const v = { mat, senha: null, codigo: sha256(codigo), codigoVisivel: cifrar(codigo, segredoCodigo), tentativas: 0, bloqueadoAte: null };
  await exec.insert(credenciais).values(v).onConflictDoUpdate({ target: credenciais.mat, set: v });
  await exec.delete(sessoes).where(eq(sessoes.mat, mat));
  return codigo;
}
const PERFIS = ["FISCAL", "ENCARREGADO", "SUPERVISOR", "GERENCIA", "RH"] as const;
const corpoUsuario = z.discriminatedUnion("op", [
  z.object({ op: z.literal("novo"), mat: z.string().regex(/^\d{1,10}$/, "A matrícula deve ter só números."), nome: z.string().trim().min(5, "Informe o nome completo.").max(120), perfil: z.enum(PERFIS) }),
  z.object({ op: z.literal("espelho"), mat: z.string() }),
  z.object({ op: z.literal("eliminarEspelho"), mat: z.string() }),
  z.object({ op: z.literal("cancelarCodigo"), mat: z.string() }),
  z.object({ op: z.literal("codigo"), mat: z.string(), motivo: z.string().trim().max(300).optional() }),
  z.object({ op: z.literal("ver"), mat: z.string() }),
  z.object({ op: z.literal("lote"), mats: z.array(z.string().max(12)).min(1).max(200) }),
  z.object({ op: z.literal("resetar"), mat: z.string(), motivo: z.string().trim().min(1, "Escreva o motivo.") }),
  z.object({ op: z.literal("bloquear"), mat: z.string(), motivo: z.string().trim().min(1, "Escreva o motivo.") }),
  z.object({ op: z.literal("liberar"), mat: z.string(), motivo: z.string().trim().min(1, "Escreva o motivo.") }),
]);
app.post("/usuarios", async (req, res) => {
  const b = corpoUsuario.safeParse(req.body);
  if (!b.success) return recusar(res, 400, b.error.issues[0]?.message ?? "Dados inválidos.");
  const saida = await escrever(async (tx) => {
    const st = await carregarEstado(tx);
    const eu = await quem(req, st, tx);
    if (eu?.perfil !== "RH") return { status: 403, corpo: { erro: "Somente o RH administra usuários." } };
    const d = b.data;
    if (d.op === "lote") {
      // Vários códigos de uma vez: só quem ainda não criou a senha e não é administrador. Quem já tem código guardado recebe o mesmo (nada é invalidado).
      const codigos: { mat: string; nome: string; perfil: string; codigo: string }[] = [];
      const ignorados: { mat: string; motivo: string }[] = [];
      for (const mat of new Set(d.mats)) {
        const x = st.usuarios.find((y) => y.mat === mat);
        if (!x || !x.ativo) { ignorados.push({ mat, motivo: "inexistente ou bloqueado" }); continue; }
        if (ehAdmin(x)) { ignorados.push({ mat, motivo: "administrador" }); continue; }
        const [cred] = await tx.select().from(credenciais).where(eq(credenciais.mat, mat));
        if (cred?.senha) { ignorados.push({ mat, motivo: "já criou a senha" }); continue; }
        const guardado = cred?.codigoVisivel ? decifrar(cred.codigoVisivel, segredoCodigo) : null;
        codigos.push({ mat, nome: x.nome, perfil: ROT_PERFIL[x.perfil], codigo: guardado ?? (await gerarCodigo(tx, mat)) });
      }
      if (!codigos.length) return { status: 422, corpo: { erro: "Nenhum dos selecionados pode receber código (só quem ainda não criou a senha, exceto administradores)." } };
      await registrar(tx, eu.mat, "Gerou códigos de ativação em lote", "Usuários", "", `${codigos.length} usuário(s): ${codigos.map((c) => c.mat).join(", ")}`.slice(0, 500));
      return { status: 200, corpo: { msg: `${codigos.length} código(s) pronto(s).`, codigos, ignorados } };
    }
    const alvo = st.usuarios.find((x) => x.mat === d.mat);
    if (d.op === "novo") {
      if (alvo) return { status: 422, corpo: { erro: "Já existe usuário com esta matrícula." } };
      await gravarDocumentos(tx, [{ colecao: "usuarios", id: d.mat, json: JSON.stringify({ mat: d.mat, nome: d.nome, perfil: d.perfil, ativo: true }) }]);
      await registrar(tx, eu.mat, "Criou usuário", `Usuário ${d.mat}`, `${d.nome} · ${ROT_PERFIL[d.perfil]}`);
      return { status: 200, corpo: { msg: "Usuário criado.", codigo: await gerarCodigo(tx, d.mat) } };
    }
    if (!alvo) return { status: 404, corpo: { erro: "Usuário não encontrado." } };
    if (d.op === "espelho") {
      if (alvo.espelho || !alvo.ativo || ehAdmin(alvo)) return { status: 422, corpo: { erro: "O espelho só pode ser criado para um usuário ativo que não seja administrador." } };
      const atual = st.usuarios.find((x) => x.espelho);
      if (atual) return { status: 422, corpo: { erro: `Já existe um espelho (${atual.nome}). Elimine-o antes de criar outro.` } };
      const mat = `99${alvo.mat}`;
      if (st.usuarios.some((x) => x.mat === mat)) return { status: 422, corpo: { erro: `Já existe um usuário com a matrícula ${mat}.` } };
      const novo: Usuario = { mat, nome: `Espelho de ${alvo.nome}`, perfil: alvo.perfil, ativo: true, espelho: alvo.mat };
      await gravarDocumentos(tx, [{ colecao: "usuarios", id: mat, json: JSON.stringify(novo) }]);
      await registrar(tx, eu.mat, "Criou acesso espelho (só consulta)", `Usuário ${mat}`, `Vê como ${alvo.mat}`);
      return { status: 200, corpo: { msg: "Acesso espelho criado.", mat, codigo: await gerarCodigo(tx, mat) } };
    }
    if (d.op === "eliminarEspelho") {
      if (!alvo.espelho) return { status: 422, corpo: { erro: "Só um acesso espelho pode ser eliminado por aqui." } };
      await tx.delete(sessoes).where(eq(sessoes.mat, alvo.mat));
      await tx.delete(credenciais).where(eq(credenciais.mat, alvo.mat));
      await tx.delete(registros).where(and(eq(registros.colecao, "usuarios"), eq(registros.id, alvo.mat)));
      await registrar(tx, eu.mat, "Eliminou acesso espelho", `Usuário ${alvo.mat}`, "", "", `Via como ${alvo.espelho}`);
      return { status: 200, corpo: { msg: "Espelho eliminado. A pessoa espelhada não foi alterada." } };
    }
    if (d.op === "cancelarCodigo") {
      if (ehIntocavel(alvo)) return { status: 403, corpo: { erro: "O código dos administradores “dev” e “implantação” não pode ser cancelado pela tela." } };
      const [cred] = await tx.select().from(credenciais).where(eq(credenciais.mat, alvo.mat));
      if (cred?.senha) return { status: 422, corpo: { erro: "Este usuário já usou o código e criou a senha." } };
      if (!cred?.codigo) return { status: 422, corpo: { erro: "Não há código para cancelar." } };
      await tx.update(credenciais).set({ codigo: null, codigoVisivel: null }).where(eq(credenciais.mat, alvo.mat));
      await registrar(tx, eu.mat, "Cancelou o código de ativação", `Usuário ${alvo.mat}`);
      return { status: 200, corpo: { msg: "Código cancelado. Ele não funciona mais." } };
    }
    // Só os administradores dev e implantação não são bloqueados nem têm a senha resetada; o código só vale para quem ainda não ativou (a checagem abaixo).
    const protegido = ehIntocavel(alvo) && ["resetar", "bloquear"].includes(d.op);
    if (protegido) return { status: 403, corpo: { erro: "Os administradores “dev” e “implantação” não podem ser bloqueados nem ter a senha resetada pela tela. Se perderem o acesso, use o comando de acessos no servidor." } };
    if (d.op === "ver") {
      const [cred] = await tx.select().from(credenciais).where(eq(credenciais.mat, alvo.mat));
      const codigo = !cred?.senha && cred?.codigoVisivel ? decifrar(cred.codigoVisivel, segredoCodigo) : null;
      if (!codigo) return { status: 404, corpo: { erro: "Não há código guardado para este usuário. Gere um novo código." } };
      await registrar(tx, eu.mat, "Consultou o código de ativação", `Usuário ${alvo.mat}`);
      return { status: 200, corpo: { msg: "", codigo } };
    }
    if (d.op === "codigo" || d.op === "resetar") {
      const [cred] = await tx.select().from(credenciais).where(eq(credenciais.mat, alvo.mat));
      const ativado = !!cred?.senha;
      if (d.op === "codigo" && ativado) return { status: 422, corpo: { erro: "Este usuário já criou a senha. Use “Resetar senha” para ele receber um novo código." } };
      if (d.op === "resetar" && !ativado) return { status: 422, corpo: { erro: "Este usuário ainda não criou a senha. Use “Gerar novo código”." } };
      const codigo = await gerarCodigo(tx, alvo.mat);
      await registrar(tx, eu.mat, d.op === "resetar" ? "Resetou a senha do usuário" : "Gerou novo código de ativação", `Usuário ${alvo.mat}`, d.op === "resetar" ? "senha ativa" : "aguardando 1º acesso", "aguardando 1º acesso (código não registrado)", d.motivo ?? "");
      return { status: 200, corpo: { msg: d.op === "resetar" ? "Senha resetada. O usuário volta para “Aguardando 1º acesso”." : "Novo código gerado.", codigo } };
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

/** Avisa o RH, uma vez por data e marco, dos contratos de experiência que vencem em até 7 dias. Só quantidades, sem nomes. */
async function avisarExperiencia() {
  const novas = await escrever(async (tx) => {
    const st = await carregarEstado(tx);
    const avisos = avisosExperiencia(st, hojeSP());
    if (!avisos.length) return [];
    const feitos = new Set((await tx.select({ key: notificacoes.key }).from(notificacoes).where(inArray(notificacoes.key, avisos.map((a) => a.key)))).map((x) => x.key));
    const para = st.usuarios.filter((u) => u.perfil === "RH" && u.ativo);
    const notif = avisos.filter((a) => !feitos.has(a.key)).flatMap((a) => para.map((u) => ({ id: randomUUID(), para: u.mat, em: agoraSP(), txt: a.txt, key: a.key, lida: false })));
    await gravarRastros(tx, { audit: [], notif });
    return notif;
  });
  if (novas.length) await enviarPush(novas);
}

/* ---------- feriados (API pública + regras de São Paulo) ---------- */
async function buscarFeriados(ano: number) {
  try {
    const r = await fetch(`https://brasilapi.com.br/api/feriados/v1/${ano}`, { signal: AbortSignal.timeout(6000), headers: { accept: "application/json" } });
    if (r.ok) {
      const dados = (await r.json()) as { date: string; name: string }[];
      if (Array.isArray(dados) && dados.length) return { itens: feriadosSP(ano, dados), origem: "BrasilAPI + regras da cidade de São Paulo" };
    }
  } catch (e) {
    app.log.warn(`BrasilAPI indisponível: ${(e as Error).message}`);
  }
  return { itens: feriadosSP(ano), origem: "regras locais da cidade de São Paulo (BrasilAPI indisponível)" };
}
/** Cadastra sozinho os feriados do ano atual e do próximo, uma vez por ano. O RH ainda pode remover ou incluir à mão. */
async function sincronizarFeriados() {
  const ano = Number(hojeSP().slice(0, 4));
  for (const a of [ano, ano + 1]) {
    const { itens, origem } = await buscarFeriados(a);
    await escrever(async (tx) => {
      const st = await carregarEstado(tx);
      if ((st.config.feriadosAuto ?? []).includes(a)) return;
      const antes = documentos(st);
      const sistema: Usuario = { mat: "sistema", nome: "Sistema", perfil: "RH", ativo: true };
      executar(st, sistema, { tipo: "feriado.importar", itens, origem: `Automático: ${origem}` }, ambiente());
      st.config.feriadosAuto = [...(st.config.feriadosAuto ?? []), a];
      await gravarDiferencas(tx, antes, st);
      await gravarRastros(tx, st);
    });
  }
}
app.get<{ Querystring: { ano?: string } }>("/feriados/sugestao", async (req, res) => {
  const st = await carregarEstado(db);
  const u = await quem(req, st);
  if (u?.perfil !== "RH") return recusar(res, 403, "Somente o RH consulta feriados.");
  const ano = Number(req.query.ano ?? hojeSP().slice(0, 4));
  if (!Number.isInteger(ano) || ano < 2026 || ano > 2100) return recusar(res, 400, "Ano inválido.");
  const { itens, origem } = await buscarFeriados(ano);
  const cadastrados = new Set(st.feriados.map((f) => f.data));
  return { ano, origem, itens: itens.map((f) => ({ ...f, existe: cadastrados.has(f.data) })) };
});

/* ---------- avisos no aparelho (Web Push) ---------- */
async function enviarPush(novas: Notificacao[], teste = false) {
  if (!pushLigado || !novas.length) return;
  const subs = await db.select().from(assinaturasPush).where(inArray(assinaturasPush.mat, [...new Set(novas.map((n) => n.para))]));
  if (!subs.length) return;
  const mortas: string[] = [];
  await Promise.allSettled(
    novas.flatMap((n) =>
      subs.filter((s) => s.mat === n.para).map(async (s) => {
        const url = n.key?.startsWith("com:") ? `/#/com-ver?id=${n.key.slice(4)}` : "/#/notif";
        const carga = JSON.stringify({ titulo: APP_NOME, corpo: n.txt.slice(0, 200), url, tag: n.key ?? n.id, teste });
        try {
          await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, carga, { TTL: 86_400, urgency: "high" });
        } catch (e) {
          const codigo = (e as { statusCode?: number }).statusCode;
          if (codigo === 404 || codigo === 410) mortas.push(s.endpoint);
          else app.log.warn(`push falhou (${codigo ?? "?"})`);
        }
      }),
    ),
  );
  if (mortas.length) await db.delete(assinaturasPush).where(inArray(assinaturasPush.endpoint, mortas));
}

app.get("/push/chave", async () => ({ chave: pushLigado ? env.VAPID_PUBLIC_KEY : null }));
const corpoPush = z.object({ endpoint: z.url().max(1000), keys: z.object({ p256dh: z.string().max(200), auth: z.string().max(100) }) });
app.post("/push/assinar", async (req, res) => {
  const b = corpoPush.safeParse(req.body);
  const u = await quem(req, await carregarEstado(db));
  if (!u) return recusar(res, 401, "Sessão encerrada.");
  if (u.espelho) return recusar(res, 403, SO_CONSULTA);
  if (!pushLigado) return recusar(res, 503, "Avisos no aparelho ainda não foram configurados no servidor.");
  if (!b.success) return recusar(res, 400, "Assinatura inválida.");
  const v = { endpoint: b.data.endpoint, mat: u.mat, p256dh: b.data.keys.p256dh, auth: b.data.keys.auth, agente: String(req.headers["user-agent"] ?? "").slice(0, 200) };
  await db.insert(assinaturasPush).values(v).onConflictDoUpdate({ target: assinaturasPush.endpoint, set: v });
  return { ok: true };
});
app.post("/push/cancelar", async (req, res) => {
  const b = z.object({ endpoint: z.string().max(1000) }).safeParse(req.body);
  if (!b.success) return recusar(res, 400, "Assinatura inválida.");
  await db.delete(assinaturasPush).where(eq(assinaturasPush.endpoint, b.data.endpoint));
  return { ok: true };
});
app.post("/push/teste", async (req, res) => {
  const u = await quem(req, await carregarEstado(db));
  if (!u) return recusar(res, 401, "Sessão encerrada.");
  if (!pushLigado) return recusar(res, 503, "Avisos no aparelho ainda não foram configurados no servidor.");
  const [tem] = await db.select().from(assinaturasPush).where(eq(assinaturasPush.mat, u.mat)).limit(1);
  if (!tem) return recusar(res, 422, "Este aparelho ainda não está cadastrado. Ative os avisos primeiro.");
  await enviarPush([{ id: randomUUID(), para: u.mat, em: agoraSP(), txt: "Teste: se você está lendo isto, os avisos estão funcionando neste aparelho.", key: null, lida: true }], true);
  return { ok: true };
});

/* ---------- anexos ---------- */
const corpoAnexo = z.object({ nome: z.string().min(1).max(200), base64: z.string().max(14_500_000) });
app.post("/anexos", { bodyLimit: 15 * 1024 * 1024 }, async (req, res) => {
  const st = await carregarEstado(db);
  const u = await quem(req, st);
  if (!u || u.perfil === "FISCAL") return recusar(res, 403, "Seu perfil não envia anexos.");
  if (u.espelho) return recusar(res, 403, SO_CONSULTA);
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
  const u = olhosDe(st, await quem(req, st));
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
