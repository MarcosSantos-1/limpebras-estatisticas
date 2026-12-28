import type { Contexto } from "./acoes.ts";
import { addDias, diaSemana, fmtL } from "./datas.ts";
import { colab, feriado, loteEm } from "./regras.ts";
import type { Cartao, Estado, SituacaoCartao, Usuario } from "./tipos.ts";
import { lerMatriculas } from "./vinculos.ts";

/** Cartão de ponto manual: competência é o mês calendário (AAAA-MM). */
export const compCartaoValida = (c: string) => /^20\d{2}-(0[1-9]|1[0-2])$/.test(c);
export const periodoCartao = (comp: string) => {
  const [a, m] = comp.split("-").map(Number) as [number, number];
  const prox = new Date(Date.UTC(a, m, 1)).toISOString().slice(0, 10);
  return { ini: `${comp}-01`, fim: addDias(prox, -1), prox };
};
export const rotCartao = (comp: string) => comp.split("-").reverse().join("/");
/** Do mês atual para trás. */
export function compsCartao(hoje: string, n = 6) {
  const [a, m] = hoje.split("-").map(Number) as [number, number];
  return Array.from({ length: n }, (_, i) => new Date(Date.UTC(a, m - 1 - i, 1)).toISOString().slice(0, 7));
}
/** Primeiro dia útil do mês seguinte. */
export function prazoCartao(st: Estado, comp: string) {
  let d = periodoCartao(comp).prox;
  while ([0, 6].includes(diaSemana(d)) || feriado(st, d)) d = addDias(d, 1);
  return d;
}
export const ROT_CARTAO: Record<SituacaoCartao | "ATRASO", { t: string; c: "neutro" | "info" | "alerta" | "ok" | "bad" }> = {
  PENDENTE: { t: "Pendente de entrega", c: "neutro" },
  ATRASO: { t: "Em atraso", c: "bad" },
  ENTREGUE: { t: "Entregue", c: "ok" },
  REFAZER: { t: "Refazer cartão de ponto", c: "alerta" },
  ASSINATURA: { t: "Aguardando assinatura", c: "alerta" },
  REGULARIZADO: { t: "Regularizado", c: "ok" },
};
/** "Em atraso" não é gravado: aparece sozinho a partir do dia 5 do mês seguinte. */
export const sitCartao = (k: Cartao, hoje: string) => (k.sit === "PENDENTE" && hoje >= addDias(periodoCartao(k.comp).prox, 4) ? "ATRASO" : k.sit);
export const MOTIVOS_CARTAO = ["Documento com rasuras", "Informações incompletas", "Marcações incorretas", "Dados do colaborador incorretos", "Documento ilegível", "Outro motivo"];
export const FALTA_ASSINAR = ["Assinatura do colaborador", "Assinatura do Orientador", "Ambas as assinaturas"];

export function resumoCartoes(l: Cartao[], hoje: string) {
  const n = { total: l.length, PENDENTE: 0, ATRASO: 0, ENTREGUE: 0, REFAZER: 0, ASSINATURA: 0, REGULARIZADO: 0 };
  for (const k of l) n[sitCartao(k, hoje)]++;
  return { ...n, pct: n.total ? Math.round(((n.ENTREGUE + n.REGULARIZADO) * 1000) / n.total) / 10 : 0 };
}
export const cartoesDe = (st: Estado, comp: string) => Object.values(st.cartoes).filter((k) => k.comp === comp && !k.fora);

export type ModoCartao = "RELACAO" | "ENTREGAS";
export type LinhaCartao = { ref: string; mat: string; nome: string; acao: string; erro: string; aviso: string };
export function analisarCartoes(st: Estado, modo: ModoCartao, comp: string, texto: string) {
  const vistos = new Map<string, string>();
  const linhas: LinhaCartao[] = lerMatriculas(texto).map(({ ref, mat }) => {
    const x = colab(st, mat);
    const k = st.cartoes[`${comp}|${mat}`];
    let erro = "";
    let aviso = "";
    let acao = "";
    if (!/^\d{1,10}$/.test(mat)) erro = "Matrícula inválida.";
    else if (vistos.has(mat)) erro = `Repetida na planilha (${vistos.get(mat)}).`;
    else if (!x) erro = "Matrícula não cadastrada.";
    else if (modo === "RELACAO") {
      acao = !k ? "Incluir" : k.fora ? "Reincluir" : "Conferir dados";
      if (!x.ativo) aviso = "Cadastro inativo.";
    } else if (!k || k.fora) erro = `Não está na relação de ${rotCartao(comp)}.`;
    else if (k.sit === "PENDENTE") acao = "Confirmar entrega";
    else {
      acao = "Sem mudança";
      aviso = k.sit === "ENTREGUE" || k.sit === "REGULARIZADO" ? "Entrega já confirmada." : "Regularização em aberto: a planilha não altera.";
    }
    vistos.set(mat, vistos.get(mat) ?? ref);
    return { ref, mat, nome: x?.nome ?? "", acao, erro, aviso };
  });
  const ausentes = modo === "RELACAO" ? cartoesDe(st, comp).filter((k) => !vistos.has(k.mat)) : [];
  return { linhas, erros: linhas.filter((l) => l.erro).length, ausentes };
}

type Resp = { erro: string } | { msg: string };
const evento = (c: Contexto, k: Cartao, acao: string, motivo = "") => void k.hist.push({ em: c.agora, por: c.u.mat, acao, para: k.sit, ...(motivo ? { motivo } : {}) });
const podeRH = (u: Usuario) => u.perfil === "RH";

function incluir(c: Contexto, comp: string, mat: string, origem: string) {
  const x = colab(c.st, mat)!;
  const id = `${comp}|${mat}`;
  const dados = { nome: x.nome, cargo: x.cargo ?? "", escala: x.escala ?? "", lote: loteEm(x, periodoCartao(comp).fim) };
  const k = c.st.cartoes[id];
  if (!k) {
    const novo: Cartao = { id, comp, mat, ...dados, sit: "PENDENTE", hist: [] };
    c.st.cartoes[id] = novo;
    evento(c, novo, `Incluído na relação do mês (${origem})`);
    return;
  }
  const mudou = (Object.keys(dados) as (keyof typeof dados)[]).some((p) => k[p] !== dados[p]);
  Object.assign(k, dados);
  if (k.fora) {
    delete k.fora;
    evento(c, k, `Reincluído na relação do mês (${origem})`);
  } else if (mudou) evento(c, k, `Dados cadastrais atualizados (${origem})`);
}
function retirar(c: Contexto, k: Cartao, motivo: string) {
  k.fora = true;
  evento(c, k, "Retirado da relação do mês", motivo);
}

export function importarCartoes(c: Contexto, a: { modo: ModoCartao; comp: string; texto: string; retirar?: boolean }): Resp {
  if (!podeRH(c.u)) return { erro: "Somente o RH registra cartões de ponto." };
  if (!compCartaoValida(a.comp) || !compsCartao(c.hoje).includes(a.comp)) return { erro: "Escolha uma competência da lista." };
  const p = analisarCartoes(c.st, a.modo, a.comp, a.texto);
  if (!p.linhas.length) return { erro: "Nenhuma matrícula encontrada." };
  if (p.erros) return { erro: "A planilha tem erros. Nada foi gravado." };
  const muda = p.linhas.filter((l) => l.acao !== "Sem mudança");
  if (a.modo === "RELACAO") for (const l of muda) incluir(c, a.comp, l.mat, "planilha");
  else
    for (const l of muda) {
      const k = c.st.cartoes[`${a.comp}|${l.mat}`]!;
      k.sit = "ENTREGUE";
      k.entregue = { em: c.agora, por: c.u.mat, origem: "PLANILHA" };
      evento(c, k, "Entrega confirmada pelo RH (planilha)");
    }
  const saem = a.modo === "RELACAO" && a.retirar ? p.ausentes.filter((k) => k.sit === "PENDENTE") : [];
  for (const k of saem) retirar(c, k, "Não está na nova planilha");
  c.aud(a.modo === "RELACAO" ? "Cartão de ponto: importou a relação do mês" : "Cartão de ponto: importou entregas", `Competência ${rotCartao(a.comp)}`, "", `${muda.length} matrícula(s)${saem.length ? `; ${saem.length} retirada(s)` : ""}`);
  return { msg: a.modo === "RELACAO" ? `Relação gravada: ${muda.length} colaborador(es)${saem.length ? `, ${saem.length} retirado(s)` : ""}.` : `${muda.length} entrega(s) confirmada(s).` };
}
export function incluirCartao(c: Contexto, comp: string, mat: string): Resp {
  if (!podeRH(c.u)) return { erro: "Somente o RH registra cartões de ponto." };
  if (!compsCartao(c.hoje).includes(comp)) return { erro: "Escolha uma competência da lista." };
  if (!colab(c.st, mat)) return { erro: "Escolha o colaborador." };
  const k = c.st.cartoes[`${comp}|${mat}`];
  if (k && !k.fora) return { erro: "Já está na relação do mês." };
  incluir(c, comp, mat, "manual");
  c.aud("Cartão de ponto: incluiu na relação", `Colaborador ${mat}`, "", rotCartao(comp));
  return { msg: "Incluído na relação do mês." };
}
export type OpCartao = "ENTREGAR" | "REFAZER" | "ASSINATURA" | "REGULARIZAR" | "RETIRAR";
export function registrarCartao(c: Contexto, a: { id: string; op: OpCartao; motivo?: string; detalhe?: string }): Resp {
  if (!podeRH(c.u)) return { erro: "Somente o RH registra cartões de ponto." };
  const k = c.st.cartoes[a.id];
  if (!k || k.fora) return { erro: "Cartão não encontrado na relação do mês." };
  const aberto = k.sit === "REFAZER" || k.sit === "ASSINATURA";
  const detalhe = (a.detalhe ?? "").trim().slice(0, 300);
  let acao = "";
  let motivo = "";
  switch (a.op) {
    case "ENTREGAR":
      if (k.sit !== "PENDENTE") return { erro: "A entrega já foi confirmada." };
      k.sit = "ENTREGUE";
      k.entregue = { em: c.agora, por: c.u.mat, origem: "MANUAL" };
      acao = "Entrega confirmada pelo RH";
      break;
    case "REFAZER":
      if (!k.entregue) return { erro: "Confirme a entrega antes de pedir correção." };
      if (!MOTIVOS_CARTAO.includes(a.motivo ?? "")) return { erro: "Escolha o motivo." };
      if (a.motivo === "Outro motivo" && !detalhe) return { erro: "Descreva o motivo." };
      k.sit = "REFAZER";
      motivo = [a.motivo, detalhe].filter(Boolean).join(": ");
      acao = "Devolvido para refazer";
      break;
    case "ASSINATURA":
      if (!k.entregue) return { erro: "Confirme a entrega antes de pedir assinatura." };
      if (!FALTA_ASSINAR.includes(a.motivo ?? "")) return { erro: "Escolha a assinatura que falta." };
      k.sit = "ASSINATURA";
      motivo = a.motivo!;
      acao = "Coleta de assinatura solicitada";
      break;
    case "REGULARIZAR":
      if (!aberto) return { erro: "Não há regularização em aberto." };
      k.sit = "REGULARIZADO";
      acao = "Regularização confirmada pelo RH";
      break;
    case "RETIRAR":
      if (k.sit !== "PENDENTE") return { erro: "Só um cartão pendente pode ser retirado da relação." };
      if (!detalhe) return { erro: "Escreva o motivo." };
      retirar(c, k, detalhe);
      c.aud("Cartão de ponto: retirou da relação", `Colaborador ${k.mat}`, rotCartao(k.comp), "", detalhe);
      return { msg: "Retirado da relação do mês." };
    default:
      return { erro: "Ação inválida." };
  }
  if (motivo) k.pend = motivo;
  else delete k.pend;
  evento(c, k, acao, motivo);
  c.aud(`Cartão de ponto: ${acao}`, `Colaborador ${k.mat} · ${rotCartao(k.comp)}`, "", ROT_CARTAO[k.sit].t, motivo);
  return { msg: `${acao}.` };
}
export const textoPrazo = (st: Estado, comp: string) => `Período ${fmtL(periodoCartao(comp).ini)} a ${fmtL(periodoCartao(comp).fim)}. Entrega até ${fmtL(prazoCartao(st, comp))}.`;
