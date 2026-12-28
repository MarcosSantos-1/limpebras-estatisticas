import type { Contexto } from "./acoes.ts";
import { addDias, fmtL } from "./datas.ts";
import { atualizarDesligado } from "./efeitos.ts";
import { EDITAVEL, colab, dataValida, lote, loteEm, normBusca, nomeU, usuario } from "./regras.ts";
import type { Colaborador, Estado, Lote, Responsaveis } from "./tipos.ts";

type Erro = { erro: string };
type Feito = Erro | { msg: string };
export const LIMITE_FUTURO = 60;

/* ---------- lote do colaborador por vigência ---------- */
/** O que impede a mudança de lote na data. Vazio: pode mudar. */
export function impedimentoLote(st: Estado, x: Colaborador, para: string, data: string, hoje: string): string {
  if (!dataValida(data)) return "Data de início inválida.";
  if (data > addDias(hoje, LIMITE_FUTURO)) return `A mudança pode ser agendada para até ${LIMITE_FUTURO} dias à frente.`;
  if (x.admissao && data < x.admissao) return `Data anterior à admissão (${fmtL(x.admissao)}).`;
  const depois = x.vinc?.find((v) => v.ini > data);
  if (depois) return `Já existe mudança de lote registrada a partir de ${fmtL(depois.ini)}.`;
  const de = loteEm(x, data);
  if (de === para) return para ? `Já está no lote ${para} nesta data.` : "Já está sem lote nesta data.";
  const presa = Object.values(st.est)
    .filter((e) => e.data >= data && !EDITAVEL.includes(e.status) && (e.lote === para || (e.lote === de && !!e.itens[x.mat]?.c)))
    .sort((a, b) => b.data.localeCompare(a.data))[0];
  return presa ? `A estatística do lote ${presa.lote} de ${fmtL(presa.data)} já foi enviada. Use uma data depois dela.` : "";
}
/** Hoje, ou amanhã quando a estatística de hoje já foi enviada. */
export const dataMudanca = (st: Estado, x: Colaborador, para: string, hoje: string) => (/já foi enviada/.test(impedimentoLote(st, x, para, hoje, hoje)) ? addDias(hoje, 1) : hoje);

/** Muda o lote a partir da data, sem apagar o vínculo anterior. */
export function mudarLote(c: Contexto, x: Colaborador, para: string, data: string, motivo: string): string {
  const e = impedimentoLote(c.st, x, para, data, c.hoje);
  if (e) return e;
  const de = loteEm(x, data);
  x.vinc = [...(x.vinc ?? [{ lote: x.lote, ini: "" }]), { lote: para, ini: data, por: c.u.mat, em: c.agora, motivo: motivo.trim() }];
  for (const d of Object.values(c.st.est)) if (d.lote === de && d.data >= data && EDITAVEL.includes(d.status)) delete d.itens[x.mat];
  x.lote = loteEm(x, c.hoje);
  c.aud("Mudou de lote", `Colaborador ${x.mat}`, de ? `lote ${de}` : "sem lote", `${para ? `lote ${para}` : "sem lote"} a partir de ${fmtL(data)}`, motivo);
  if (x.desligado) atualizarDesligado(c, x);
  return "";
}
/** Mudança agendada passa a valer no dia. Altera só o lote atual; o histórico já está gravado. */
export function efetivarLotes(st: Estado, hoje: string) {
  for (const x of st.colab) {
    if (!x.vinc) continue;
    const l = loteEm(x, hoje);
    if (x.lote !== l) x.lote = l;
  }
}

/* ---------- responsáveis do lote por vigência ---------- */
export function trocarResponsaveis(c: Contexto, L: Lote, novo: Partial<Pick<Lote, "fiscal" | "enc" | "coord">>, motivo: string, data = c.hoje) {
  L.resp ??= [{ ini: "", fiscal: L.fiscal, enc: L.enc, coord: L.coord }];
  Object.assign(L, novo);
  L.resp.push({ ini: data, fiscal: L.fiscal, enc: L.enc, coord: L.coord, por: c.u.mat, em: c.agora, motivo: motivo.trim() });
}
export function impedimentoData(L: Lote, data: string, hoje: string) {
  if (!dataValida(data)) return "Data de início inválida.";
  if (data > hoje) return "A troca de responsável não aceita data futura.";
  const ult = L.resp?.at(-1)?.ini ?? "";
  return data < ult ? `Já existe troca registrada em ${fmtL(ult)}.` : "";
}
export function respEm(L: Lote | undefined, data: string): Responsaveis | undefined {
  if (!L) return undefined;
  let r: Responsaveis = L.resp?.[0] ?? { ini: "", fiscal: L.fiscal, enc: L.enc, coord: L.coord };
  for (const x of L.resp ?? []) if (x.ini <= data) r = x;
  return r;
}

export type Periodo = { lote: string; ini: string; fim: string; fiscal: string; enc: string; coord: string; estimado: boolean };
/** Lote e responsáveis do colaborador, período a período. `estimado`: anterior ao início do histórico no sistema. */
export function periodosDe(st: Estado, x: Colaborador): Periodo[] {
  const r: Periodo[] = [];
  const vs = x.vinc ?? [{ lote: x.lote, ini: "" }];
  vs.forEach((v, i) => {
    const prox = vs[i + 1]?.ini;
    if (prox !== undefined && prox <= v.ini) return; // corrigido no mesmo dia
    const fimV = prox ? addDias(prox, -1) : "";
    const L = lote(st, v.lote);
    const cortes = [v.ini, ...(L?.resp ?? []).map((q) => q.ini).filter((q) => q > v.ini && (!fimV || q <= fimV))];
    [...new Set(cortes)].forEach((ini, k, a) => {
      const q = respEm(L, ini);
      r.push({ lote: v.lote, ini, fim: a[k + 1] ? addDias(a[k + 1]!, -1) : fimV, fiscal: q?.fiscal ?? "", enc: q?.enc ?? "", coord: q?.coord ?? "", estimado: !ini || q?.ini === "" });
    });
  });
  return r;
}

export type Movimento = { key: string; em: string; ini: string; tipo: "Mudança de lote" | "Troca de responsável"; mat: string; nome: string; lotes: string[]; pessoas: string[]; de: string; para: string; por: string; motivo: string };
export function movimentos(st: Estado): Movimento[] {
  const r: Movimento[] = [];
  const rot = (l: string) => (l ? `Lote ${l}` : "Sem lote");
  for (const x of st.colab)
    x.vinc?.forEach((v, i) => {
      if (i) r.push({ key: `${x.mat}|${i}`, em: v.em ?? "", ini: v.ini, tipo: "Mudança de lote", mat: x.mat, nome: x.nome, lotes: [x.vinc![i - 1]!.lote, v.lote], pessoas: [], de: rot(x.vinc![i - 1]!.lote), para: rot(v.lote), por: v.por ?? "", motivo: v.motivo ?? "" });
    });
  const campos = [["fiscal", "Orientador"], ["enc", "Encarregado"], ["coord", "Coordenador"]] as const;
  for (const L of st.lotes)
    L.resp?.forEach((q, i) => {
      const a = L.resp![i - 1];
      if (!a) return;
      const m = campos.filter(([k]) => a[k] !== q[k]);
      const lista = (y: Responsaveis) => m.map(([k, t]) => `${t}: ${y[k] ? nomeU(st, y[k]) : "—"}`).join("; ");
      r.push({ key: `${L.id}#${i}`, em: q.em ?? "", ini: q.ini, tipo: "Troca de responsável", mat: "", nome: "", lotes: [L.id], pessoas: m.flatMap(([k]) => [a[k], q[k]]).filter(Boolean), de: lista(a), para: lista(q), por: q.por ?? "", motivo: q.motivo ?? "" });
    });
  return r.sort((a, b) => b.em.localeCompare(a.em) || b.ini.localeCompare(a.ini));
}

/* ---------- direcionamento ao Coordenador (pessoas sem orientador e sem encarregado) ---------- */
export const loteDir = (coord: string) => `DIR-${coord}`;
export const direcionavel = (st: Estado, x: Colaborador) => {
  const L = lote(st, x.lote);
  return x.ativo && !x.desligado && (!L || !!L.dir || (!L.fiscal && !L.enc));
};
export function direcionar(c: Contexto, a: { mats: string[]; coord: string; data: string; motivo: string }): Feito {
  const novo = usuario(c.st, a.coord);
  if (!novo?.ativo || novo.perfil !== "SUPERVISOR") return { erro: "Escolha um usuário ativo com o perfil Coordenador." };
  if (!a.mats.length) return { erro: "Selecione ao menos um colaborador." };
  if (!dataValida(a.data) || a.data > c.hoje) return { erro: "A data de início vai até hoje." };
  const id = loteDir(a.coord);
  const pessoas = [...new Set(a.mats)].map((m) => colab(c.st, m));
  for (const [i, x] of pessoas.entries()) {
    if (!x) return { erro: `Matrícula ${a.mats[i]} não cadastrada.` };
    if (x.mat === a.coord) return { erro: "O Coordenador não pode ser direcionado a si mesmo." };
    if (!direcionavel(c.st, x)) return { erro: `${x.mat} ${x.nome}: só entra quem está ativo e sem orientador nem encarregado.` };
    const e = impedimentoLote(c.st, x, id, a.data, c.hoje);
    if (e) return { erro: `${x.mat} ${x.nome}: ${e}` };
  }
  if (!lote(c.st, id)) c.st.lotes.push({ id, nome: `Direcionados a ${novo.nome}`, fiscal: a.coord, enc: "", coord: a.coord, dir: true });
  for (const x of pessoas) mudarLote(c, x!, id, a.data, a.motivo);
  c.notificar([a.coord], `O RH direcionou ${pessoas.length} colaborador(es) a você a partir de ${fmtL(a.data)}: preencha a estatística em “Preencher”.`);
  return { msg: `${pessoas.length} colaborador(es) direcionado(s) a ${novo.nome}.` };
}
export function retirarDirecao(c: Contexto, mats: string[], motivo: string): Feito {
  const pessoas = [...new Set(mats)].map((m) => colab(c.st, m)).filter((x): x is Colaborador => !!x && !!lote(c.st, x.lote)?.dir);
  if (!pessoas.length) return { erro: "Selecione quem está direcionado a um Coordenador." };
  for (const x of pessoas) {
    const e = impedimentoLote(c.st, x, "", dataMudanca(c.st, x, "", c.hoje), c.hoje);
    if (e) return { erro: `${x.mat} ${x.nome}: ${e}` };
  }
  for (const x of pessoas) mudarLote(c, x, "", dataMudanca(c.st, x, "", c.hoje), motivo);
  return { msg: `${pessoas.length} colaborador(es) retirado(s) do direcionamento. Os lançamentos feitos foram mantidos.` };
}

/* ---------- matrículas de uma planilha ou lista colada ---------- */
export type LinhaMat = { ref: string; mat: string; nome: string };
/** Acha a coluna Matrícula (e Nome, se houver) nas 20 primeiras linhas; sem cabeçalho, usa a primeira coluna. */
export function lerMatriculas(texto: string): LinhaMat[] {
  const linhas = texto.split(/\r?\n/).map((l) => l.split(/[;\t]/).map((v) => v.trim()));
  const cab = linhas.slice(0, 20).findIndex((l) => l.some((v) => /^MAT(R|\b)/.test(normBusca(v))));
  const cm = cab < 0 ? 0 : linhas[cab]!.findIndex((v) => /^MAT(R|\b)/.test(normBusca(v)));
  const cn = cab < 0 ? -1 : linhas[cab]!.findIndex((v) => /^NOME/.test(normBusca(v)));
  return linhas.flatMap((l, i) => (i <= cab || !l.some(Boolean) ? [] : [{ ref: `Linha ${i + 1}`, mat: (l[cm] ?? "").replace(/\.0$/, ""), nome: cn < 0 ? "" : (l[cn] ?? "") }]));
}

/* ---------- exclusão definitiva ---------- */
export type LinhaExclusao = LinhaMat & { erro: string; sai: string; aviso: string };
/** Só sai quem não tem histórico de trabalho. Um erro bloqueia a exclusão inteira. */
export function analisarExclusao(st: Estado, itens: LinhaMat[]): LinhaExclusao[] {
  const lanc = new Map<string, number>();
  for (const e of Object.values(st.est)) for (const m of Object.keys(e.itens)) lanc.set(m, (lanc.get(m) ?? 0) + 1);
  const conta = (l: string[]) => l.reduce((m, k) => m.set(k, (m.get(k) ?? 0) + 1), new Map<string, number>());
  const acomp = conta(Object.keys(st.acomp).map((k) => k.split("|")[0]!));
  const cartoes = conta(Object.values(st.cartoes).map((k) => k.mat));
  const reemb = conta(st.reemb.map((r) => r.mat));
  const vistos = new Map<string, string>();
  return itens.map((i) => {
    const x = colab(st, i.mat);
    let erro = "";
    if (!/^\d{1,10}$/.test(i.mat)) erro = "Matrícula ausente ou inválida. Use somente números.";
    else if (vistos.has(i.mat)) erro = `Matrícula repetida (já está em ${vistos.get(i.mat)}).`;
    else if (!x) erro = "Matrícula não cadastrada.";
    else if (i.nome && normBusca(i.nome) !== normBusca(x.nome)) erro = `O nome não confere: no cadastro é ${x.nome}.`;
    else {
      const h = ([["dia(s) lançado(s)", lanc], ["acompanhamento(s)", acomp], ["reembolso(s)", reemb], ["cartão(ões) de ponto", cartoes]] as const).filter(([, m]) => m.has(i.mat)).map(([t, m]) => `${m.get(i.mat)} ${t}`);
      if (h.length) erro = `Tem histórico que não pode ser apagado: ${h.join(", ")}. Inative ou desligue em vez de excluir.`;
    }
    vistos.set(i.mat, vistos.get(i.mat) ?? i.ref);
    const n = (t: string, l: { mat: string }[]) => { const q = l.filter((y) => y.mat === i.mat).length; return q ? `${t}: ${q}` : ""; };
    const sai = x ? [x.lote && `lote ${x.lote}`, n("férias", st.ferias), n("atestados", st.atestados), n("afastamentos", st.afastamentos)].filter(Boolean).join(", ") : "";
    return { ...i, nome: x?.nome ?? i.nome, erro, sai, aviso: usuario(st, i.mat) ? "Também tem acesso ao sistema: o usuário não é excluído." : "" };
  });
}
export function excluirColaboradores(c: Contexto, mats: string[], motivo: string): Feito {
  if (!mats.length) return { erro: "Escolha ao menos um colaborador." };
  const linhas = analisarExclusao(c.st, mats.map((mat) => ({ ref: mat, mat, nome: "" })));
  const ruins = linhas.filter((l) => l.erro);
  if (ruins.length) return { erro: `Nada foi excluído. ${ruins.slice(0, 3).map((l) => `${l.mat}: ${l.erro}`).join(" ")}` };
  const fora = new Set(mats);
  for (const l of linhas) {
    const x = colab(c.st, l.mat)!;
    const antes = [x.cargo, l.sai, x.admissao && `admissão ${fmtL(x.admissao)}`, ...(x.vinc ?? []).slice(1).map((v) => `${v.lote || "sem lote"} desde ${fmtL(v.ini)}`)].filter(Boolean).join("; ");
    c.aud("Excluiu colaborador", `Colaborador ${l.mat} ${l.nome}`, antes, "excluído", motivo);
  }
  const fica = (y: { mat: string }) => !fora.has(y.mat);
  c.st.colab = c.st.colab.filter(fica);
  c.st.ferias = c.st.ferias.filter(fica);
  c.st.atestados = c.st.atestados.filter(fica);
  c.st.afastamentos = c.st.afastamentos.filter(fica);
  return { msg: `${linhas.length} colaborador(es) excluído(s).` };
}
