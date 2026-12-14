/**
 * Carga inicial dos dados oficiais contidos no protótipo (index.html, fora do Git).
 * Uso: pnpm db:importar [--substituir]
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { agoraSP, estadoVazio, type Estado } from "@limpebras/domain";
import { config } from "dotenv";
import { sql } from "drizzle-orm";
import { documentos, gravarDocumentos, gravarRastros } from "./estado.ts";
import { criarBanco } from "./index.ts";
import { registros } from "./schema.ts";

const raiz = (a: string) => fileURLToPath(new URL(`../../../${a}`, import.meta.url));
config({ path: [raiz(".env.local"), raiz(".env")], quiet: true });

const html = readFileSync(raiz("index.html"), "utf8");
const bruto = html.match(/id="dados-oficiais">([\s\S]*?)<\/script>/)?.[1];
if (!bruto) throw new Error("index.html sem o bloco de dados oficiais");
const D = JSON.parse(bruto);
const txt = (v: unknown) => (v === null || v === undefined ? "" : String(v));

const st: Estado = estadoVazio();
st.usuarios = D.usuarios.map((u: any) => ({ mat: txt(u.mat), nome: u.nome, perfil: u.perfil, ativo: true }));
st.lotes = D.lotes.map((l: any) => ({ ...l, id: txt(l.id), nome: l.nome || l.unidadeNome || "", fiscal: txt(l.fiscal), enc: txt(l.enc), coord: txt(l.coord) }));
st.colab = D.colab.map((c: any) => ({ ...c, mat: txt(c.mat), lote: txt(c.lote), cargo: txt(c.cargo) }));
st.ferias = D.ferias.map((f: any) => ({ ...f, id: txt(f.id), mat: txt(f.mat) }));
st.atestados = (D.atestados ?? []).map((f: any) => ({ ...f, id: txt(f.id), mat: txt(f.mat) }));
st.afastamentos = D.afastamentos.map((f: any) => ({ ...f, id: txt(f.id), mat: txt(f.mat) }));
st.feriados = D.feriados;
st.subs = (D.subs ?? []).map((s: any) => ({ ...s, id: txt(s.id) }));
st.codigos = D.codigos.map((c: any) => ({ ...c, seq: c.cod === "SU", automatico: !!c.automatico || c.cod === "FE" }));
st.config = { ...st.config, devolucaoRH: D.config.devolucaoRH, etapaEspecial: !!D.config.etapaEspecial };

// Acesso do responsável pela implantação (bloquear depois que o RH assumir).
st.usuarios.push({ mat: "999999", nome: "Administrador (implantação)", perfil: "RH", ativo: true });

st.audit.push({
  id: crypto.randomUUID(),
  em: agoraSP(),
  por: "sistema",
  acao: "Carga dos dados oficiais da Limpebras",
  ent: "Sistema",
  antes: "",
  depois: `${st.usuarios.length} usuários, ${st.lotes.length} lotes, ${st.colab.length} colaboradores, ${st.ferias.length} férias, ${st.afastamentos.length} afastamentos, ${st.feriados.length} feriados`,
  just: `Banco oficial do ESTATÍSTICA lido em ${D.fonte.extraido_em} (SHA-256 ${D.fonte.sha256.slice(0, 16)}…)`,
});

const { db, pool } = criarBanco(process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL ?? "");
try {
  await db.transaction(async (tx) => {
    const [linha] = await tx.select({ n: sql<number>`count(*)::int` }).from(registros);
    if (linha!.n > 0) {
      if (!process.argv.includes("--substituir")) throw new Error(`O banco já tem ${linha!.n} registros. Use --substituir para recarregar (apaga lançamentos).`);
      await tx.delete(registros);
    }
    await gravarDocumentos(tx, [...documentos(st).values()]);
    await gravarRastros(tx, st);
  });
  console.log(st.audit[0]!.depois);
} finally {
  await pool.end();
}
