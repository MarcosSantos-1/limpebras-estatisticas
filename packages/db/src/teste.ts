/**
 * Cria (ou reaproveita) dois usuários de teste: um Orientador e um Encarregado, cada um com um novo código de ativação.
 * Uso: pnpm db:teste [--com-lote]
 *   --com-lote  também cria o Lote TESTE (999) com 3 colaboradores fictícios, para os dois terem o que preencher e aprovar.
 * Os códigos vão para acessos-teste.csv (fora do Git). Rode no banco de desenvolvimento; em produção, só se o RH pedir.
 */
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { ROT_PERFIL, type Colaborador, type Lote, type Usuario } from "@limpebras/domain";
import { config } from "dotenv";
import { carregarEstado, gravarDocumentos } from "./estado.ts";
import { criarBanco } from "./index.ts";
import { credenciais } from "./schema.ts";
import { novoCodigo, sha256 } from "./senhas.ts";

const raiz = (a: string) => fileURLToPath(new URL(`../../../${a}`, import.meta.url));
config({ path: [raiz(".env.local"), raiz(".env")], quiet: true });

const TESTE: Usuario[] = [
  { mat: "900001", nome: "Orientador de Teste", perfil: "FISCAL", ativo: true },
  { mat: "900002", nome: "Encarregado de Teste", perfil: "ENCARREGADO", ativo: true },
];

const { db, pool } = criarBanco(process.env.DATABASE_URL ?? "");
try {
  const st = await carregarEstado(db);
  const docs: { colecao: string; id: string; json: string }[] = [];
  for (const u of TESTE) {
    const atual = st.usuarios.find((x) => x.mat === u.mat);
    docs.push({ colecao: "usuarios", id: u.mat, json: JSON.stringify({ ...u, ...(atual ? { ultimo: atual.ultimo } : {}) }) });
  }
  if (process.argv.includes("--com-lote")) {
    const coord = st.usuarios.find((u) => u.perfil === "SUPERVISOR" && u.ativo)?.mat ?? "";
    const lote: Lote = { id: "999", nome: "TESTE (fictício)", fiscal: "900001", enc: "900002", coord };
    docs.push({ colecao: "lotes", id: lote.id, json: JSON.stringify(lote) });
    for (const [i, nome] of ["Colaborador Teste Um", "Colaborador Teste Dois", "Colaborador Teste Três"].entries()) {
      const c: Colaborador = { mat: `99900${i + 1}`, nome, cargo: "AGENTE DE LIMPEZA", lote: "999", ativo: true, folga: [0] };
      docs.push({ colecao: "colab", id: c.mat, json: JSON.stringify(c) });
    }
  }
  await gravarDocumentos(db, docs);

  const linhas = ["Matrícula;Nome;Perfil;Código de ativação"];
  for (const u of TESTE) {
    const codigo = novoCodigo();
    const v = { mat: u.mat, senha: null, codigo: sha256(codigo), codigoVisivel: null, tentativas: 0, bloqueadoAte: null };
    await db.insert(credenciais).values(v).onConflictDoUpdate({ target: credenciais.mat, set: v });
    linhas.push(`${u.mat};${u.nome};${ROT_PERFIL[u.perfil]};${codigo}`);
  }
  writeFileSync(raiz("acessos-teste.csv"), `﻿${linhas.join("\r\n")}\r\n`, "utf8");
  console.log(`${TESTE.length} usuários de teste prontos. Códigos em acessos-teste.csv`);
} finally {
  await pool.end();
}
