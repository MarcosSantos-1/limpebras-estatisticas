import { fmt, fmtL } from "./datas.ts";
import { atualizarDesligado, cancelarAfastamento, criarAfastamento, desligar, mudarStatus, registrarRetorno, type NovoAfastamento } from "./efeitos.ts";
import { comApagar, comCod, comLembrar, comLer, comValidarEnvio, type EnvioComunicado } from "./comunicados.ts";
import { IMPORTADORES, analisarPlanilha, validarRelatorio, type Relatorio, type TipoImport } from "./importacao.ts";
import {
  TEXTO_CONSEC_RH, TXT_FJ, alertasDia, aplicarAusenciasCadastradas, atestadoDe, EDITAVEL, bloqueioEnvio, casosConsecutivos, chaveDia, codigo, codigoFixo, colab, colabsDia,
  coordResp, dataValida, encarregadosDe, est, feriado, feriasDe, fiscaisDe, lancavel, limparIndice, lote, lotesCoordResp, lotesEnc, nomeU, podeEncDecidir, podeFiscalEditar, problemas, rhs, usuario,
} from "./regras.ts";
import { importarCartoes, incluirCartao, registrarCartao, type ModoCartao, type OpCartao } from "./cartao.ts";
import { direcionar, efetivarLotes, excluirColaboradores, impedimentoData, impedimentoLote, mudarLote, retirarDirecao, trocarResponsaveis } from "./vinculos.ts";
import type { Anexo, Estado, Feriado, Estatistica, Itens, Reembolso, StatusReemb, Usuario } from "./tipos.ts";

export type Acao =
  | { tipo: "estatistica.salvar"; lote: string; data: string; itens: Itens }
  | { tipo: "estatistica.massa"; lote: string; data: string; cod: string }
  | { tipo: "estatistica.enviar"; lote: string; data: string; itens: Itens }
  | { tipo: "estatistica.aprovar"; keys: string[] }
  | { tipo: "estatistica.devolver"; key: string; motivo: string; destino?: "FISCAL" | "ENCARREGADO" }
  | { tipo: "estatistica.finalizar"; keys: string[] }
  | { tipo: "estatistica.reabrir"; key: string; motivo: string }
  | { tipo: "reemb.criar"; mat: string; data: string; motivo: string }
  | { tipo: "reemb.aprovar"; id: string }
  | { tipo: "reemb.devolver"; id: string; motivo: string }
  | { tipo: "reemb.corrigir"; id: string; data: string; motivo: string }
  | { tipo: "reemb.valor"; id: string; valor: string }
  | { tipo: "reemb.finalizar"; id: string; resultado?: string }
  | { tipo: "reemb.observar"; id: string; texto: string }
  | { tipo: "reemb.reabrir"; id: string; motivo: string }
  | { tipo: "comunicado.apagar"; id: string }
  | { tipo: "acomp.contato"; key: string; meio: string; conseguiu: string; motivo: string }
  | { tipo: "acomp.finalizar"; key: string; encerramento: string; motivo: string }
  | { tipo: "notif.ler"; id?: string }
  | { tipo: "colab.editar"; mat: string; cargo: string; lote: string; ativo: boolean; motivo: string; admissao?: string; /** Vazio desfaz o desligamento; ausente não mexe. */ desligado?: string; /** A partir de quando vale o novo lote (vazio = hoje). */ inicioLote?: string }
  | ({ tipo: "afast.criar" } & NovoAfastamento)
  | { tipo: "afast.retorno"; id: string; retorno: string }
  | { tipo: "afast.cancelar"; id: string; motivo: string }
  | { tipo: "lote.responsaveis"; id: string; fiscal: string; enc: string; motivo: string; inicio?: string }
  | { tipo: "colab.direcionar"; mats: string[]; coord: string; inicio: string; motivo: string }
  | { tipo: "colab.retirar"; mats: string[]; motivo: string }
  | { tipo: "colab.excluir"; mats: string[]; motivo: string }
  | { tipo: "cartao.importar"; modo: ModoCartao; comp: string; texto: string; retirar?: boolean }
  | { tipo: "cartao.incluir"; comp: string; mat: string }
  | { tipo: "cartao.registrar"; id: string; op: OpCartao; motivo?: string; detalhe?: string }
  | { tipo: "lote.coord"; ids: string[]; coord: string; motivo: string }
  | { tipo: "ferias.criar"; mat: string; ini: string; fim: string }
  | { tipo: "ferias.cancelar"; id: string; motivo: string }
  | { tipo: "feriado.criar"; data: string; nome: string; abr: string }
  | { tipo: "feriado.remover"; data: string; motivo: string }
  | { tipo: "feriado.importar"; itens: Feriado[]; origem?: string }
  | { tipo: "sub.criar"; titular: string; subst: string; ini: string; fim: string; motivo: string }
  | { tipo: "sub.encerrar"; id: string; motivo: string }
  | { tipo: "codigo.flag"; cod: string; campo: "motivo" | "horario" | "ativo"; valor: boolean }
  | { tipo: "config.alterar"; devolucaoRH?: "FISCAL" | "ENCARREGADO"; etapaEspecial?: boolean }
  | { tipo: "importar.planilha"; planilha: TipoImport; texto: string }
  | { tipo: "importar.relatorio"; relatorio: Relatorio }
  | { tipo: "comunicado.enviar"; envio: EnvioComunicado; anexos: Anexo[] }
  | { tipo: "comunicado.ler"; id: string }
  | { tipo: "comunicado.lembrar"; id: string }
  | { tipo: "auditar"; acao: string; ent: string; depois?: string };

/** Ações de campo que podem ser feitas sem sinal e enviadas depois. */
export const ACOES_OFFLINE: Acao["tipo"][] = ["estatistica.salvar", "estatistica.massa", "estatistica.enviar", "estatistica.aprovar", "estatistica.devolver"];

export type Ambiente = { hoje: string; agora: string; id: () => string };
export type Resultado = { erro: string; msg?: undefined } | { erro?: undefined; msg: string; novosUsuarios?: string[] };

export type Contexto = Ambiente & {
  st: Estado;
  u: Usuario;
  aud: (acao: string, ent: string, antes?: string, depois?: string, just?: string) => void;
  notificar: (para: (string | null | undefined)[], txt: string, key?: string) => void;
};

export function contexto(st: Estado, u: Usuario, amb: Ambiente): Contexto {
  return {
    ...amb,
    st,
    u,
    aud: (acao, ent, antes = "", depois = "", just = "") => void st.audit.push({ id: amb.id(), em: amb.agora, por: u.mat, acao, ent, antes, depois, just }),
    notificar: (para, txt, key) => {
      for (const m of new Set(para.filter((v): v is string => !!v))) st.notif.push({ id: amb.id(), para: m, em: amb.agora, txt, key: key ?? null, lida: false });
    },
  };
}

const erro = (e: string): Resultado => ({ erro: e });
const ok = (msg: string): Resultado => ({ msg });
/** Textos obrigatórios não têm mínimo de caracteres: só não podem ficar em branco. */
const vazio = (s?: string) => !(s ?? "").trim();
const SEM_PERMISSAO = "Seu perfil não pode fazer isto.";
const SEM_MOTIVO = "Escreva o motivo.";
const DIA_FECHADO = "Este dia não pode mais ser alterado (já enviado, finalizado, futuro ou fora do seu lote).";

const garantirEst = (st: Estado, l: string, d: string): Estatistica => (st.est[chaveDia(l, d)] ??= { lote: l, data: d, status: "RASCUNHO", itens: {}, hist: [], salvo: null });

/** Na 3ª falta seguida avisa o RH e o encarregado, uma única vez por sequência. */
function verificarAvisos(c: Contexto, loteId: string, d: string) {
  const L = lote(c.st, loteId);
  if (!L || !est(c.st, loteId, d)) return;
  limparIndice(c.st);
  for (const a of alertasDia(c.st, loteId, d)) {
    if (a.tipo !== "CONSEC") continue;
    const k = `${a.mat}|${d}`;
    if (c.st.avisados[k]) continue;
    c.st.avisados[k] = true;
    const datas = a.datas!.map(fmt).join(", ");
    c.notificar(rhs(c.st), `${TEXTO_CONSEC_RH[0]}: ${a.mat} ${a.nome} (${datas}). Abra “Acompanhamentos”.`);
    c.notificar(encarregadosDe(c.st, L, c.hoje), `Alerta — Ausências consecutivas: ${a.mat} ${a.nome} (Lote ${L.id}, faltas em ${datas}).`, chaveDia(L.id, d));
    c.aud("Alerta de faltas consecutivas", `Colaborador ${a.mat}`, "", a.datas!.map(fmtL).join(", "), "Aberto acompanhamento do RH");
  }
}

/** Grava os lançamentos recebidos, respeitando as situações do cadastro do RH, as opções ativas e quem está no quadro no dia. */
function gravarItens(c: Contexto, e: Estatistica, novos: Itens) {
  for (const col of colabsDia(c.st, e.lote, e.data)) {
    const novo = novos[col.mat];
    if (!novo) continue;
    const antigo = e.itens[col.mat];
    const f = feriasDe(c.st, col.mat, e.data);
    if (f) {
      if (novo.c && novo.c !== "FE") c.aud("Tentativa de lançamento em férias (bloqueada)", `Colaborador ${col.mat} em ${fmtL(e.data)}`, "FE", `tentou ${novo.c}`, `Férias de ${fmtL(f.ini)} a ${fmtL(f.fim)}`);
      continue;
    }
    if (codigoFixo(c.st, col, e.data, antigo)) continue;
    if (!novo.c) {
      delete e.itens[col.mat];
      continue;
    }
    const cd = codigo(c.st, novo.c);
    if (!cd || !lancavel(cd)) continue;
    const h = cd.horario && /^\d{2}:\d{2}$/.test(novo.h ?? "") ? novo.h : "";
    const j = (novo.j ?? "").slice(0, 255);
    const igual = antigo && antigo.c === novo.c && (antigo.h ?? "") === h && (antigo.j ?? "") === j;
    if (!igual) e.itens[col.mat] = { c: novo.c, h, j };
  }
  aplicarAusenciasCadastradas(c.st, e.lote, e.data, e.itens);
  e.salvo = c.agora;
}

function editavel(c: Contexto, loteId: string, data: string) {
  const L = lote(c.st, loteId);
  return L && podeFiscalEditar(c.st, c.u, L, data, c.hoje) ? L : null;
}

function salvarDia(c: Contexto, a: { lote: string; data: string; itens: Itens }): Resultado {
  if (!editavel(c, a.lote, a.data)) return erro(DIA_FECHADO);
  const e = garantirEst(c.st, a.lote, a.data);
  gravarItens(c, e, a.itens);
  if (!e.hist.some((h) => h.acao === "Salvou rascunho" && h.por === c.u.mat && h.em.slice(0, 10) === c.hoje)) {
    e.hist.push({ em: c.agora, por: c.u.mat, acao: "Salvou rascunho" });
    c.aud("Salvou rascunho", `Lote ${a.lote} em ${fmtL(a.data)}`);
  }
  verificarAvisos(c, a.lote, a.data);
  return ok("Rascunho salvo.");
}

function massa(c: Contexto, a: { lote: string; data: string; cod: string }): Resultado {
  const L = editavel(c, a.lote, a.data);
  if (!L) return erro(DIA_FECHADO);
  const cd = codigo(c.st, a.cod);
  if (!cd || !lancavel(cd)) return erro("Situação indisponível.");
  const cols = colabsDia(c.st, L.id, a.data);
  const e = garantirEst(c.st, L.id, a.data);
  const alvo = cols.filter((x) => !codigoFixo(c.st, x, a.data, e.itens[x.mat]) && !atestadoDe(c.st, x.mat, a.data));
  const ign = cols.length - alvo.length;
  for (const x of alvo) e.itens[x.mat] = { c: a.cod };
  aplicarAusenciasCadastradas(c.st, L.id, a.data, e.itens);
  e.salvo = c.agora;
  const extra = ign ? `; ${ign} ignorado(s) por férias, afastamento ou atestado` : "";
  e.hist.push({ em: c.agora, por: c.u.mat, acao: "Aplicação em massa", det: `${a.cod} · ${cd.nome} aplicado a ${alvo.length} colaborador(es)${extra}` });
  c.aud("Aplicação em massa", `Lote ${L.id} em ${fmtL(a.data)}`, "", `${a.cod} para ${alvo.length} colaboradores${extra}`);
  verificarAvisos(c, L.id, a.data);
  return ok(`${cd.nome} aplicado a ${alvo.length} colaboradores. ${a.cod === "FJ" ? TXT_FJ : "Revise as exceções."}`);
}

function enviar(c: Contexto, a: { lote: string; data: string; itens: Itens }): Resultado {
  const L = editavel(c, a.lote, a.data);
  if (!L) return erro(DIA_FECHADO);
  const e = garantirEst(c.st, L.id, a.data);
  gravarItens(c, e, a.itens);
  const pend = Object.keys(problemas(c.st, L, a.data, e.itens)).length;
  if (pend) return erro(`Faltam ${pend} item(ns) antes de enviar.`);
  const bloqueio = bloqueioEnvio(c.st, L);
  if (bloqueio) return erro(bloqueio);
  e.enviadoPor = c.u.mat;
  e.aprovEnc = null;
  const key = chaveDia(L.id, a.data);
  // Quem preenche já é o encarregado (ou o Coordenador responsável) do lote: não há outra pessoa para aprovar, então vai direto ao RH.
  const proprio = encarregadosDe(c.st, L, c.hoje).includes(c.u.mat);
  if (proprio) {
    e.aprovEnc = c.u.mat;
    mudarStatus(c, e, "AGUARDANDO_RH", "Enviou ao RH (quem preencheu é o próprio encarregado do lote)");
    c.notificar(rhs(c.st), `${c.u.nome} enviou o Lote ${L.id} de ${fmt(a.data)} (preenchido pelo próprio encarregado). Aguardando conferência final do RH.`, key);
  } else {
    mudarStatus(c, e, "ENVIADA", L.enc ? "Enviou ao encarregado" : "Enviou ao Coordenador responsável (lote sem encarregado)");
    c.notificar(encarregadosDe(c.st, L, c.hoje), `${c.u.nome} enviou a estatística do Lote ${L.id} de ${fmt(a.data)} para sua aprovação.`, key);
  }
  const outros = Object.values(e.itens).filter((i) => i.c === "OU").length;
  if (outros) c.notificar(rhs(c.st), `Lote ${L.id} de ${fmt(a.data)}: ${outros} lançamento(s) como “Outros” para acompanhamento.`, key);
  verificarAvisos(c, L.id, a.data);
  return ok(proprio ? "Enviada ao RH." : L.enc ? "Enviada ao encarregado." : "Enviada ao Coordenador responsável.");
}

function aprovar(c: Contexto, keys: string[]): Resultado {
  let n = 0;
  for (const k of keys) {
    const e = c.st.est[k];
    if (!e || !podeEncDecidir(c.st, c.u, e, c.hoje)) continue;
    e.aprovEnc = c.u.mat;
    mudarStatus(c, e, "AGUARDANDO_RH", c.u.perfil === "SUPERVISOR" ? "Aprovou como Coordenador responsável (lote sem encarregado) e encaminhou ao RH" : "Aprovou e encaminhou ao RH");
    c.notificar(rhs(c.st), `${c.u.nome} aprovou o Lote ${e.lote} de ${fmt(e.data)}. Aguardando conferência final do RH.`, k);
    n++;
  }
  return n ? ok(`${n} estatística(s) aprovada(s) e encaminhada(s) ao RH.`) : erro("Nenhuma estatística pode ser aprovada por você (fora da etapa ou autoaprovação).");
}

function devolver(c: Contexto, a: Extract<Acao, { tipo: "estatistica.devolver" }>): Resultado {
  const e = c.st.est[a.key];
  const L = e && lote(c.st, e.lote);
  if (!e || !L) return erro("Estatística não encontrada.");
  if (vazio(a.motivo)) return erro(SEM_MOTIVO);
  const motivo = a.motivo.trim();
  const quando = `Lote ${e.lote} de ${fmt(e.data)}`;
  if (c.u.perfil === "RH") {
    if (e.status !== "AGUARDANDO_RH") return erro("Fora da etapa do RH.");
    // Quem preencheu é o próprio encarregado ou Coordenador do lote: a correção volta a quem pode editar.
    if (L.dir || (a.destino ?? c.st.config.devolucaoRH) === "FISCAL") {
      mudarStatus(c, e, "DEVOLVIDA_FISCAL", "RH devolveu ao orientador", { motivo });
      c.notificar([...fiscaisDe(c.st, L, c.hoje), ...encarregadosDe(c.st, L, c.hoje)], `O RH devolveu a estatística do ${quando} ao orientador: ${motivo}`, a.key);
    } else {
      mudarStatus(c, e, "DEVOLVIDA_RH", "RH devolveu ao encarregado", { motivo });
      c.notificar(encarregadosDe(c.st, L, c.hoje), `O RH devolveu a estatística do ${quando} para você: ${motivo}`, a.key);
    }
  } else {
    if (!podeEncDecidir(c.st, c.u, e, c.hoje)) return erro("Você não pode devolver esta estatística.");
    mudarStatus(c, e, "DEVOLVIDA_FISCAL", "Devolveu ao orientador", { motivo });
    c.notificar([...fiscaisDe(c.st, L, c.hoje), e.enviadoPor], `${c.u.nome} devolveu a estatística do ${quando}: ${motivo}`, a.key);
  }
  return ok("Devolvida com motivo registrado.");
}

function finalizar(c: Contexto, keys: string[]): Resultado {
  if (c.u.perfil !== "RH") return erro(SEM_PERMISSAO);
  let n = 0;
  for (const k of keys) {
    const e = c.st.est[k];
    if (!e || e.status !== "AGUARDANDO_RH") continue;
    const L = lote(c.st, e.lote);
    mudarStatus(c, e, "FINALIZADA", "Aprovou e finalizou");
    c.notificar([L?.fiscal, L?.enc], `O RH finalizou a estatística do Lote ${e.lote} de ${fmt(e.data)}.`, k);
    n++;
  }
  return n ? ok(`${n} estatística(s) finalizada(s).`) : erro("Nenhuma estatística aguardando o RH.");
}

function reabrir(c: Contexto, key: string, motivo: string): Resultado {
  if (c.u.perfil !== "RH") return erro(SEM_PERMISSAO);
  const e = c.st.est[key];
  const L = e && lote(c.st, e.lote);
  if (!e || !L || e.status !== "FINALIZADA") return erro("Só uma estatística finalizada pode ser reaberta.");
  if (vazio(motivo)) return erro(SEM_MOTIVO);
  mudarStatus(c, e, "REABERTA", "Reabriu para ajuste", { motivo: motivo.trim() });
  c.notificar([...fiscaisDe(c.st, L, c.hoje), ...encarregadosDe(c.st, L, c.hoje)], `O RH reabriu a estatística do Lote ${e.lote} de ${fmt(e.data)}: ${motivo}`, key);
  return ok("Reaberta. O orientador foi avisado.");
}

export const ST_REEMB: Record<StatusReemb, { t: string; c: "info" | "alerta" | "ok" }> = {
  ENVIADA: { t: "Aguardando o Coordenador responsável", c: "info" },
  DEVOLVIDA: { t: "Devolvida para correção", c: "alerta" },
  AGUARDANDO_RH: { t: "Aprovada · com o RH", c: "info" },
  EM_ANALISE_RH: { t: "Em análise pelo RH", c: "info" },
  FINALIZADA: { t: "Finalizada pelo RH", c: "ok" },
};
const semResp = (id: string) => `O Lote ${id} não tem Coordenador responsável válido definido. O RH precisa definir o Coordenador responsável do lote antes do envio do reembolso.`;

function hR(c: Contexto, r: Reembolso, acao: string, para: StatusReemb, motivo = "") {
  r.status = para;
  r.hist.push({ em: c.agora, por: c.u.mat, acao, para, motivo });
  c.aud(`Reembolso: ${acao}`, `Reembolso #${r.num}`, "", ST_REEMB[para].t, motivo);
}

/** Quem solicita já é o Coordenador responsável: não há outra pessoa para aprovar, então segue ao RH sem autoaprovação. */
function diretoAoRH(c: Contexto, r: Reembolso) {
  hR(c, r, "Encaminhou ao RH", "AGUARDANDO_RH", "Solicitada pelo próprio Coordenador responsável (lote sem encarregado).");
  c.notificar(rhs(c.st), `${c.u.nome} enviou o reembolso #${r.num} (Lote ${r.lote}, sem encarregado): aguardando o cálculo do RH.`);
}

function reembolso(c: Contexto, a: Extract<Acao, { tipo: `reemb.${string}` }>): Resultado {
  if (a.tipo === "reemb.criar") {
    const meus = c.u.perfil === "ENCARREGADO" ? lotesEnc(c.st, c.u, c.hoje) : lotesCoordResp(c.st, c.u);
    if (c.u.perfil !== "ENCARREGADO" && !meus.length) return erro("Só o encarregado solicita reembolso; no lote sem encarregado, o Coordenador responsável.");
    const col = colab(c.st, a.mat);
    if (!col || !meus.some((l) => l.id === col.lote)) return erro("Matrícula fora dos seus lotes.");
    if (!a.data || a.data > c.hoje) return erro("A data não pode ser futura.");
    if (vazio(a.motivo)) return erro("Descreva o motivo.");
    const resp = coordResp(c.st, lote(c.st, col.lote));
    if (!resp) return erro(semResp(col.lote));
    const num = c.st.reemb.reduce((m, r) => Math.max(m, r.num), 0) + 1;
    const r: Reembolso = { id: `R${num}`, num, mat: a.mat, lote: col.lote, data: a.data, motivo: a.motivo.trim(), status: "ENVIADA", enc: c.u.mat, criado: c.agora, hist: [], valor: null };
    c.st.reemb.push(r);
    if (resp === c.u.mat) {
      diretoAoRH(c, r);
      return ok(`Reembolso #${num} enviado ao RH.`);
    }
    hR(c, r, "Enviou ao coordenador", "ENVIADA");
    c.notificar([resp], `${c.u.nome} enviou a solicitação de reembolso #${num} (${a.mat} ${col.nome}) para sua aprovação.`);
    return ok(`Reembolso #${num} enviado ao coordenador.`);
  }
  const r = c.st.reemb.find((x) => x.id === a.id);
  if (!r) return erro("Solicitação não encontrada.");
  const resp = coordResp(c.st, lote(c.st, r.lote));
  const comRH = r.status === "AGUARDANDO_RH" || r.status === "EM_ANALISE_RH";
  switch (a.tipo) {
    case "reemb.aprovar":
      if (c.u.perfil !== "SUPERVISOR") return erro("Só o Coordenador responsável aprova nesta etapa.");
      if (r.status !== "ENVIADA") return erro("Solicitação fora desta etapa (já decidida).");
      if (r.enc === c.u.mat) return erro("Você não pode aprovar a solicitação que você mesmo criou.");
      if (resp !== c.u.mat) return erro(resp ? `Só o Coordenador responsável pelo Lote ${r.lote} (${nomeU(c.st, resp)}) aprova este reembolso.` : semResp(r.lote));
      hR(c, r, "Aprovou (coordenador)", "AGUARDANDO_RH");
      c.notificar(rhs(c.st), `Reembolso #${r.num} aprovado pelo coordenador: aguardando o cálculo do RH.`);
      c.notificar([r.enc], `Seu reembolso #${r.num} foi aprovado e encaminhado ao RH.`);
      return ok("Aprovado e encaminhado ao RH.");
    case "reemb.devolver":
      if (vazio(a.motivo)) return erro(SEM_MOTIVO);
      if (c.u.perfil === "SUPERVISOR" && r.status === "ENVIADA" && resp === c.u.mat) hR(c, r, "Devolveu para correção (coordenador)", "DEVOLVIDA", a.motivo);
      else if (c.u.perfil === "RH" && comRH) hR(c, r, "RH solicitou correção", "DEVOLVIDA", a.motivo);
      else return erro("Você não pode devolver esta solicitação nesta etapa.");
      c.notificar([r.enc], `Reembolso #${r.num} devolvido: ${a.motivo}`);
      return ok("Devolvido para correção.");
    case "reemb.corrigir":
      if (r.enc !== c.u.mat || r.status !== "DEVOLVIDA") return erro("Só quem solicitou corrige, e só quando devolvida.");
      if (!a.data || a.data > c.hoje) return erro("A data não pode ser futura.");
      if (vazio(a.motivo)) return erro("Descreva o motivo.");
      if (!resp) return erro(semResp(r.lote));
      r.data = a.data;
      r.motivo = a.motivo.trim();
      if (resp === c.u.mat) {
        diretoAoRH(c, r);
        return ok("Corrigido e reenviado ao RH.");
      }
      hR(c, r, "Corrigiu e reenviou ao coordenador", "ENVIADA");
      c.notificar([resp], `Reembolso #${r.num} corrigido e reenviado.`);
      return ok("Corrigido e reenviado ao coordenador.");
    case "reemb.valor": {
      if (c.u.perfil !== "RH") return erro("Só o RH registra o valor.");
      if (!comRH) return erro("Solicitação fora da etapa do RH.");
      const v = Number(a.valor.replace(/\./g, "").replace(",", "."));
      if (!(v > 0)) return erro("Informe um valor maior que zero.");
      if (r.status === "AGUARDANDO_RH") hR(c, r, "Iniciou a análise", "EM_ANALISE_RH");
      r.valor = v;
      r.calcPor = c.u.mat;
      r.calcEm = c.agora;
      hR(c, r, `Registrou o valor: R$ ${v.toFixed(2).replace(".", ",")}`, "EM_ANALISE_RH");
      return ok("Valor registrado.");
    }
    case "reemb.finalizar":
      if (c.u.perfil !== "RH") return erro("Só o RH finaliza.");
      if (r.status !== "EM_ANALISE_RH" || !r.valor) return erro("Registre o valor antes de finalizar.");
      hR(c, r, "Finalizou", "FINALIZADA", a.resultado ?? "");
      c.notificar([r.enc], `Reembolso #${r.num} finalizado pelo RH.`);
      return ok("Reembolso finalizado.");
    case "reemb.reabrir":
      if (c.u.perfil !== "RH") return erro("Só o RH reabre um reembolso finalizado.");
      if (r.status !== "FINALIZADA") return erro("Só um reembolso finalizado pode ser reaberto.");
      if (r.enc === c.u.mat) return erro("Você não pode reabrir a solicitação que você mesmo criou.");
      if (vazio(a.motivo)) return erro(SEM_MOTIVO);
      hR(c, r, "Reabriu para nova análise", "EM_ANALISE_RH", a.motivo.trim());
      c.notificar([r.enc], `O RH reabriu o reembolso #${r.num}, que está de novo em análise: ${a.motivo.trim()}`);
      return ok("Reembolso reaberto. O valor foi mantido e quem solicitou foi avisado.");
    case "reemb.observar":
      if (c.u.perfil !== "GERENCIA") return erro("Só a Gerência registra observação de análise.");
      if (vazio(a.texto)) return erro("Escreva a observação.");
      hR(c, r, "Registrou observação de análise (Gerência)", r.status, a.texto.trim());
      return ok("Observação registrada.");
    default:
      return erro(SEM_PERMISSAO);
  }
}

export const OPC_CONTATO: [string, string][] = [["nao", "Não"], ["sim", "Sim"], ["telegrama", "Aguardando retorno do telegrama"], ["mensagem", "Aguardando retorno da mensagem enviada"]];

function acompanhamento(c: Contexto, a: Extract<Acao, { tipo: `acomp.${string}` }>): Resultado {
  if (c.u.perfil !== "RH") return erro("Somente o RH registra o acompanhamento.");
  const caso = casosConsecutivos(c.st).find((x) => x.key === a.key);
  if (!caso) return erro("Caso não encontrado.");
  if (vazio(a.motivo)) return erro(SEM_MOTIVO);
  const f = (c.st.acomp[a.key] ??= { status: "ABERTO", eventos: [] });
  if (f.status === "FINALIZADO") return erro("Acompanhamento finalizado: não recebe novos registros.");
  if (a.tipo === "acomp.contato") {
    f.status = "EM_ACOMPANHAMENTO";
    const t = `${a.meio} · Conseguiu falar? ${OPC_CONTATO.find((o) => o[0] === a.conseguiu)?.[1] ?? ""} · ${a.motivo.trim()}`;
    f.eventos.push({ em: c.agora, por: c.u.mat, tipo: "Contato", texto: t });
    c.aud("Acompanhamento: contato", `Colaborador ${caso.mat}`, "", t);
    return ok("Contato registrado.");
  }
  f.status = "FINALIZADO";
  f.motivoFinal = a.encerramento;
  const t = `${a.encerramento} · ${a.motivo.trim()}`;
  f.eventos.push({ em: c.agora, por: c.u.mat, tipo: "Encerramento", texto: t });
  c.aud("Acompanhamento: finalizado", `Colaborador ${caso.mat}`, "", t);
  return ok("Acompanhamento finalizado.");
}

type AcaoRH = Extract<Acao, { tipo: `colab.${string}` | `afast.${string}` | `lote.${string}` | `ferias.${string}` | `feriado.${string}` | `sub.${string}` | `codigo.${string}` | `config.${string}` | `importar.${string}` }>;

function cadastro(c: Contexto, a: AcaoRH): Resultado {
  if (c.u.perfil !== "RH") return erro(SEM_PERMISSAO);
  const st = c.st;
  switch (a.tipo) {
    case "colab.editar": {
      const x = colab(st, a.mat);
      if (!x) return erro("Colaborador não encontrado.");
      if (vazio(a.motivo)) return erro(SEM_MOTIVO);
      if (a.lote && !lote(st, a.lote)) return erro("Lote não cadastrado.");
      const desde = a.inicioLote || c.hoje;
      const mudaLote = a.lote !== x.lote;
      if (mudaLote && lote(st, a.lote)?.dir) return erro("Use a tela “Direcionar ao Coordenador”.");
      const trava = mudaLote ? impedimentoLote(st, x, a.lote, desde, c.hoje) : "";
      if (trava) return erro(trava);
      if (a.admissao && !dataValida(a.admissao)) return erro("Data de admissão inválida.");
      if (a.desligado && !dataValida(a.desligado)) return erro("Data de desligamento inválida.");
      const adm = a.admissao || x.admissao;
      if (a.desligado && adm && a.desligado < adm) return erro("O desligamento não pode ser antes da admissão.");
      const antes: string[] = [];
      const depois: string[] = [];
      for (const k of ["cargo", "ativo"] as const)
        if (String(x[k]) !== String(a[k])) {
          antes.push(`${k}: ${x[k]}`);
          depois.push(`${k}: ${a[k]}`);
          (x as Record<string, unknown>)[k] = a[k];
        }
      const data = (d?: string) => (d ? fmtL(d) : "—");
      if (a.admissao && a.admissao !== x.admissao) {
        antes.push(`admissão: ${data(x.admissao)}`);
        depois.push(`admissão: ${data(a.admissao)}`);
        x.admissao = a.admissao;
      }
      const mudaDesl = a.desligado !== undefined && a.desligado !== (x.desligado ?? "");
      if (mudaDesl) {
        antes.push(`desligamento: ${data(x.desligado)}`);
        depois.push(`desligamento: ${data(a.desligado)}`);
        if (!a.desligado) delete x.desligado;
      }
      if (!depois.length && !mudaLote) return erro("Nenhum campo foi alterado.");
      if (depois.length) c.aud("Alterou colaborador", `Colaborador ${a.mat}`, antes.join("; "), depois.join("; "), a.motivo);
      if (mudaLote) mudarLote(c, x, a.lote, desde, a.motivo);
      const faltam = mudaDesl && a.desligado ? desligar(c, x, a.desligado) : x.desligado ? atualizarDesligado(c, x) : [];
      return ok(x.desligado ? (faltam.length ? `Desligamento registrado. Sai do lote depois do envio de ${faltam.length} dia(s).` : "Desligamento registrado. Saiu do lote.") : "Cadastro atualizado.");
    }
    case "lote.responsaveis": {
      const L = lote(st, a.id);
      if (!L) return erro("Lote não encontrado.");
      if (vazio(a.motivo)) return erro(SEM_MOTIVO);
      if (L.dir) return erro("Grupo direcionado ao Coordenador: use a tela “Direcionar ao Coordenador”.");
      const quando = a.inicio || c.hoje;
      const eData = impedimentoData(L, quando, c.hoje);
      if (eData) return erro(eData);
      if (quando < c.hoje && Object.values(st.est).some((e) => e.lote === L.id && e.data >= quando && !EDITAVEL.includes(e.status))) return erro("Já há estatística enviada a partir desta data. Use a data de hoje.");
      if (usuario(st, a.fiscal)?.perfil !== "FISCAL") return erro("Escolha um orientador válido.");
      if (a.enc && usuario(st, a.enc)?.perfil !== "ENCARREGADO") return erro("Escolha um encarregado válido.");
      if (a.fiscal === L.fiscal && a.enc === L.enc) return erro("Nenhuma mudança.");
      const desc = (f: string, e: string) => `orientador ${nomeU(st, f)}; encarregado ${e ? nomeU(st, e) : "—"}`;
      c.aud("Alterou responsáveis do lote", `Lote ${L.id}`, desc(L.fiscal, L.enc), `${desc(a.fiscal, a.enc)}; desde ${fmtL(quando)}`, a.motivo);
      trocarResponsaveis(c, L, { fiscal: a.fiscal, enc: a.enc }, a.motivo, quando);
      return ok("Responsáveis atualizados.");
    }
    case "lote.coord": {
      const novo = usuario(st, a.coord);
      if (!novo?.ativo || novo.perfil !== "SUPERVISOR") return erro("Escolha um usuário ativo com o perfil Coordenador.");
      if (vazio(a.motivo)) return erro("Informe a justificativa.");
      if (!a.ids.length) return erro("Selecione ao menos um lote.");
      let n = 0;
      for (const id of a.ids) {
        const L = lote(st, id);
        if (!L || L.dir || L.coord === a.coord) continue;
        const ne = L.enc ? 0 : Object.values(st.est).filter((e) => e.lote === L.id && ["ENVIADA", "DEVOLVIDA_RH"].includes(e.status)).length;
        const nr = st.reemb.filter((r) => r.lote === L.id && r.status === "ENVIADA").length;
        c.aud("Trocou o Coordenador responsável", `Lote ${L.id}`, L.coord ? `${L.coord} · ${nomeU(st, L.coord)}` : "não definido", `${a.coord} · ${novo.nome} · pendências transferidas: ${ne} estatística(s), ${nr} reembolso(s)`, a.motivo);
        trocarResponsaveis(c, L, { coord: a.coord }, a.motivo);
        n++;
      }
      if (n) c.notificar([a.coord], `Você é o Coordenador responsável de ${n} lote(s): aprova os reembolsos e trata a estatística dos lotes sem encarregado.`);
      return ok(n ? `${novo.nome} é o Coordenador responsável de ${n} lote(s).` : "Nada mudou: os lotes já tinham esse responsável.");
    }
    case "colab.direcionar":
      return vazio(a.motivo) ? erro(SEM_MOTIVO) : direcionar(c, { mats: a.mats, coord: a.coord, data: a.inicio, motivo: a.motivo });
    case "colab.retirar":
      return vazio(a.motivo) ? erro(SEM_MOTIVO) : retirarDirecao(c, a.mats, a.motivo);
    case "colab.excluir":
      return vazio(a.motivo) ? erro(SEM_MOTIVO) : excluirColaboradores(c, a.mats, a.motivo.trim());
    case "afast.criar":
      return criarAfastamento(c, a);
    case "afast.retorno":
      return registrarRetorno(c, a.id, a.retorno);
    case "afast.cancelar":
      return vazio(a.motivo) ? erro(SEM_MOTIVO) : cancelarAfastamento(c, a.id, a.motivo);
    case "ferias.criar":
      if (!colab(st, a.mat) || !a.ini || !a.fim) return erro("Preencha colaborador, início e término.");
      if (a.fim < a.ini) return erro("O término precisa ser igual ou depois do início.");
      if (st.ferias.some((x) => x.ativo && x.mat === a.mat && !(a.fim < x.ini || a.ini > x.fim))) return erro("Já existem férias nesse período para este colaborador.");
      st.ferias.push({ id: c.id(), mat: a.mat, ini: a.ini, fim: a.fim, por: c.u.mat, ativo: true });
      c.aud("Cadastrou férias", `Colaborador ${a.mat}`, "", `${fmtL(a.ini)} a ${fmtL(a.fim)}`);
      return ok("Férias cadastradas.");
    case "ferias.cancelar": {
      const f = st.ferias.find((x) => x.id === a.id);
      if (!f) return erro("Férias não encontradas.");
      if (vazio(a.motivo)) return erro(SEM_MOTIVO);
      f.ativo = false;
      c.aud("Cancelou férias", `Colaborador ${f.mat}`, `${fmtL(f.ini)} a ${fmtL(f.fim)}`, "cancelada", a.motivo);
      return ok("Férias canceladas.");
    }
    case "feriado.criar":
      if (!a.data || !a.nome.trim()) return erro("Informe a data e o nome.");
      if (feriado(st, a.data)) return erro("Já existe feriado nessa data.");
      st.feriados.push({ data: a.data, nome: a.nome.trim(), abr: a.abr });
      c.aud("Cadastrou feriado", `Feriado ${fmtL(a.data)}`, "", `${a.nome} · ${a.abr}`);
      return ok("Feriado cadastrado.");
    case "feriado.importar": {
      const novos = a.itens.filter((x) => /^\d{4}-\d{2}-\d{2}$/.test(x.data) && x.nome.trim() && !feriado(st, x.data));
      const vistos = new Set<string>();
      const unicos = novos.filter((x) => !vistos.has(x.data) && !!vistos.add(x.data));
      if (!unicos.length) return erro("Esses feriados já estão cadastrados.");
      for (const x of unicos) st.feriados.push({ data: x.data, nome: x.nome.trim().slice(0, 120), abr: x.abr });
      c.aud("Importou feriados", "Feriados", "", `${unicos.length} feriado(s): ${unicos.map((x) => fmtL(x.data).slice(0, 5)).join(", ")}`, a.origem ?? "");
      return ok(`${unicos.length} feriado(s) cadastrado(s).`);
    }
    case "feriado.remover": {
      const f = feriado(st, a.data);
      if (!f) return erro("Feriado não encontrado.");
      if (vazio(a.motivo)) return erro(SEM_MOTIVO);
      st.feriados = st.feriados.filter((x) => x.data !== a.data);
      c.aud("Removeu feriado", `Feriado ${fmtL(a.data)}`, f.nome, "", a.motivo);
      return ok("Feriado removido.");
    }
    case "sub.criar":
      if (!usuario(st, a.titular) || !usuario(st, a.subst)) return erro("Escolha titular e substituto.");
      if (a.titular === a.subst) return erro("Titular e substituto precisam ser pessoas diferentes.");
      if (!a.ini || !a.fim || a.fim < a.ini) return erro("O fim precisa ser igual ou depois do início.");
      if (vazio(a.motivo)) return erro("Informe o motivo.");
      st.subs.push({ id: c.id(), titular: a.titular, subst: a.subst, ini: a.ini, fim: a.fim, motivo: a.motivo.trim(), por: c.u.mat, ativo: true });
      c.aud("Cadastrou substituição", "Substituição", "", `${nomeU(st, a.titular)} → ${nomeU(st, a.subst)} (${fmtL(a.ini)} a ${fmtL(a.fim)})`, a.motivo);
      c.notificar([a.subst], `Você foi indicado como substituto de ${nomeU(st, a.titular)} de ${fmt(a.ini)} a ${fmt(a.fim)}.`);
      return ok("Substituição cadastrada.");
    case "sub.encerrar": {
      const s = st.subs.find((x) => x.id === a.id);
      if (!s) return erro("Substituição não encontrada.");
      if (vazio(a.motivo)) return erro(SEM_MOTIVO);
      s.ativo = false;
      c.aud("Encerrou substituição", `Substituição ${nomeU(st, s.titular)} → ${nomeU(st, s.subst)}`, "vigente", "encerrada", a.motivo);
      return ok("Substituição encerrada.");
    }
    case "codigo.flag": {
      const cd = codigo(st, a.cod);
      if (!cd) return erro("Código não encontrado.");
      const travado = (a.campo === "motivo" && ["FJ", "LT", "SU", "OU"].includes(a.cod)) || (a.campo === "horario" && a.cod === "LT") || (a.campo === "ativo" && (cd.automatico || a.cod === "P"));
      if (travado) return erro("Regra obrigatória do documento: não pode ser alterada.");
      c.aud("Alterou tipo de ocorrência", `Código ${cd.cod}`, `${a.campo}: ${cd[a.campo]}`, `${a.campo}: ${a.valor}`);
      cd[a.campo] = a.valor;
      return ok("Catálogo atualizado.");
    }
    case "config.alterar": {
      const antes = JSON.stringify(st.config);
      if (a.devolucaoRH) st.config.devolucaoRH = a.devolucaoRH;
      if (a.etapaEspecial !== undefined) st.config.etapaEspecial = a.etapaEspecial;
      c.aud("Alterou configuração", "Configuração", antes, JSON.stringify(st.config));
      return ok("Configuração salva.");
    }
    case "importar.planilha": {
      const T = IMPORTADORES[a.planilha];
      if (!T) return erro("Tipo de planilha desconhecido.");
      const p = analisarPlanilha(st, a.planilha, a.texto, { u: c.u, hoje: c.hoje });
      if (!p.linhas.length || p.linhas.some((x) => x.erro)) return erro("A planilha tem erros. Nada foi gravado.");
      const muda = p.linhas.filter((x) => !/^Sem mudança|^Já está/.test(x.acao));
      const novos: string[] = [];
      for (const x of muda) T.aplicar(c, x, novos);
      return { msg: `${T.nome}: ${muda.length} alteração(ões) gravada(s).`, novosUsuarios: novos };
    }
    case "importar.relatorio":
      return importarRelatorio(c, a.relatorio);
    default:
      return erro(SEM_PERMISSAO);
  }
}

function importarRelatorio(c: Contexto, R: Relatorio): Resultado {
  const st = c.st;
  const V = validarRelatorio(st, R, c.hoje);
  if (V.erros.length) return erro(`A importação tem ${V.erros.length} erro(s). Nada foi gravado. Gere a prévia de novo.`);
  const id = `IMP-${String(st.impRH.length + 1).padStart(3, "0")}`;
  const porDia = new Map<string, typeof V.lancs>();
  for (const l of V.lancs) porDia.set(chaveDia(l.lote, l.data), [...(porDia.get(chaveDia(l.lote, l.data)) ?? []), l]);
  const enviados: string[] = [];
  const rascunho: string[] = [];
  for (const k of [...porDia.keys()].sort()) {
    const ls = porDia.get(k)!;
    const L = lote(st, ls[0]!.lote)!;
    const d = ls[0]!.data;
    const e = garantirEst(st, L.id, d);
    aplicarAusenciasCadastradas(st, L.id, d, e.itens);
    for (const l of ls) e.itens[l.mat] = { c: l.c, h: l.h, j: l.j, o: "IMPORT_RH", por: c.u.mat, em: c.agora, imp: id };
    e.salvo = c.agora;
    e.hist.push({ em: c.agora, por: c.u.mat, acao: "Importação manual do RH", det: `${ls.length} lançamento(s) pela importação ${id} (${R.formato}: ${R.arquivo})` });
    if (!Object.keys(problemas(st, L, d, e.itens)).length && !bloqueioEnvio(st, L)) {
      e.enviadoPor = c.u.mat;
      e.aprovEnc = null;
      e.importRH = id;
      mudarStatus(c, e, "ENVIADA", "Enviado ao encarregado (importação manual do RH)", { det: `Importação ${id}: conferida e confirmada pelo RH.` });
      c.notificar(encarregadosDe(st, L, c.hoje), `O RH importou a estatística do Lote ${L.id} de ${fmt(d)}. Confira e aprove.`, k);
      enviados.push(k);
    } else rascunho.push(k);
    c.notificar([L.fiscal], `O RH incluiu ${ls.length} lançamento(s) no Lote ${L.id} de ${fmt(d)} por importação manual.`, k);
    verificarAvisos(c, L.id, d);
  }
  st.impRH.push({ id, em: c.agora, por: c.u.mat, arquivo: R.arquivo, formato: R.formato, ini: R.ini, fim: R.fim, lotes: R.lotes, n: V.lancs.length, ignorados: V.ignorados, enviados, rascunho });
  c.aud("Importação manual do RH", `Importação ${id} · ${R.formato} ${R.arquivo}`, "", `${V.lancs.length} lançamento(s); ${V.ignorados} ignorado(s); ${enviados.length} dia(s) ao encarregado; ${rascunho.length} em rascunho`);
  return ok(`Importação ${id} gravada: ${V.lancs.length} lançamento(s); ${enviados.length} dia(s) ao encarregado; ${rascunho.length} em rascunho.`);
}

function despachar(c: Contexto, a: Acao): Resultado {
  switch (a.tipo) {
    case "estatistica.salvar": return salvarDia(c, a);
    case "estatistica.massa": return massa(c, a);
    case "estatistica.enviar": return enviar(c, a);
    case "estatistica.aprovar": return aprovar(c, a.keys);
    case "estatistica.devolver": return devolver(c, a);
    case "estatistica.finalizar": return finalizar(c, a.keys);
    case "estatistica.reabrir": return reabrir(c, a.key, a.motivo);
    case "reemb.criar":
    case "reemb.aprovar":
    case "reemb.devolver":
    case "reemb.corrigir":
    case "reemb.valor":
    case "reemb.finalizar":
    case "reemb.observar":
    case "reemb.reabrir":
      return reembolso(c, a);
    case "acomp.contato":
    case "acomp.finalizar":
      return acompanhamento(c, a);
    case "notif.ler":
      for (const n of c.st.notif) if (n.para === c.u.mat && (!a.id || n.id === a.id)) n.lida = true;
      return ok("");
    case "comunicado.enviar": {
      const v = comValidarEnvio(c.st, c.u, a.envio, a.anexos.length);
      if ("erro" in v) return erro(v.erro);
      const num = c.st.com.reduce((m, x) => Math.max(m, x.num), 0) + 1;
      const id = c.id();
      c.st.com.push({ id, num, titulo: v.titulo, texto: v.texto, rem: c.u.mat, remNome: c.u.nome, remPerfil: c.u.perfil, em: c.agora, anexos: a.anexos, dest: v.lista.map((x) => ({ mat: x.mat, perfil: x.perfil, lido: null })), ...(a.envio.importante ? { importante: true } : {}) });
      c.notificar(v.lista.map((x) => x.mat), `${a.envio.importante ? "Comunicado importante" : "Novo comunicado"} de ${c.u.nome}: ${v.titulo}`, `com:${id}`);
      c.aud("Enviou comunicado", `Comunicado ${comCod({ num })}`, "", `“${v.titulo}” · ${v.lista.length} destinatário(s)`);
      return ok(`Comunicado enviado para ${v.lista.length} destinatário(s).`);
    }
    case "comunicado.ler":
      comLer(c, a.id);
      return ok("");
    case "comunicado.apagar":
      return comApagar(c, a.id);
    case "comunicado.lembrar":
      return comLembrar(c, a.id);
    case "cartao.importar":
      return importarCartoes(c, a);
    case "cartao.incluir":
      return incluirCartao(c, a.comp, a.mat);
    case "cartao.registrar":
      return registrarCartao(c, a);
    case "auditar":
      c.aud(a.acao.slice(0, 120), a.ent.slice(0, 200), "", (a.depois ?? "").slice(0, 300));
      return ok("");
    default:
      return cadastro(c, a);
  }
}

/** Única porta de escrita: roda no servidor e, sem sinal, no próprio celular. */
export function executar(st: Estado, u: Usuario, a: Acao, amb: Ambiente): Resultado {
  limparIndice(st);
  efetivarLotes(st, amb.hoje);
  try {
    return despachar(contexto(st, u, amb), a);
  } finally {
    limparIndice(st);
  }
}
