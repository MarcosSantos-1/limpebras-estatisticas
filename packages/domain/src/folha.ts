import { addDias, diaSemana, diasEntre, difDias, fmtL } from "./datas.ts";
import { ehFalta, est, feriado, loteEm, noQuadro } from "./regras.ts";
import type { Colaborador, Estado } from "./tipos.ts";

/* ---------- contrato de experiência ---------- */
export const MARCOS = [45, 90] as const;
export const ANTECEDENCIA_EXP = 7;
export type Vencimento = { c: Colaborador; dia: number; data: string; faltam: number };
/** O dia da admissão é o 1º dia. Só informa: não prorroga, não efetiva e não desliga. */
export function vencimentos(st: Estado, hoje: string, prazo: number, lotes?: Set<string>): Vencimento[] {
  const fim = addDias(hoje, prazo);
  return st.colab
    .filter((c) => c.ativo && !c.desligado && c.admissao && (!lotes || lotes.has(c.lote)))
    .flatMap((c) => MARCOS.map((dia) => ({ c, dia, data: addDias(c.admissao!, dia - 1) })))
    .filter((v) => v.data >= hoje && v.data <= fim)
    .map((v) => ({ ...v, faltam: difDias(hoje, v.data) }))
    .sort((a, b) => a.data.localeCompare(b.data) || a.dia - b.dia || Number(a.c.mat) - Number(b.c.mat));
}
/** Avisos do dia ao RH, sem nomes: um por data e marco. */
export function avisosExperiencia(st: Estado, hoje: string) {
  const grupos = new Map<string, number>();
  for (const v of vencimentos(st, hoje, ANTECEDENCIA_EXP)) grupos.set(`${v.data}|${v.dia}`, (grupos.get(`${v.data}|${v.dia}`) ?? 0) + 1);
  return [...grupos].map(([k, n]) => {
    const [data, dia] = k.split("|") as [string, string];
    return { key: `EXP|${k}`, txt: `${n} colaborador${n > 1 ? "es completam" : " completa"} ${dia} dias de contrato em ${fmtL(data)}. ${dia === "90" ? "É o limite legal do contrato de experiência." : "Confira se o contrato será prorrogado."}` };
  });
}

export const noPeriodo = (st: Estado, campo: "admissao" | "desligado", ini: string, fim: string) => st.colab.filter((c) => c[campo] && c[campo]! >= ini && c[campo]! <= fim);

/* ---------- FOPAG ---------- */
export const COLUNAS_FOPAG = [
  ["FI", "Faltas injustificadas"], ["dsr", "Semanas com falta injustificada (conferir DSR)"], ["FJ", "Faltas justificadas (conferir abono)"], ["SU", "Suspensão disciplinar"],
  ["SC", "Suspensão contratual"], ["LT", "Atrasos"], ["AT", "Atestado"], ["AF", "Afastado"], ["LIC", "Licença"], ["FE", "Férias"], ["OU", "Outros"], ["feriado", "Feriados trabalhados"],
  ["feriado12", "Feriados trabalhados em 12x36"], ["presenca", "Presenças"], ["FO", "Folgas"], ["sem", "Dias sem lançamento"], ["aberto", "Dias não finalizados pelo RH"],
] as const;
export const EVENTOS_FOPAG = ["FI", "FJ", "SU", "SC", "LT", "AT", "LIC", "OU", "feriado", "feriado12"];
export const NOTAS_FOPAG = [
  "Este relatório conta os lançamentos da estatística. Não calcula valores nem decide descontos: o cálculo é feito na folha.",
  "Semanas com falta injustificada: semanas de segunda a domingo com pelo menos uma FI. Semana que já teve FI antes do início do período não é contada de novo.",
  "Faltas justificadas (FJ): o sistema não sabe se o dia é abonado. Confira a justificativa no detalhe.",
  "Feriados trabalhados: presença, atraso ou exame em dia da tabela de feriados. Confira se houve folga compensatória. No 12x36 ficam em coluna separada.",
  "Dias não finalizados pelo RH já entram nos totais, mas ainda podem mudar. O ideal é emitir depois de finalizar o período.",
  "O lote é o último no período. O detalhe mostra o lote de cada dia.",
  "Sem lote: pessoa ativa sem lote no período. A estatística dela não é lançada; confira por fora.",
  "Atestado (AT) é o lançamento da estatística, ainda sujeito à validação do RH.",
];
const PRESENCA = ["P", "LT", "EP"];
const DETALHE = ["FI", "F", "FJ", "SU", "SC", "LT", "AT", "LIC", "OU"];
export type LinhaFopag = { mat: string; nome: string; cargo: string; lote: string; admissao: string; situacao: string; escala: string; n: Record<string, number> };
export type DetalheFopag = { mat: string; nome: string; lote: string; data: string; cod: string; desc: string; hora: string; just: string; obs: string; fin: boolean };
export type Fopag = { linhas: LinhaFopag[]; detalhe: DetalheFopag[]; avisos: string[] };

export const erroPeriodo = (ini: string, fim: string) => (!ini || !fim ? "Preencha as duas datas." : fim < ini ? "A data final é anterior à inicial." : difDias(ini, fim) >= 366 ? "O período pode ter no máximo 366 dias." : "");
/** Totais por matrícula. Só conta o que foi lançado: não calcula valores nem altera nada. */
export function fopag(st: Estado, ini: string, fim: string, hoje: string, filtroLote = ""): Fopag {
  const segunda = (d: string) => addDias(d, -((diaSemana(d) + 6) % 7));
  const desde = segunda(ini);
  const regs = new Map<string, Map<string, { lote: string; c: string; h?: string; j?: string; fin: boolean }>>();
  for (const e of Object.values(st.est))
    if (e.data >= desde && e.data <= fim)
      for (const [m, i] of Object.entries(e.itens))
        if (i.c) {
          if (!regs.has(m)) regs.set(m, new Map());
          regs.get(m)!.set(e.data, { lote: e.lote, c: ehFalta(i.c) ? "FI" : i.c, h: i.h, j: i.j, fin: e.status === "FINALIZADA" });
        }
  const nomes = new Map(st.codigos.map((k) => [k.cod, k.nome]));
  const dias = diasEntre(ini, fim);
  const linhas: LinhaFopag[] = [];
  const detalhe: DetalheFopag[] = [];
  const abertos = new Set<string>();
  for (const c of [...st.colab].sort((a, b) => Number(a.mat) - Number(b.mat))) {
    const meus = regs.get(c.mat);
    const noDia = dias.filter((d) => noQuadro(c, d));
    if (!noDia.length && !dias.some((d) => meus?.has(d))) continue;
    const ult = noDia.at(-1) ?? [...(meus?.keys() ?? [])].sort().at(-1)!;
    const l = loteEm(c, ult) || meus?.get(ult)?.lote || "";
    if (filtroLote && l !== filtroLote) continue;
    const n: Record<string, number> = {};
    const mais = (k: string) => (n[k] = (n[k] ?? 0) + 1);
    const semanas = new Set<string>();
    const doze = /12\s*X\s*36/i.test(c.escala ?? "");
    for (const [d, r] of [...(meus ?? [])].sort(([a], [b]) => a.localeCompare(b))) {
      if (r.c === "FI" && !semanas.has(segunda(d))) {
        semanas.add(segunda(d));
        if (d >= ini) mais("dsr");
      }
      if (d < ini) continue;
      if (!r.fin) {
        mais("aberto");
        abertos.add(`${r.lote}|${d}`);
      }
      mais(r.c);
      const f = PRESENCA.includes(r.c) ? feriado(st, d) : undefined;
      if (PRESENCA.includes(r.c)) mais("presenca");
      if (f) mais(doze ? "feriado12" : "feriado");
      if (DETALHE.includes(r.c) || f)
        detalhe.push({ mat: c.mat, nome: c.nome, lote: r.lote, data: d, cod: r.c, desc: nomes.get(r.c) ?? r.c, hora: r.h ?? "", just: r.j ?? "", obs: f ? `Feriado: ${f.nome}${doze ? " (escala 12x36)" : ""}` : "", fin: r.fin });
    }
    for (const d of noDia) {
      if (d > hoje || meus?.has(d)) continue;
      const ld = loteEm(c, d);
      if (!ld) continue;
      mais("sem");
      if (est(st, ld, d)?.status !== "FINALIZADA") abertos.add(`${ld}|${d}`);
    }
    linhas.push({ mat: c.mat, nome: c.nome, cargo: c.cargo ?? "", lote: l, admissao: c.admissao ?? "", situacao: c.desligado ? `Desligado em ${fmtL(c.desligado)}` : c.situacao || (c.ativo ? "Ativo" : "Inativo"), escala: c.escala ?? "", n });
  }
  const avisos: string[] = [];
  if (fim >= hoje) avisos.push(`Período em andamento: termina em ${fmtL(fim)}.`);
  if (abertos.size) avisos.push(`${abertos.size} dia(s) de lote ainda não finalizado(s) pelo RH: os totais podem mudar.`);
  const fora = linhas.filter((x) => !x.lote).length;
  if (fora) avisos.push(`${fora} pessoa(s) sem lote no período: não têm lançamento a contar.`);
  return { linhas, detalhe, avisos };
}
