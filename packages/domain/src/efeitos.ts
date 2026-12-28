import type { Contexto } from "./acoes.ts";
import { addDias, fmt, fmtL } from "./datas.ts";
import { CODIGOS_RH, EDITAVEL, STATUS, codigoFixo, colab, diasParaSair, encarregadosDe, fiscaisDe, lote, loteEm, validarAfastamento } from "./regras.ts";
import type { Afastamento, Colaborador, Estatistica, StatusDia } from "./tipos.ts";

/** Muda a etapa do dia e registra no histórico e na auditoria. */
export function mudarStatus(c: Contexto, e: Estatistica, para: StatusDia, acao: string, extra: { motivo?: string; det?: string } = {}) {
  const de = e.status;
  e.status = para;
  e.hist.push({ em: c.agora, por: c.u.mat, acao, para, ...extra });
  c.aud(acao, `Estatística lote ${e.lote} de ${fmtL(e.data)}`, STATUS[de]!.t, STATUS[para]!.t, extra.motivo ?? "");
  // Um dia enviado pode liberar a saída de quem foi desligado; um dia devolvido ou reaberto traz a pessoa de volta.
  for (const x of c.st.colab) if (x.desligado && loteEm(x, e.data) === e.lote && e.data <= x.desligado) atualizarDesligado(c, x);
}

/** O desligado continua no lote enquanto faltar enviar algum dia até a data do desligamento. Devolve os dias que faltam. */
export function atualizarDesligado(c: Contexto, x: Colaborador) {
  const faltam = diasParaSair(c.st, x);
  const ativo = faltam.length > 0;
  if (x.ativo !== ativo) {
    x.ativo = ativo;
    c.aud(ativo ? "Desligado voltou ao lote (dia a reenviar)" : "Desligado saiu do lote", `Colaborador ${x.mat}`, ativo ? "inativo" : "ativo", ativo ? "ativo" : "inativo", `Desligamento em ${fmtL(x.desligado!)}`);
  }
  return faltam;
}

/** Registra o desligamento: fecha o preenchimento depois da data e tira do lote quando não faltar dia nenhum. */
export function desligar(c: Contexto, x: Colaborador, data: string) {
  x.desligado = data;
  for (const e of Object.values(c.st.est)) if (e.data > data && EDITAVEL.includes(e.status)) delete e.itens[x.mat];
  return atualizarDesligado(c, x);
}

/**
 * Leva a mudança de afastamento aos dias já lançados, entre `de` (inclusive) e `ate` (exclusive).
 * Dia já enviado ou finalizado volta ao orientador, com o motivo no histórico.
 */
function ajustarDias(c: Contexto, mat: string, de: string, ate: string | null, texto: string) {
  const x = colab(c.st, mat)!;
  const lotes = new Set<string>();
  let reabertos = 0;
  for (const e of Object.values(c.st.est)) {
    const cur = e.itens[mat];
    if (!cur?.c || (cur.c === "NA" && !EDITAVEL.includes(e.status)) || e.data < de || (ate && e.data >= ate)) continue;
    const fixo = codigoFixo(c.st, x, e.data, cur);
    if (fixo?.cod === "FE" || fixo?.cod === cur.c || (!fixo && !CODIGOS_RH.includes(cur.c))) continue;
    const antes = cur.c;
    if (fixo) e.itens[mat] = { c: fixo.cod };
    else delete e.itens[mat];
    if (EDITAVEL.includes(e.status)) continue;
    const motivo = `Atualização de afastamento: ${mat} ${x.nome}, ${texto} (${antes} → ${fixo ? fixo.cod : "informar a situação do dia"}).`;
    mudarStatus(c, e, e.status === "FINALIZADA" ? "REABERTA" : "DEVOLVIDA_FISCAL", "Reaberta por atualização de afastamento", { motivo });
    lotes.add(e.lote);
    reabertos++;
  }
  for (const id of lotes) {
    const L = lote(c.st, id);
    if (L) c.notificar([...fiscaisDe(c.st, L, c.hoje), ...encarregadosDe(c.st, L, c.hoje)], `Afastamento atualizado pelo RH: ${mat} ${x.nome}, ${texto}. Há dia(s) do Lote ${id} para conferir e reenviar.`);
  }
  return reabertos;
}

const sufixo = (n: number) => (n ? ` ${n} dia(s) já enviado(s) voltaram ao orientador.` : "");

export type NovoAfastamento = { mat: string; inicio: string; retorno?: string; cod?: string; situacao?: string };

export function criarAfastamento(c: Contexto, a: NovoAfastamento): { erro: string } | { msg: string } {
  const cod = a.cod || "AF";
  if (!CODIGOS_RH.includes(cod)) return { erro: "Escolha Afastado, Suspensão contratual ou Licença." };
  const e = validarAfastamento(c.st, c.hoje, a);
  if (e) return { erro: e };
  const novo: Afastamento = { id: c.id(), mat: a.mat, ini: a.inicio, retorno: a.retorno || null, situacao: (a.situacao ?? "").trim().slice(0, 120), cod: cod as Afastamento["cod"], por: c.u.mat, ativo: true };
  c.st.afastamentos.push(novo);
  const texto = `${cod} desde ${fmtL(a.inicio)}${a.retorno ? `, retorno em ${fmtL(a.retorno)}` : ""}`;
  c.aud("Cadastrou afastamento", `Colaborador ${a.mat}`, "", texto);
  return { msg: `Afastamento cadastrado.${sufixo(ajustarDias(c, a.mat, a.inicio, a.retorno || null, texto))}` };
}

export function registrarRetorno(c: Contexto, id: string, retorno: string): { erro: string } | { msg: string } {
  const f = c.st.afastamentos.find((x) => x.id === id && x.ativo);
  if (!f) return { erro: "Afastamento não encontrado." };
  const e = validarAfastamento(c.st, c.hoje, { mat: f.mat, inicio: f.ini, retorno, id, exigeRetorno: true });
  if (e) return { erro: e };
  const velho = f.retorno || null;
  if (velho === retorno) return { erro: "O retorno já está nesta data." };
  f.retorno = retorno;
  c.aud("Registrou retorno de afastamento", `Colaborador ${f.mat}`, velho ? fmtL(velho) : "em aberto", fmtL(retorno));
  const de = velho && velho < retorno ? velho : retorno;
  const ate = velho ? (velho > retorno ? velho : retorno) : null;
  return { msg: `Retorno registrado: último dia afastado em ${fmt(addDias(retorno, -1))}.${sufixo(ajustarDias(c, f.mat, de, ate, `retorno em ${fmtL(retorno)}`))}` };
}

export function cancelarAfastamento(c: Contexto, id: string, motivo: string): { erro: string } | { msg: string } {
  const f = c.st.afastamentos.find((x) => x.id === id && x.ativo);
  if (!f) return { erro: "Afastamento não encontrado." };
  f.ativo = false;
  c.aud("Cancelou afastamento", `Colaborador ${f.mat}`, `${f.cod ?? "AF"} desde ${fmtL(f.ini)}`, "cancelado", motivo);
  return { msg: `Afastamento cancelado.${sufixo(ajustarDias(c, f.mat, f.ini, f.retorno || null, "afastamento cancelado"))}` };
}
