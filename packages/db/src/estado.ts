import { type Estado, addDias, estadoVazio, hojeSP } from "@limpebras/domain";
import { and, eq, inArray, sql } from "drizzle-orm";
import type { Banco } from "./index.ts";
import { auditoria, notificacoes, registros } from "./schema.ts";

type Tx = Parameters<Parameters<Banco["transaction"]>[0]>[0];
export type Executor = Banco | Tx;

const LISTAS = {
  usuarios: "mat",
  lotes: "id",
  colab: "mat",
  ferias: "id",
  atestados: "id",
  afastamentos: "id",
  feriados: "data",
  subs: "id",
  codigos: "cod",
  reemb: "id",
  com: "id",
  impRH: "id",
} as const;
const MAPAS = ["est", "acomp", "avisados", "cartoes"] as const;

/** Carrega cadastros e movimentos. Dias com mais de 400 dias ficam fora (os alertas olham 12 meses). */
export async function carregarEstado(db: Executor): Promise<Estado> {
  const st = estadoVazio();
  const corte = addDias(hojeSP(), -400);
  const linhas = await db
    .select({ colecao: registros.colecao, id: registros.id, dados: registros.dados })
    .from(registros)
    .where(sql`case ${registros.colecao} when 'est' then ${registros.dados}->>'data' >= ${corte} when 'cartoes' then ${registros.dados}->>'comp' >= ${corte.slice(0, 7)} else true end`);
  const alvo = st as unknown as Record<string, unknown[] & Record<string, unknown>>;
  for (const l of linhas) {
    if (l.colecao === "config") st.config = { ...st.config, ...(l.dados as object) };
    else if ((MAPAS as readonly string[]).includes(l.colecao)) alvo[l.colecao]![l.id] = l.dados;
    else alvo[l.colecao]!.push(l.dados);
  }
  st.reemb.sort((a, b) => a.num - b.num);
  st.com.sort((a, b) => a.num - b.num);
  st.impRH.sort((a, b) => a.id.localeCompare(b.id));
  return st;
}

/** Documentos do estado, por "coleção\u0000id". */
export function documentos(st: Estado) {
  const docs = new Map<string, { colecao: string; id: string; json: string }>();
  const por = (colecao: string, id: string, v: unknown) => docs.set(`${colecao}\u0000${id}`, { colecao, id, json: JSON.stringify(v) });
  const origem = st as unknown as Record<string, Record<string, unknown>[] & Record<string, unknown>>;
  for (const [nome, chave] of Object.entries(LISTAS)) for (const item of origem[nome]!) por(nome, String(item[chave]), item);
  for (const nome of MAPAS) for (const [id, v] of Object.entries(origem[nome]!)) por(nome, id, v);
  por("config", "config", st.config);
  return docs;
}

export async function gravarDocumentos(db: Executor, lista: { colecao: string; id: string; json: string }[]) {
  for (let i = 0; i < lista.length; i += 500)
    await db
      .insert(registros)
      .values(lista.slice(i, i + 500).map((d) => ({ colecao: d.colecao, id: d.id, dados: JSON.parse(d.json) })))
      .onConflictDoUpdate({ target: [registros.colecao, registros.id], set: { dados: sql`excluded.dados`, atualizadoEm: sql`now()` } });
}

/** Grava só o que mudou em relação à fotografia anterior. */
export async function gravarDiferencas(db: Executor, antes: Map<string, { colecao: string; id: string; json: string }>, st: Estado) {
  const depois = documentos(st);
  await gravarDocumentos(db, [...depois].filter(([k, d]) => antes.get(k)?.json !== d.json).map(([, d]) => d));
  const removidos = new Map<string, string[]>();
  for (const [k, d] of antes) if (!depois.has(k)) removidos.set(d.colecao, [...(removidos.get(d.colecao) ?? []), d.id]);
  for (const [colecao, ids] of removidos) await db.delete(registros).where(and(eq(registros.colecao, colecao), inArray(registros.id, ids)));
}

export async function gravarRastros(db: Executor, st: Pick<Estado, "audit" | "notif">) {
  if (st.audit.length) await db.insert(auditoria).values(st.audit);
  if (st.notif.length) await db.insert(notificacoes).values(st.notif.map((n) => ({ ...n, key: n.key ?? null })));
}
