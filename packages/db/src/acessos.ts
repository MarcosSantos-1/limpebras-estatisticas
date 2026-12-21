/**
 * Gera códigos de ativação para quem ainda não tem senha e grava em acessos-iniciais.csv (fora do Git).
 * Uso: pnpm db:acessos [matrícula ...]   (sem matrícula: todos os usuários ativos sem senha)
 */
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { ROT_PERFIL } from "@limpebras/domain";
import { config } from "dotenv";
import { carregarEstado } from "./estado.ts";
import { criarBanco } from "./index.ts";
import { credenciais } from "./schema.ts";
import { novoCodigo, sha256 } from "./senhas.ts";

const raiz = (a: string) => fileURLToPath(new URL(`../../../${a}`, import.meta.url));
config({ path: [raiz(".env.local"), raiz(".env")], quiet: true });

const { db, pool } = criarBanco(process.env.DATABASE_URL ?? "");
try {
  const st = await carregarEstado(db);
  const comSenha = new Set((await db.select().from(credenciais)).filter((c) => c.senha).map((c) => c.mat));
  const pedidas = process.argv.slice(2);
  const alvo = st.usuarios.filter((u) => u.ativo && (pedidas.length ? pedidas.includes(u.mat) : !comSenha.has(u.mat)));
  const linhas = ["Matrícula;Nome;Perfil;Código de ativação"];
  for (const u of alvo) {
    const codigo = novoCodigo();
    const valores = { mat: u.mat, senha: null, codigo: sha256(codigo), codigoVisivel: null, tentativas: 0, bloqueadoAte: null };
    await db.insert(credenciais).values(valores).onConflictDoUpdate({ target: credenciais.mat, set: valores });
    linhas.push(`${u.mat};${u.nome};${ROT_PERFIL[u.perfil]};${codigo}`);
  }
  writeFileSync(raiz("acessos-iniciais.csv"), `﻿${linhas.join("\r\n")}\r\n`, "utf8");
  console.log(`${alvo.length} código(s) gravado(s) em acessos-iniciais.csv`);
} finally {
  await pool.end();
}
