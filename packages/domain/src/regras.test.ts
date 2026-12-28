import assert from "node:assert/strict";
import { test } from "node:test";
import { addDias, competencias, hojeSP } from "./datas.ts";
import { analisarExclusao, avisosExperiencia, cartoesDe, colabsDia, efetivarLotes, erroPeriodo, fopag, lerMatriculas, movimentos, navItens, periodosDe, prazoCartao, respEm, resumoCartoes, sitCartao, statusDia, vencimentos, type OpCartao, alertasColab, casosConsecutivos, comNaoLidos, comPodeVer, estadoVazio, executar, impedimentoPerfil, motivoFinalDe, problemas, type Acao, type Estado, type Perfil, type Usuario } from "./index.ts";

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

/* ---------- regras do RH de dezembro/2026 ---------- */
/** Cenário com o catálogo completo e a admissão dentro da competência, para o desligamento não depender de dias antigos. */
function cenarioRH() {
  const c = cenario();
  for (const cod of ["AF", "SC", "LIC", "NA", "FJ", "DE"]) c.st.codigos.push({ cod, nome: cod, ativo: true, cor: "ok", motivo: cod === "FJ", horario: false, seq: false });
  const enviar = (data: string, itens: Record<string, { c: string; j?: string }>) => c.fazer("1", { tipo: "estatistica.enviar", lote: "101", data, itens });
  return { ...c, enviar };
}
const ambos = { "80101": { c: "P" }, "80102": { c: "P" } };

test("afastado entra sozinho no dia, não muda e não trava o envio", () => {
  const { st, fazer, enviar } = cenarioRH();
  assert.ok(fazer("1", { tipo: "afast.criar", mat: "80101", inicio: HOJE }).erro, "só o RH cadastra");
  assert.equal(fazer("4", { tipo: "afast.criar", mat: "80101", inicio: HOJE }).erro, undefined);
  assert.ok(fazer("4", { tipo: "afast.criar", mat: "80101", inicio: HOJE }).erro, "período sobreposto");
  assert.equal(enviar(HOJE, ambos).erro, undefined);
  assert.equal(st.est[chave]!.itens["80101"]!.c, "AF");
  assert.equal(st.est[chave]!.itens["80102"]!.c, "P");
});

test("afastamento retroativo reabre dia finalizado; retorno devolve só os dias depois da volta", () => {
  const { st, fazer, enviar } = cenarioRH();
  const dias = ["2026-12-09", "2026-12-10", "2026-12-11"];
  for (const d of dias) enviar(d, ambos);
  fazer("2", { tipo: "estatistica.aprovar", keys: dias.map((d) => `101|${d}`) });
  fazer("4", { tipo: "estatistica.finalizar", keys: dias.map((d) => `101|${d}`) });
  fazer("4", { tipo: "afast.criar", mat: "80101", inicio: "2026-12-10" });
  assert.deepEqual(dias.map((d) => st.est[`101|${d}`]!.status), ["FINALIZADA", "REABERTA", "REABERTA"]);
  assert.equal(st.est["101|2026-12-10"]!.itens["80101"]!.c, "AF");
  for (const d of dias.slice(1)) assert.equal(enviar(d, ambos).erro, undefined);
  fazer("4", { tipo: "afast.retorno", id: st.afastamentos[0]!.id, retorno: "2026-12-11" });
  assert.deepEqual(dias.map((d) => st.est[`101|${d}`]!.status), ["FINALIZADA", "ENVIADA", "DEVOLVIDA_FISCAL"]);
  assert.equal(st.est["101|2026-12-11"]!.itens["80101"], undefined);
});

test("AF, SC, LIC e NA não são opções de quem preenche", () => {
  const { st, fazer, enviar } = cenarioRH();
  for (const cod of ["AF", "SC", "LIC", "NA", "FE"]) {
    assert.match(enviar(HOJE, { ...ambos, "80101": { c: cod } }).erro!, /Faltam 1/, cod);
    assert.ok(fazer("1", { tipo: "estatistica.massa", lote: "101", data: HOJE, cod }).erro, cod);
  }
  // Rascunho antigo com NA de quem está afastado não pode ficar preso.
  st.est[chave] = { lote: "101", data: HOJE, status: "RASCUNHO", itens: { "80101": { c: "NA" } }, hist: [], salvo: null };
  st.afastamentos.push({ id: "a", mat: "80101", ini: HOJE, cod: "LIC", ativo: true });
  assert.equal(enviar(HOJE, ambos).erro, undefined);
  assert.equal(st.est[chave]!.itens["80101"]!.c, "LIC");
});

test("antes da admissão a pessoa não é cobrada", () => {
  const { st, enviar } = cenarioRH();
  st.colab[0]!.admissao = "2026-12-12";
  assert.equal(enviar("2026-12-11", { "80102": { c: "P" } }).erro, undefined);
  assert.match(enviar("2026-12-12", { "80102": { c: "P" } }).erro!, /Faltam 1/);
});

test("desligado só sai do lote quando os dias até a data são enviados, e volta se um dia for devolvido", () => {
  const { st, fazer, enviar } = cenarioRH();
  const x = st.colab[0]!;
  x.admissao = "2026-12-10";
  const editar = { tipo: "colab.editar", mat: "80101", cargo: x.cargo, lote: "101", ativo: true, motivo: "x" } as const;
  assert.ok(fazer("4", { ...editar, desligado: "2026-12-01" }).erro, "antes da admissão");
  assert.equal(fazer("4", { ...editar, desligado: "2026-12-11" }).erro, undefined);
  enviar("2026-12-10", ambos);
  assert.equal(x.ativo, true);
  assert.match(enviar("2026-12-11", { "80102": { c: "P" } }).erro!, /Faltam 1/);
  enviar("2026-12-11", ambos);
  assert.equal(x.ativo, false);
  assert.equal(enviar("2026-12-12", { "80102": { c: "P" } }).erro, undefined, "depois da data não é cobrado");
  fazer("2", { tipo: "estatistica.devolver", key: "101|2026-12-11", motivo: "x" });
  assert.equal(x.ativo, true);
  enviar("2026-12-11", ambos);
  assert.equal(x.ativo, false);
});

test("texto obrigatório aceita um caractere, mas não em branco; FJ mostra o aviso do RH", () => {
  const { st, fazer, enviar } = cenarioRH();
  assert.match(problemas(st, st.lotes[0]!, HOJE, { ...ambos, "80101": { c: "FJ" } })["80101"]!, /documento comprobatório/);
  assert.equal(enviar(HOJE, { ...ambos, "80101": { c: "FJ", j: "x" } }).erro, undefined);
  assert.ok(fazer("2", { tipo: "estatistica.devolver", key: chave, motivo: "  " }).erro);
  assert.equal(fazer("2", { tipo: "estatistica.devolver", key: chave, motivo: "x" }).erro, undefined);
});

test("planilhas: afastamento abre e encerra; readmissão limpa o desligamento antigo", () => {
  const { st, fazer } = cenarioRH();
  const importar = (planilha: "afastamentos" | "colab", texto: string) => fazer("4", { tipo: "importar.planilha", planilha, texto });
  assert.equal(importar("afastamentos", "80101;01/12/2026;;SC").erro, undefined);
  assert.equal(st.afastamentos[0]!.cod, "SC");
  assert.equal(importar("afastamentos", "80101;;10/12/2026;").erro, undefined);
  assert.equal(st.afastamentos[0]!.retorno, "2026-12-10");
  Object.assign(st.colab[1]!, { desligado: "2026-11-01", ativo: false });
  assert.equal(importar("colab", "80102;Pessoa 80102;Varredor;101;05/12/2026").erro, undefined);
  assert.equal(st.colab[1]!.desligado, undefined);
  assert.equal(st.colab[1]!.ativo, true);
});

/* ---------- etapa 2 ---------- */
test("reembolso finalizado: só o RH reabre, com motivo, mantendo o valor e avisando quem pediu", () => {
  const { st, fazer } = cenario();
  assert.equal(fazer("2", { tipo: "reemb.criar", mat: "80101", data: HOJE, motivo: "x" }).erro, undefined);
  fazer("3", { tipo: "reemb.aprovar", id: "R1" });
  fazer("4", { tipo: "reemb.valor", id: "R1", valor: "125,40" });
  assert.ok(fazer("4", { tipo: "reemb.reabrir", id: "R1", motivo: "x" }).erro, "ainda não finalizado");
  fazer("4", { tipo: "reemb.finalizar", id: "R1" });
  assert.ok(fazer("3", { tipo: "reemb.reabrir", id: "R1", motivo: "x" }).erro, "não é RH");
  assert.ok(fazer("4", { tipo: "reemb.reabrir", id: "R1", motivo: " " }).erro, "sem motivo");
  assert.equal(fazer("4", { tipo: "reemb.reabrir", id: "R1", motivo: "x" }).erro, undefined);
  assert.equal(st.reemb[0]!.status, "EM_ANALISE_RH");
  assert.equal(st.reemb[0]!.valor, 125.4);
  assert.ok(st.notif.some((x) => x.para === "2" && /reabriu o reembolso/.test(x.txt)));
  st.reemb[0]!.status = "FINALIZADA";
  st.reemb[0]!.enc = "4";
  assert.ok(fazer("4", { tipo: "reemb.reabrir", id: "R1", motivo: "x" }).erro, "nunca quem criou");
});

test("lote sem encarregado: o Coordenador responsável solicita e segue direto ao RH, sem autoaprovação", () => {
  const { st, fazer } = cenario();
  const pedir = { tipo: "reemb.criar", mat: "80101", data: HOJE, motivo: "x" } as const;
  assert.ok(fazer("3", pedir).erro, "com encarregado, o Coordenador não solicita");
  st.lotes[0]!.enc = "";
  st.usuarios.push({ mat: "5", nome: "Outro", perfil: "SUPERVISOR", ativo: true });
  assert.ok(fazer("5", pedir).erro, "não é o responsável");
  assert.equal(fazer("3", pedir).erro, undefined);
  assert.equal(st.reemb[0]!.status, "AGUARDANDO_RH");
  assert.ok(!st.reemb[0]!.hist.some((h) => /Aprovou/.test(h.acao)));
  fazer("4", { tipo: "reemb.devolver", id: "R1", motivo: "x" });
  st.lotes[0]!.enc = "2";
  assert.equal(fazer("3", { tipo: "reemb.corrigir", id: "R1", data: HOJE, motivo: "y" }).erro, undefined);
  assert.equal(st.reemb[0]!.status, "AGUARDANDO_RH");
});

test("comunicado: quem enviou apaga enquanto ninguém leu, e ele some para todos", () => {
  const { st, fazer } = cenario();
  const envio = { titulo: "Aviso", texto: "x", perfis: ["FISCAL", "ENCARREGADO"] as Perfil[], usuarios: [] };
  fazer("4", { tipo: "comunicado.enviar", envio, anexos: [] });
  const c = st.com[0]!;
  const orientador = st.usuarios[0]!;
  assert.ok(fazer("2", { tipo: "comunicado.apagar", id: c.id }).erro, "não foi quem enviou");
  assert.equal(fazer("4", { tipo: "comunicado.apagar", id: c.id }).erro, undefined);
  assert.equal(comPodeVer(orientador, c), false);
  assert.equal(comNaoLidos(st, orientador), 0);
  assert.ok(fazer("4", { tipo: "comunicado.lembrar", id: c.id }).erro);
  fazer("4", { tipo: "comunicado.enviar", envio, anexos: [] });
  assert.equal(st.com[1]!.num, 2, "o número apagado não é reaproveitado");
  fazer("1", { tipo: "comunicado.ler", id: st.com[1]!.id });
  assert.match(fazer("4", { tipo: "comunicado.apagar", id: st.com[1]!.id }).erro!, /já foi lido/);
});

test("perfil: não muda o próprio, o último RH, quem responde por lote nem quem está em substituição", () => {
  const { st, fazer } = cenario();
  const rh = st.usuarios[3]!;
  const novo = (mat: string, perfil: Perfil) => st.usuarios.push({ mat, nome: `Usuário ${mat}`, perfil, ativo: true });
  novo("7", "FISCAL");
  novo("8", "RH");
  const trava = (mat: string, editor = rh) => impedimentoPerfil(st, editor, st.usuarios.find((x) => x.mat === mat)!, HOJE);
  assert.match(trava("4"), /próprio/);
  for (const mat of ["1", "2", "3"]) assert.match(trava(mat), /lote\(s\) 101/);
  assert.equal(trava("7"), "");
  assert.equal(trava("8"), "");
  assert.match(trava("8", { mat: "x", nome: "x", perfil: "RH", ativo: true }), /^$/);
  st.usuarios[3]!.ativo = false;
  assert.match(trava("8"), /único acesso de RH/);
  st.usuarios[3]!.ativo = true;
  st.subs.push({ id: "s", titular: "1", subst: "7", ini: HOJE, fim: HOJE, motivo: "x", por: "4", ativo: true });
  assert.match(trava("7"), /substituição/);
  const importar = (texto: string) => fazer("4", { tipo: "importar.planilha", planilha: "usuarios", texto });
  assert.ok(importar("7;Usuário 7;Encarregado;S").erro, "a planilha respeita a trava");
  assert.ok(importar("4;RH;RH;N").erro, "nem desativa o próprio acesso");
  st.subs[0]!.ativo = false;
  assert.equal(importar("7;Usuário 7;Encarregado;S").erro, undefined);
  assert.equal(st.usuarios.find((x) => x.mat === "7")!.perfil, "ENCARREGADO");
});

test("abandono: finalizado guarda o motivo e não recebe novos registros", () => {
  const { st, fazer } = cenario();
  for (const data of ["2026-12-11", "2026-12-12", "2026-12-14"]) fazer("1", { tipo: "estatistica.salvar", lote: "101", data, itens: { "80101": { c: "FI" } } });
  const key = casosConsecutivos(st)[0]!.key;
  const contato = { tipo: "acomp.contato", key, meio: "Telefone", conseguiu: "nao", motivo: "x" } as const;
  assert.equal(fazer("4", contato).erro, undefined);
  assert.equal(fazer("4", { tipo: "acomp.finalizar", key, encerramento: "Outro motivo", motivo: "x" }).erro, undefined);
  assert.equal(motivoFinalDe(st.acomp[key]!), "Outro motivo");
  delete st.acomp[key]!.motivoFinal;
  assert.equal(motivoFinalDe(st.acomp[key]!), "Outro motivo", "ficha antiga");
  assert.ok(fazer("4", contato).erro);
});

/* ---------- etapas 3 e 4 (regras do RH de dezembro) ---------- */
test("experiência: admissão é o 1º dia; desligado não entra; aviso só com quantidade", () => {
  const { st } = cenario();
  st.colab[0]!.admissao = addDias(HOJE, -44); // 45º dia hoje
  st.colab[1]!.admissao = addDias(HOJE, -82); // 90º dia em 7 dias
  assert.deepEqual(vencimentos(st, HOJE, 7).map((v) => [v.c.mat, v.dia, v.faltam]), [["80101", 45, 0], ["80102", 90, 7]]);
  assert.equal(vencimentos(st, HOJE, 6).length, 1);
  assert.ok(avisosExperiencia(st, HOJE).every((a) => !a.txt.includes("Pessoa")));
  st.colab[0]!.desligado = HOJE;
  assert.equal(vencimentos(st, HOJE, 7).length, 1);
});

test("FOPAG: conta por matrícula, semana de FI uma vez, feriado e sem lote", () => {
  const { st } = cenario();
  st.feriados = [{ data: "2026-12-10", nome: "Teste" }] as Estado["feriados"];
  st.colab[1]!.escala = "12x36";
  st.colab.push({ mat: "80103", nome: "Pessoa 80103", cargo: "Varredor", lote: "", ativo: true });
  const por = (data: string, a: string, b: string, status = "FINALIZADA") => (st.est[`101|${data}`] = { lote: "101", data, status, itens: { "80101": { c: a }, "80102": { c: b } }, hist: [] } as unknown as Estado["est"][string]);
  por("2026-12-07", "FI", "P"); // segunda, antes do início
  por("2026-12-09", "FI", "P");
  por("2026-12-10", "P", "P");
  por("2026-12-14", "FI", "LT", "ENVIADA");
  const r = fopag(st, "2026-12-08", HOJE, HOJE);
  const [a, b, c] = r.linhas;
  assert.equal(a!.n.FI, 2);
  assert.equal(a!.n.dsr, 1); // a semana do dia 7 já tinha FI antes do período
  assert.equal(a!.n.feriado, 1);
  assert.equal(b!.n.feriado12, 1);
  assert.equal(b!.n.presenca, 3);
  assert.equal(a!.n.aberto, 1);
  assert.equal(a!.n.sem, 4); // 8, 11, 12 e 13
  assert.equal(c!.lote, "");
  assert.equal(r.avisos.length, 3);
  assert.ok(erroPeriodo("2026-01-01", "2027-01-02"));
});

function comLote102() {
  const x = cenario();
  x.st.usuarios.push({ mat: "5", nome: "Orientador B", perfil: "FISCAL", ativo: true });
  x.st.lotes.push({ id: "102", nome: "Outro", fiscal: "5", enc: "2", coord: "3" });
  return x;
}
const editar = (lote: string, inicioLote?: string): Acao => ({ tipo: "colab.editar", mat: "80101", cargo: "Varredor", lote, ativo: true, motivo: "remanejado", inicioLote });

test("mudança de lote por data: dia antigo fica no lote antigo e enviado bloqueia", () => {
  const { st, fazer } = comLote102();
  const ontem = addDias(HOJE, -1);
  assert.equal(fazer("1", { tipo: "estatistica.enviar", ...dia, data: ontem }).erro, undefined);
  assert.match(fazer("4", editar("102", ontem)).erro!, /já foi enviada/);
  assert.equal(st.colab[0]!.lote, "101");
  assert.equal(fazer("4", editar("102", HOJE)).erro, undefined);
  assert.equal(st.colab[0]!.lote, "102");
  assert.deepEqual(colabsDia(st, "101", ontem).map((c) => c.mat), ["80101", "80102"]);
  assert.deepEqual(colabsDia(st, "101", HOJE).map((c) => c.mat), ["80102"]);
  assert.deepEqual(colabsDia(st, "102", HOJE).map((c) => c.mat), ["80101"]);
  const p = periodosDe(st, st.colab[0]!);
  assert.deepEqual(p.map((x) => [x.lote, x.fiscal, x.fim]), [["101", "1", ontem], ["102", "5", ""]]);
  assert.equal(movimentos(st)[0]!.motivo, "remanejado");
});

test("mudança futura só vale no dia", () => {
  const { st, fazer } = comLote102();
  assert.equal(fazer("4", editar("102", addDias(HOJE, 3))).erro, undefined);
  assert.equal(st.colab[0]!.lote, "101");
  efetivarLotes(st, addDias(HOJE, 2));
  assert.equal(st.colab[0]!.lote, "101");
  efetivarLotes(st, addDias(HOJE, 3));
  assert.equal(st.colab[0]!.lote, "102");
  assert.ok(fazer("1", editar("102")).erro); // só o RH
});

test("troca de responsáveis guarda quem respondia antes e não aceita futuro", () => {
  const { st, fazer } = comLote102();
  const troca = (inicio?: string): Acao => ({ tipo: "lote.responsaveis", id: "101", fiscal: "5", enc: "2", motivo: "férias", inicio });
  assert.ok(fazer("4", troca(addDias(HOJE, 1))).erro);
  assert.equal(fazer("4", troca()).erro, undefined);
  assert.equal(respEm(st.lotes[0], addDias(HOJE, -1))!.fiscal, "1");
  assert.equal(respEm(st.lotes[0], HOJE)!.fiscal, "5");
});

test("direcionado ao Coordenador: ele preenche, vai direto ao RH e a devolução volta a ele", () => {
  const { st, fazer } = cenario();
  st.colab[0]!.lote = "";
  const dir = (mats: string[]): Acao => ({ tipo: "colab.direcionar", mats, coord: "3", inicio: HOJE, motivo: "sem equipe" });
  assert.ok(fazer("4", dir(["80102"])).erro); // tem orientador
  assert.ok(fazer("3", dir(["80101"])).erro); // só o RH
  assert.equal(fazer("4", dir(["80101"])).erro, undefined);
  const coord = st.usuarios[2]!;
  assert.ok(navItens(st, coord, HOJE).some((i) => i.id === "f-preencher"));
  assert.equal(statusDia(st, "DIR-3", addDias(HOJE, -1), HOJE), "FUTURO"); // antes do início não cobra
  const it = { lote: "DIR-3", data: HOJE, itens: { "80101": { c: "P" } } };
  assert.ok(fazer("1", { tipo: "estatistica.enviar", ...it }).erro);
  assert.equal(fazer("3", { tipo: "estatistica.enviar", ...it }).erro, undefined);
  const k = `DIR-3|${HOJE}`;
  assert.equal(st.est[k]!.status, "AGUARDANDO_RH");
  assert.equal(fazer("4", { tipo: "estatistica.devolver", key: k, motivo: "corrigir" }).erro, undefined);
  assert.equal(st.est[k]!.status, "DEVOLVIDA_FISCAL");
  assert.equal(fazer("3", { tipo: "estatistica.enviar", ...it }).erro, undefined);
  assert.equal(fazer("4", { tipo: "estatistica.finalizar", keys: [k] }).erro, undefined);
  assert.equal(fazer("4", { tipo: "colab.retirar", mats: ["80101"], motivo: "voltou" }).erro, undefined);
  assert.equal(st.est[k]!.itens["80101"]!.c, "P"); // o lançamento fica
});

test("exclusão: um erro bloqueia tudo e quem tem lançamento não sai", () => {
  const { st, fazer } = cenario();
  st.ferias = [{ id: "f", mat: "80102", ini: HOJE, fim: HOJE, ativo: true }] as Estado["ferias"];
  st.est["101|2026-12-01"] = { lote: "101", data: "2026-12-01", status: "RASCUNHO", itens: { "80101": { c: "P" } }, hist: [] } as unknown as Estado["est"][string];
  const ex = (mats: string[]): Acao => ({ tipo: "colab.excluir", mats, motivo: "duplicado" });
  assert.match(fazer("4", ex(["80101", "80102"])).erro!, /Nada foi excluído/);
  assert.equal(st.colab.length, 2);
  assert.ok(fazer("3", ex(["80102"])).erro);
  assert.equal(fazer("4", ex(["80102"])).erro, undefined);
  assert.equal(st.colab.length, 1);
  assert.equal(st.ferias.length, 0);
  assert.ok(analisarExclusao(st, lerMatriculas("Matrícula;Nome\n80101;Outro Nome"))[0]!.erro.includes("nome"));
});

test("cartão de ponto: prazo, atraso, relação, entregas e regularização", () => {
  const { st, fazer } = cenario();
  st.feriados = [{ data: "2026-12-01", nome: "Teste" }] as Estado["feriados"];
  assert.equal(prazoCartao(st, "2026-11"), "2026-12-02");
  assert.equal(prazoCartao(st, "2026-07"), "2026-08-03"); // dia 1º é sábado
  const imp = (modo: "RELACAO" | "ENTREGAS", texto: string, retirar = false): Acao => ({ tipo: "cartao.importar", modo, comp: "2026-11", texto, retirar });
  assert.ok(fazer("2", imp("RELACAO", "80101")).erro);
  assert.ok(fazer("4", imp("RELACAO", "80101\n99999")).erro);
  assert.equal(Object.keys(st.cartoes).length, 0);
  assert.equal(fazer("4", imp("RELACAO", "Matrícula\n80101\n80102")).erro, undefined);
  const k = st.cartoes["2026-11|80101"]!;
  assert.equal(sitCartao(k, "2026-12-04"), "PENDENTE");
  assert.equal(sitCartao(k, "2026-12-05"), "ATRASO");
  const reg = (op: OpCartao, motivo?: string, detalhe?: string): Acao => ({ tipo: "cartao.registrar", id: k.id, op, motivo, detalhe });
  assert.ok(fazer("4", reg("REFAZER", "Documento com rasuras")).erro); // ainda não entregue
  assert.equal(fazer("4", imp("ENTREGAS", "80101")).erro, undefined);
  assert.ok(fazer("4", reg("REFAZER", "Outro motivo")).erro);
  assert.equal(fazer("4", reg("REFAZER", "Documento com rasuras")).erro, undefined);
  assert.equal(fazer("4", imp("ENTREGAS", "80101")).erro, undefined);
  assert.equal(k.sit, "REFAZER"); // a planilha não mexe em correção aberta
  assert.equal(fazer("4", reg("REGULARIZAR")).erro, undefined);
  assert.equal(fazer("4", imp("RELACAO", "80101", true)).erro, undefined);
  assert.equal(st.cartoes["2026-11|80102"]!.fora, true);
  assert.equal(resumoCartoes(cartoesDe(st, "2026-11"), HOJE).pct, 100);
  assert.equal(k.hist.length, 4);
});
