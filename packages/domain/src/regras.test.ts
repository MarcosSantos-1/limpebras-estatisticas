import assert from "node:assert/strict";
import { test } from "node:test";
import { competencias, hojeSP } from "./datas.ts";
import { alertasColab, casosConsecutivos, estadoVazio, executar, type Acao, type Estado, type Usuario } from "./index.ts";

const HOJE = "2026-12-14";
let n = 0;
const amb = { hoje: HOJE, agora: `${HOJE} 10:00`, id: () => String(++n) };

/** Dados fictícios, só para os testes. */
function cenario() {
  const st: Estado = estadoVazio();
  st.usuarios = [
    { mat: "1", nome: "Orientador", perfil: "FISCAL", ativo: true },
    { mat: "2", nome: "Encarregado", perfil: "ENCARREGADO", ativo: true },
    { mat: "3", nome: "Coordenador", perfil: "SUPERVISOR", ativo: true },
    { mat: "4", nome: "RH", perfil: "RH", ativo: true },
  ];
  st.lotes = [{ id: "101", nome: "Lote", fiscal: "1", enc: "2", coord: "3" }];
  st.colab = ["80101", "80102"].map((mat) => ({ mat, nome: `Pessoa ${mat}`, cargo: "Varredor", lote: "101", ativo: true, folga: [0] }));
  st.codigos = ["P", "FI", "FE", "FO", "LT", "SU"].map((cod) => ({ cod, nome: cod, ativo: true, cor: "ok", motivo: cod === "LT" || cod === "SU", horario: cod === "LT", seq: cod === "SU" }));
  const u = (mat: string) => st.usuarios.find((x) => x.mat === mat) as Usuario;
  const fazer = (mat: string, a: Acao) => executar(st, u(mat), a, amb);
  return { st, fazer };
}
const dia = { lote: "101", data: HOJE, itens: { "80101": { c: "P" }, "80102": { c: "P" } } };
const chave = `101|${HOJE}`;

test("competência com corte no dia 20 e fuso de São Paulo", () => {
  assert.equal(competencias("2026-12-21").at(-1)!.id, "2027-01");
  assert.equal(hojeSP(new Date("2026-12-15T01:00:00Z")), "2026-12-14");
});

test("orientador envia, encarregado aprova, RH finaliza", () => {
  const { st, fazer } = cenario();
  assert.equal(fazer("1", { tipo: "estatistica.enviar", ...dia }).erro, undefined);
  assert.equal(fazer("2", { tipo: "estatistica.aprovar", keys: [chave] }).erro, undefined);
  assert.equal(fazer("4", { tipo: "estatistica.finalizar", keys: [chave] }).erro, undefined);
  assert.equal(st.est[chave]!.status, "FINALIZADA");
});

test("não envia dia incompleto nem data futura; coordenador não aprova lote com encarregado", () => {
  const { fazer } = cenario();
  assert.match(fazer("1", { tipo: "estatistica.enviar", ...dia, itens: { "80101": { c: "P" } } }).erro!, /Faltam 1/);
  assert.ok(fazer("1", { tipo: "estatistica.salvar", ...dia, data: "2026-12-15" }).erro);
  fazer("1", { tipo: "estatistica.enviar", ...dia });
  assert.ok(fazer("3", { tipo: "estatistica.aprovar", keys: [chave] }).erro);
});

test("férias bloqueiam outro lançamento", () => {
  const { st, fazer } = cenario();
  st.ferias.push({ id: "f", mat: "80101", ini: HOJE, fim: HOJE, ativo: true });
  fazer("1", { tipo: "estatistica.salvar", ...dia });
  assert.equal(st.est[chave]!.itens["80101"]!.c, "FE");
});

test("três faltas seguidas abrem acompanhamento; folga não interrompe", () => {
  const { st, fazer } = cenario();
  for (const data of ["2026-12-11", "2026-12-12", "2026-12-14"]) fazer("1", { tipo: "estatistica.salvar", lote: "101", data, itens: { "80101": { c: "FI" } } });
  assert.equal(casosConsecutivos(st).length, 1);
  assert.deepEqual(alertasColab(st, "80101", HOJE, "FI").map((a) => a.tipo), ["FALTA", "CONSEC"]);
});

test("cadastros são exclusivos do RH", () => {
  const { fazer } = cenario();
  assert.ok(fazer("2", { tipo: "feriado.criar", data: "2026-12-25", nome: "Natal", abr: "Nacional" }).erro);
  assert.equal(fazer("4", { tipo: "feriado.criar", data: "2026-12-25", nome: "Natal", abr: "Nacional" }).erro, undefined);
});
