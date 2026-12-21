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

test("feriados de São Paulo: Páscoa, Corpus Christi e importação sem duplicar", async () => {
  const { pascoa, feriadosSP } = await import("./feriados.ts");
  assert.equal(pascoa(2026), "2026-04-05");
  assert.equal(pascoa(2027), "2027-03-28");
  const f = feriadosSP(2026);
  assert.equal(f.find((x) => x.nome === "Corpus Christi")?.data, "2026-06-04");
  assert.equal(f.find((x) => x.nome === "Sexta-feira Santa")?.data, "2026-04-03");
  assert.ok(f.some((x) => x.data === "2026-01-25" && x.abr === "Municipal"));
  assert.ok(f.some((x) => x.data === "2026-07-09" && x.abr === "Estadual"));
  // A API nacional não traz Carnaval nem duplica o que já existe.
  const api = [{ date: "2026-02-17", name: "Carnaval" }, { date: "2026-12-25", name: "Natal" }, { date: "2026-05-02", name: "Novo feriado federal" }];
  const m = feriadosSP(2026, api);
  assert.ok(!m.some((x) => x.data === "2026-02-17"));
  assert.equal(m.filter((x) => x.data === "2026-12-25").length, 1);
  assert.ok(m.some((x) => x.data === "2026-05-02"));
  const { st, fazer } = cenario();
  assert.equal(fazer("4", { tipo: "feriado.importar", itens: f }).erro, undefined);
  assert.equal(st.feriados.length, f.length);
  assert.ok(fazer("4", { tipo: "feriado.importar", itens: f }).erro);
  assert.ok(fazer("2", { tipo: "feriado.importar", itens: f }).erro);
});

test("comunicado avisa os destinatários e o lembrete só vai a quem não leu", () => {
  const { st, fazer } = cenario();
  const r = fazer("4", { tipo: "comunicado.enviar", envio: { titulo: "Aviso", texto: "Texto", perfis: ["FISCAL", "ENCARREGADO"], usuarios: [], importante: true }, anexos: [] });
  assert.equal(r.erro, undefined);
  assert.equal(st.notif.filter((n) => n.key?.startsWith("com:")).length, 2);
  const id = st.com[0]!.id;
  fazer("1", { tipo: "comunicado.ler", id });
  st.notif.length = 0;
  assert.equal(fazer("4", { tipo: "comunicado.lembrar", id }).erro, undefined);
  assert.deepEqual(st.notif.map((n) => n.para), ["2"]);
  assert.ok(fazer("1", { tipo: "comunicado.lembrar", id }).erro);
});

test("encarregado que preenche o próprio lote envia direto ao RH, sem autoaprovação", () => {
  const { st, fazer } = cenario();
  st.lotes[0]!.fiscal = "2"; // o encarregado também é o orientador do lote
  assert.equal(fazer("2", { tipo: "estatistica.enviar", ...dia }).msg, "Enviada ao RH.");
  assert.equal(st.est[chave]!.status, "AGUARDANDO_RH");
  assert.ok(st.notif.some((n) => n.para === "4"));
  assert.equal(fazer("4", { tipo: "estatistica.finalizar", keys: [chave] }).erro, undefined);
  assert.equal(st.est[chave]!.status, "FINALIZADA");
});
