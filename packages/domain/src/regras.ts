import { addDias, competencias, diasEntre, diaSemana, fmt, fmtL } from "./datas.ts";
import type { Codigo, Colaborador, Estado, Estatistica, Ficha, Item, Itens, Lote, Perfil, Usuario } from "./tipos.ts";

export const APP_NOME = "ESTATÍSTICA";
export const EMPRESA = {
  razao: "LIMPEBRAS ENGENHARIA AMBIENTAL LTDA.",
  cnpj: "00.609.820/0009-32",
  endereco: "Rua Soldado Cristovão Morais Garcia, 680 – Parque Novo Mundo – São Paulo/SP – CEP 02187-090",
  telefone: "(11) 5283-7677",
  site: "limpebrassp.com.br",
};

export const ROT_PERFIL: Record<Perfil, string> = { FISCAL: "Orientador", ENCARREGADO: "Encarregado", SUPERVISOR: "Coordenador", GERENCIA: "Gerência", RH: "RH / Administrador" };

export const STATUS: Record<string, { t: string; curto: string; c: Tom }> = {
  RASCUNHO: { t: "Rascunho", curto: "Rascunho", c: "neutro" },
  ENVIADA: { t: "Enviada ao encarregado", curto: "Enviada", c: "info" },
  DEVOLVIDA_FISCAL: { t: "Devolvida ao orientador", curto: "Devolvida", c: "alerta" },
  AGUARDANDO_RH: { t: "Aprovações concluídas · aguardando o RH", curto: "Aguard. RH", c: "info" },
  DEVOLVIDA_RH: { t: "Devolvida pelo RH ao encarregado", curto: "Dev. RH", c: "alerta" },
  FINALIZADA: { t: "Finalizada pelo RH", curto: "Finalizada", c: "ok" },
  REABERTA: { t: "Reaberta pelo RH", curto: "Reaberta", c: "alerta" },
  PENDENTE: { t: "Pendente de preenchimento", curto: "Pendente", c: "bad" },
  FUTURO: { t: "Dia futuro", curto: "—", c: "neutro" },
};
export type Tom = "neutro" | "info" | "alerta" | "ok" | "bad";
export const EDITAVEL = ["RASCUNHO", "DEVOLVIDA_FISCAL", "REABERTA"];

export const chaveDia = (lote: string, data: string) => `${lote}|${data}`;
export const lote = (st: Estado, id: string) => st.lotes.find((l) => l.id === id);
export const usuario = (st: Estado, mat?: string | null) => st.usuarios.find((u) => u.mat === mat);
export const nomeU = (st: Estado, mat?: string | null) => usuario(st, mat)?.nome ?? (mat || "sistema");
export const colab = (st: Estado, mat: string) => st.colab.find((c) => c.mat === mat);
export const codigo = (st: Estado, cod?: string): Codigo | undefined => st.codigos.find((c) => c.cod === cod);
export const feriado = (st: Estado, iso: string) => st.feriados.find((f) => f.data === iso);
export const vermelho = (st: Estado, iso: string) => diaSemana(iso) === 0 || !!feriado(st, iso);
export const feriasDe = (st: Estado, mat: string, iso: string) => st.ferias.find((f) => f.ativo && f.mat === mat && iso >= f.ini && iso <= f.fim);
export const atestadoDe = (st: Estado, mat: string, iso: string) => st.atestados.find((f) => f.ativo && f.mat === mat && iso >= f.ini && iso <= f.fim);
export const afastadoDe = (st: Estado, mat: string, iso: string) => st.afastamentos.find((a) => a.ativo && a.mat === mat && a.ini <= iso && (!a.retorno || iso < a.retorno));

export type OrdemPessoas = "mat" | "nome";
export function cmpPessoa(ordem: OrdemPessoas = "mat") {
  return (a: { mat: string; nome: string }, b: { mat: string; nome: string }) => {
    if (ordem === "nome") {
      const r = a.nome.localeCompare(b.nome, "pt-BR", { sensitivity: "base" });
      if (r) return r;
    }
    const x = Number(a.mat);
    const y = Number(b.mat);
    return Number.isNaN(x) || Number.isNaN(y) ? a.mat.localeCompare(b.mat) : x - y;
  };
}
/** Administrador do sistema = perfil RH: não é bloqueado nem recebe código pela tela. */
/** Só estes dois não são bloqueados nem têm a senha resetada pela tela: o de desenvolvimento e o de implantação. */
export const MATS_INTOCAVEIS = ["admin", "999999"];
export const ehIntocavel = (u?: Pick<Usuario, "mat"> | null) => !!u && MATS_INTOCAVEIS.includes(u.mat);
export const ehAdmin = (u?: Pick<Usuario, "perfil"> | null) => u?.perfil === "RH";
const ORDEM_PERFIL: Perfil[] = ["RH", "GERENCIA", "SUPERVISOR", "ENCARREGADO", "FISCAL"];
/** Lista de usuários: administradores primeiro, depois por perfil e matrícula/nome. */
export function cmpUsuario(ordem: OrdemPessoas = "mat") {
  const pessoa = cmpPessoa(ordem);
  return (a: Usuario, b: Usuario) => ORDEM_PERFIL.indexOf(a.perfil) - ORDEM_PERFIL.indexOf(b.perfil) || pessoa(a, b);
}
export const colabsLote = (st: Estado, id: string, ordem?: OrdemPessoas) => st.colab.filter((c) => c.lote === id && c.ativo).sort(cmpPessoa(ordem));

/* ---------- quem entra na estatística do dia ---------- */
/** Da admissão até o desligamento, inclusive. */
export const noQuadro = (c: Colaborador, data: string) => (!c.admissao || data >= c.admissao) && (c.desligado ? data <= c.desligado : c.ativo);
/** Lote do colaborador na data. */
export function loteEm(c: Colaborador, data: string) {
  if (!c.vinc?.length) return c.lote;
  let r = c.vinc[0]!.lote;
  for (const v of c.vinc) if (v.ini <= data) r = v.lote;
  return r;
}
/** Quem precisa ser preenchido no dia. */
export const colabsDia = (st: Estado, id: string, data: string, ordem?: OrdemPessoas) => st.colab.filter((c) => loteEm(c, data) === id && noQuadro(c, data)).sort(cmpPessoa(ordem));
/** Para consulta: quem estava no quadro em algum dos dias e, com `lancados`, também quem tem lançamento no lote (já saiu ou mudou de lote). */
export function pessoasPeriodo(st: Estado, id: string, dias: string[], ordem?: OrdemPessoas, lancados = true) {
  const com = new Set(lancados ? dias.flatMap((d) => Object.keys(st.est[`${id}|${d}`]?.itens ?? {})) : []);
  return st.colab.filter((c) => com.has(c.mat) || dias.some((d) => loteEm(c, d) === id && noQuadro(c, d))).sort(cmpPessoa(ordem));
}

/* ---------- situações informadas pelo RH ---------- */
export const CODIGOS_RH = ["AF", "SC", "LIC"];
/** Vêm do cadastro (AF, SC, LIC e FE) ou não são mais usadas (NA): não aparecem como opção de preenchimento. */
const FORA_DAS_OPCOES = [...CODIGOS_RH, "FE", "NA"];
export const lancavel = (cd?: Codigo) => !!cd?.ativo && !FORA_DAS_OPCOES.includes(cd.cod);
export const TXT_FJ = "ATENÇÃO: A falta justificada exige motivo informado e apresentação de documento comprobatório.";

/** Situação da folha de quem não tem período cadastrado. */
export function situacaoFolha(st: Estado, c: Colaborador) {
  const s = (c.situacao ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase();
  const cod = s.startsWith("AFASTADO") ? "AF" : s.startsWith("SUSPENSAO CONTRATUAL") ? "SC" : s.startsWith("LICENCA") ? "LIC" : "";
  return cod && !st.afastamentos.some((a) => a.mat === c.mat) ? cod : "";
}
/** Situação do dia que vem do cadastro do RH e não precisa ser preenchida. */
export function codigoFixo(st: Estado, c: Colaborador, data: string, atual?: Item): { cod: string; texto: string } | null {
  if (!noQuadro(c, data)) return null;
  const f = feriasDe(st, c.mat, data);
  if (f) return { cod: "FE", texto: `Férias ${fmt(f.ini)} a ${fmt(f.fim)}` };
  if (atual?.c === "DE") return null;
  const a = afastadoDe(st, c.mat, data);
  if (a) {
    const cod = a.cod ?? "AF";
    return { cod, texto: `${{ AF: "Afastado", SC: "Suspensão contratual", LIC: "Licença" }[cod]} desde ${fmtL(a.ini)}${a.retorno ? ` até ${fmtL(addDias(a.retorno, -1))}` : ""}` };
  }
  // Situação da folha não tem data de início: não troca o que já foi lançado.
  const s = situacaoFolha(st, c);
  return s && (!atual?.c || atual.c === s || atual.c === "NA") ? { cod: s, texto: `${c.situacao} (cadastro do RH)` } : null;
}

const ISO = /^\d{4}-\d{2}-\d{2}$/;
export const dataValida = (d?: string | null) => !!d && ISO.test(d) && !Number.isNaN(Date.parse(d)) && addDias(d, 0) === d;
export function validarAfastamento(st: Estado, hoje: string, a: { mat: string; inicio: string; retorno?: string; id?: string; exigeRetorno?: boolean }): string | null {
  const c = colab(st, a.mat);
  if (!c) return "Colaborador não encontrado.";
  if (!dataValida(a.inicio)) return "Informe a data de início.";
  if (a.inicio > hoje) return "O início não pode ser uma data futura.";
  if (c.admissao && a.inicio < c.admissao) return `Início anterior à admissão (${fmtL(c.admissao)}).`;
  if (a.exigeRetorno && !a.retorno) return "Informe a data de retorno (primeiro dia de volta).";
  if (a.retorno && !dataValida(a.retorno)) return "Data de retorno inválida.";
  if (a.retorno && a.retorno <= a.inicio) return "O retorno precisa ser depois do início.";
  const sob = st.afastamentos.find((x) => x.ativo && x.mat === a.mat && x.id !== a.id && (!a.retorno || x.ini < a.retorno) && (!x.retorno || a.inicio < x.retorno));
  return sob ? `Já existe afastamento desde ${fmtL(sob.ini)}${sob.retorno ? ` com retorno em ${fmtL(sob.retorno)}` : ", ainda em aberto"}.` : null;
}

/** Dias até o desligamento que ainda não foram enviados (inclui devolvidos e reabertos). Vazio: já pode sair do lote. */
export function diasParaSair(st: Estado, c: Colaborador): string[] {
  const L = c.desligado ? lote(st, c.lote) : undefined;
  if (!c.desligado || !L?.fiscal) return [];
  const [ano, mes, dia] = c.desligado.split("-").map(Number) as [number, number, number];
  let ini = new Date(Date.UTC(ano, dia > 20 ? mes - 1 : mes - 2, 21)).toISOString().slice(0, 10);
  for (const e of Object.values(st.est)) if (e.lote === L.id && e.data < ini) ini = e.data;
  if (c.admissao && c.admissao > ini) ini = c.admissao;
  return diasEntre(ini, c.desligado).filter((d) => {
    const l = loteEm(c, d);
    if (!l) return false;
    const e = est(st, l, d);
    return !e || EDITAVEL.includes(e.status);
  });
}

export const subsVigentes = (st: Estado, data: string) => st.subs.filter((s) => s.ativo && data >= s.ini && data <= s.fim);
export function coordResp(st: Estado, L?: Lote) {
  const u = L?.coord ? usuario(st, L.coord) : undefined;
  return u && u.ativo && u.perfil === "SUPERVISOR" ? u.mat : null;
}
export function lotesFiscal(st: Estado, u: Usuario, hoje: string) {
  const tit = subsVigentes(st, hoje).filter((s) => s.subst === u.mat).map((s) => s.titular);
  return st.lotes.filter((l) => l.fiscal === u.mat || tit.includes(l.fiscal));
}
export function lotesEnc(st: Estado, u: Usuario, hoje: string) {
  if (u.perfil === "RH") return [...st.lotes];
  const tit = subsVigentes(st, hoje).filter((s) => s.subst === u.mat).map((s) => s.titular);
  return st.lotes.filter((l) => (l.enc ? l.enc === u.mat || tit.includes(l.enc) : u.perfil === "SUPERVISOR" && coordResp(st, l) === u.mat));
}
export const lotesCoordResp = (st: Estado, u: Usuario) => (u.perfil === "SUPERVISOR" ? st.lotes.filter((L) => !L.enc && coordResp(st, L) === u.mat) : []);
export const consultaGer = (u: Usuario) => u.perfil === "SUPERVISOR" || u.perfil === "GERENCIA";
export function encarregadosDe(st: Estado, L: Lote, hoje: string) {
  if (!L.enc) {
    const cr = coordResp(st, L);
    return cr ? [cr] : [];
  }
  return [L.enc, ...subsVigentes(st, hoje).filter((s) => s.titular === L.enc).map((s) => s.subst)];
}
export const fiscaisDe = (st: Estado, L: Lote, hoje: string) => [L.fiscal, ...subsVigentes(st, hoje).filter((s) => s.titular === L.fiscal).map((s) => s.subst)];
/** O que impede trocar o perfil de um usuário (evita lote sem responsável e sistema sem RH). Vazio: pode trocar. */
export function impedimentoPerfil(st: Estado, editor: Usuario, alvo: Usuario, hoje: string): string {
  if (alvo.mat === editor.mat) return "Você não pode alterar o seu próprio perfil.";
  if (alvo.ativo && alvo.perfil === "RH" && !rhs(st).some((m) => m !== alvo.mat)) return "É o único acesso de RH ativo.";
  const lotes = st.lotes.filter((l) => [l.fiscal, l.enc, l.coord].includes(alvo.mat) && (!l.dir || st.colab.some((c) => c.lote === l.id && c.ativo))).map((l) => l.id);
  if (lotes.length) return `Responde pelo(s) lote(s) ${lotes.join(", ")}. Defina outro responsável antes de alterar o perfil.`;
  if (st.subs.some((s) => s.ativo && s.fim >= hoje && (s.titular === alvo.mat || s.subst === alvo.mat))) return "Está em uma substituição vigente ou agendada. Encerre a substituição antes de alterar o perfil.";
  return "";
}
export const rhs = (st: Estado) => st.usuarios.filter((u) => u.perfil === "RH" && u.ativo).map((u) => u.mat);

export const est = (st: Estado, l: string, d: string): Estatistica | undefined => st.est[chaveDia(l, d)];
export function statusDia(st: Estado, l: string, d: string, hoje: string): string {
  const e = est(st, l, d);
  if (e) return e.status;
  // Grupo direcionado ao Coordenador só cobra os dias em que há alguém nele.
  return d > hoje || (lote(st, l)?.dir && !colabsDia(st, l, d).length) ? "FUTURO" : "PENDENTE";
}
export const podeFiscalEditar = (st: Estado, u: Usuario, L: Lote, d: string, hoje: string) =>
  d <= hoje && lotesFiscal(st, u, hoje).some((l) => l.id === L.id) && [...EDITAVEL, "PENDENTE"].includes(statusDia(st, L.id, d, hoje));
export function podeEncDecidir(st: Estado, u: Usuario, e: Estatistica, hoje: string) {
  if (!["ENVIADA", "DEVOLVIDA_RH"].includes(e.status)) return false;
  if (u.perfil === "RH" || !lotesEnc(st, u, hoje).some((l) => l.id === e.lote)) return false;
  return e.enviadoPor !== u.mat; // sem autoaprovação
}

export const bloqueioEnvio = (st: Estado, L: Lote) =>
  !L.enc && !coordResp(st, L)
    ? "O lote não tem encarregado e não há Coordenador responsável válido definido. O RH precisa definir o Coordenador responsável do lote antes do envio."
    : null;

export function situacaoLote(st: Estado, L: Lote): [Tom, string, string] {
  if (!coordResp(st, L))
    return ["bad", "Bloqueado", L.enc ? "Sem Coordenador responsável válido: envio de reembolsos bloqueado (a estatística segue ao encarregado)." : "Sem encarregado e sem Coordenador responsável válido: envio da estatística e dos reembolsos bloqueado."];
  if (L.dir) return ["info", "Direcionado", "O próprio Coordenador preenche e envia direto ao RH."];
  if (!L.enc) return ["alerta", "Atenção", "Sem encarregado: a estatística segue ao Coordenador responsável, que também solicita os reembolsos."];
  return ["ok", "OK", "Estatística ao encarregado; reembolsos ao Coordenador responsável."];
}

export function inicioSuspensao(st: Estado, mat: string, data: string, itens: Itens): string | null {
  const cur = itens[mat];
  if (!cur || cur.c !== "SU" || cur.j) return null;
  const c = colab(st, mat);
  if (!c) return null;
  let d = addDias(data, -1);
  for (let g = 0; g < 60; g++, d = addDias(d, -1)) {
    const x = est(st, loteEm(c, d), d)?.itens[mat];
    if (!x || x.c !== "SU") return null;
    if (x.j) return d;
  }
  return null;
}

/** Pendências que impedem o envio do dia. */
export function problemas(st: Estado, L: Lote, data: string, itens: Itens) {
  const erros: Record<string, string> = {};
  for (const c of colabsDia(st, L.id, data)) {
    const it = itens[c.mat];
    if (codigoFixo(st, c, data, it)) continue;
    if (!it?.c) {
      erros[c.mat] = "Escolha a situação.";
      continue;
    }
    const cd = codigo(st, it.c);
    if (!cd || !cd.ativo) {
      erros[c.mat] = "Situação inativa no catálogo. Escolha outra.";
      continue;
    }
    if (it.c === "FE") {
      erros[c.mat] = "Férias só podem ser lançadas para quem tem férias cadastradas pelo RH.";
      continue;
    }
    if (!lancavel(cd)) {
      erros[c.mat] = it.c === "NA" ? "NA não é mais usado. Escolha a situação do dia." : `${it.c} só vale quando informado pelo RH no cadastro. Escolha a situação do dia ou peça a atualização ao RH.`;
      continue;
    }
    const falta: string[] = [];
    if (cd.horario && !it.h) falta.push("o horário de chegada");
    if (cd.motivo && !(it.j ?? "").trim() && !(cd.seq && inicioSuspensao(st, c.mat, data, itens))) falta.push(it.c === "LT" ? "a justificativa" : "o motivo");
    if (falta.length) erros[c.mat] = `Informe ${falta.join(" e ")} (${it.c}).${it.c === "FJ" ? ` ${TXT_FJ}` : ""}`;
  }
  return erros;
}

export const MEDIDAS: Record<number, string> = { 1: "Advertência verbal", 2: "Advertência por escrito", 3: "Suspensão de 1 dia", 4: "Suspensão de 3 dias", 5: "Suspensão de 5 dias" };
const TXT = {
  FOLGA: ["Alerta — Trabalho em dia de folga", "O colaborador possui folga prevista para esta data.\nCaso tenha trabalhado, deverá ser garantida a folga compensatória dentro da mesma semana. Se não houver compensação, o dia deverá ser encaminhado para análise do RH quanto ao pagamento correspondente, conforme as regras aplicáveis.\nConfirme se o lançamento está correto."],
  FALTA: ["Orientação para aplicação de medidas disciplinares", "Em caso de faltas injustificadas, deverá ser observada a seguinte sequência de medidas disciplinares:\n• 1ª ocorrência: Advertência verbal;\n• 2ª ocorrência: Advertência por escrito;\n• 3ª ocorrência: Suspensão de 1 dia;\n• 4ª ocorrência: Suspensão de 3 dias;\n• 5ª ocorrência: Suspensão de 5 dias.\nTodas as ocorrências deverão ser comunicadas ao RH para análise e formalização da medida cabível."],
  FERIADO: ["ALERTA — TRABALHO EM FERIADO", "O colaborador trabalhou em um feriado.\nDeverá ser concedida folga compensatória na mesma semana. Caso não seja concedida, o dia deverá ser encaminhado ao RH para análise do pagamento com adicional de 100%, conforme as regras aplicáveis."],
  CONSEC: ["Alerta — Ausências consecutivas", "Informamos que, devido às três faltas consecutivas e injustificadas, está sendo iniciado o procedimento de apuração de possível abandono de emprego.\nO caso será encaminhado ao RH para acompanhamento e análise."],
  CONSEC_RH: ["Alerta ao RH — Faltas consecutivas", "Identificada a ocorrência de três faltas consecutivas e injustificadas, o RH deverá iniciar o procedimento de acompanhamento do colaborador, realizando contato para solicitação de justificativa e regularização da situação.\nCaso não haja retorno, deverão ser adotadas as medidas cabíveis, com registro das tentativas de contato e acompanhamento do caso, conforme os procedimentos internos e a legislação trabalhista."],
} as const;
export const TEXTO_CONSEC_RH = TXT.CONSEC_RH;
const TXT_FOLGA_P = "O colaborador possui folga prevista para esta data. Caso tenha trabalhado, deverá ser garantida a folga compensatória dentro da mesma semana. Caso o colaborador não receba a folga compensatória na mesma semana, as horas trabalhadas serão pagas com adicional de 100%.";

export const ehFalta = (c?: string) => c === "F" || c === "FI";
export const folgaPrevista = (c: Colaborador | undefined, iso: string) => !!c?.folga?.includes(diaSemana(iso));
export function txtFolga(c?: Colaborador) {
  const n = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
  return c?.folga?.length ? [...c.folga].sort((a, b) => (a || 7) - (b || 7)).map((d) => n[d]).join(" e ") : "—";
}

/** Lançamentos por colaborador e dia. */
const indices = new WeakMap<object, Record<string, Record<string, string>>>();
export const limparIndice = (st: Estado) => void indices.delete(st.est);
function indice(st: Estado) {
  let i = indices.get(st.est);
  if (i) return i;
  i = {};
  for (const e of Object.values(st.est)) for (const [m, it] of Object.entries(e.itens)) if (it?.c) (i[m] ??= {})[e.data] = it.c;
  indices.set(st.est, i);
  return i;
}
const itemDe = (st: Estado, mat: string, iso: string) => indice(st)[mat]?.[iso] ?? "";
function faltas12m(st: Estado, mat: string, iso: string) {
  const ini = addDias(iso, -364);
  const x = indice(st)[mat] ?? {};
  return Object.keys(x).filter((d) => ehFalta(x[d]) && d >= ini && d <= iso).sort();
}
/** Sequência de faltas terminando no dia: folga prevista, FO e feriado sem lançamento não contam nem interrompem. */
export function seqFaltas(st: Estado, mat: string, iso: string, codHoje?: string) {
  if (!ehFalta(codHoje ?? itemDe(st, mat, iso))) return { n: 0, datas: [] as string[] };
  const datas = [iso];
  const c = colab(st, mat);
  let x = addDias(iso, -1);
  for (let g = 0; g < 60; g++, x = addDias(x, -1)) {
    const k = itemDe(st, mat, x);
    if (ehFalta(k)) datas.unshift(x);
    else if (!(k === "FO" || (!k && (folgaPrevista(c, x) || feriado(st, x))))) break;
  }
  return { n: datas.length, datas };
}

export type Alerta = { tipo: "FOLGA" | "FALTA" | "FERIADO" | "CONSEC"; titulo: string; texto: string; linha: string; datas?: string[]; mat?: string; nome?: string };
export const ROT_ALERTA: Record<Alerta["tipo"], string> = { FOLGA: "Folga trabalhada", FALTA: "Falta (orientação disciplinar)", FERIADO: "Trabalho em feriado", CONSEC: "Ausências consecutivas" };

/** Alertas orientam e ficam registrados; nunca bloqueiam o lançamento. */
export function alertasColab(st: Estado, mat: string, iso: string, cod?: string): Alerta[] {
  const r: Alerta[] = [];
  if (!cod) return r;
  const c = colab(st, mat);
  if (cod === "P" && folgaPrevista(c, iso)) r.push({ tipo: "FOLGA", titulo: TXT.FOLGA[0], texto: TXT_FOLGA_P, linha: TXT_FOLGA_P });
  else if (cod !== "FO" && cod !== "FE" && !CODIGOS_RH.includes(cod) && folgaPrevista(c, iso))
    r.push({ tipo: "FOLGA", titulo: TXT.FOLGA[0], texto: TXT.FOLGA[1], linha: `Folga prevista na escala (${txtFolga(c)}). O colaborador deverá receber folga compensatória dentro da mesma semana.` });
  if (ehFalta(cod)) {
    const fs = faltas12m(st, mat, iso);
    if (!fs.includes(iso)) fs.push(iso);
    const n = fs.length;
    r.push({ tipo: "FALTA", titulo: TXT.FALTA[0], texto: TXT.FALTA[1], linha: `Esta é a ${n}ª falta injustificada do colaborador nos últimos 12 meses — medida de referência: ${MEDIDAS[Math.min(n, 5)]}${n > 5 ? " (5ª ou mais)" : ""}. O sistema apenas orienta: nenhuma medida é aplicada automaticamente.` });
    const sq = seqFaltas(st, mat, iso, cod);
    if (sq.n === 3) r.push({ tipo: "CONSEC", titulo: TXT.CONSEC[0], texto: TXT.CONSEC[1], datas: sq.datas, linha: `Faltas em ${sq.datas.map(fmt).join(", ")}.` });
  }
  const f = feriado(st, iso);
  if ((cod === "P" || cod === "LT") && f) r.push({ tipo: "FERIADO", titulo: TXT.FERIADO[0], texto: TXT.FERIADO[1], linha: `Feriado: ${f.nome}. Conceder folga compensatória na mesma semana ou pagar o dia com adicional de 100% (análise do RH).` });
  return r;
}
export function alertasDia(st: Estado, loteId: string, iso: string, itens: Itens = est(st, loteId, iso)?.itens ?? {}) {
  const r: Alerta[] = [];
  for (const c of pessoasPeriodo(st, loteId, [iso])) {
    const it = itens[c.mat];
    if (it?.c) for (const a of alertasColab(st, c.mat, iso, it.c)) r.push({ ...a, mat: c.mat, nome: c.nome });
  }
  return r;
}

export type Caso = { key: string; mat: string; nome: string; lote: string; datas: string[]; d3: string };
export function casosConsecutivos(st: Estado): Caso[] {
  const r: Caso[] = [];
  const ix = indice(st);
  for (const m of Object.keys(ix))
    for (const d of Object.keys(ix[m]!).sort()) {
      if (!ehFalta(ix[m]![d])) continue;
      const sq = seqFaltas(st, m, d);
      if (sq.n === 3) {
        const c = colab(st, m);
        r.push({ key: `${m}|${sq.datas[0]}`, mat: m, nome: c?.nome ?? "", lote: c?.lote ?? "", datas: sq.datas, d3: d });
      }
    }
  return r.sort((a, b) => b.d3.localeCompare(a.d3));
}
export const fichaDe = (st: Estado, key: string) => st.acomp[key] ?? { status: "ABERTO" as const, eventos: [] };
/** Fichas finalizadas antes de existir o campo guardam o motivo no texto do encerramento. */
export const motivoFinalDe = (f: Ficha) => f.motivoFinal ?? f.eventos.filter((e) => e.tipo === "Encerramento").at(-1)?.texto.split(" · ")[0] ?? "";
export const emAbandono = (st: Estado, mat: string) => casosConsecutivos(st).find((c) => c.mat === mat && fichaDe(st, c.key).status !== "FINALIZADO");

export const diasComp = (compId: string, hoje: string) => {
  const c = competencias(hoje).find((x) => x.id === compId);
  return c ? diasEntre(c.ini, c.fim) : [];
};

export function resumoDias(st: Estado, L: Lote, compId: string, hoje: string) {
  const r = { total: 0, enviados: 0, pend: 0, rasc: 0, dev: 0, aguardEnc: 0, aguardRH: 0, final: 0 };
  for (const d of diasComp(compId, hoje)) {
    if (d > hoje) continue;
    r.total++;
    const s = statusDia(st, L.id, d, hoje);
    if (s === "PENDENTE") r.pend++;
    else if (s === "RASCUNHO" || s === "REABERTA") r.rasc++;
    else if (s === "DEVOLVIDA_FISCAL" || s === "DEVOLVIDA_RH") r.dev++;
    if (s === "ENVIADA" || s === "DEVOLVIDA_RH") r.aguardEnc++;
    if (s === "AGUARDANDO_RH") r.aguardRH++;
    if (s === "FINALIZADA") r.final++;
    if (["ENVIADA", "AGUARDANDO_RH", "FINALIZADA", "DEVOLVIDA_RH"].includes(s)) r.enviados++;
  }
  return r;
}

export function presencaPorLote(st: Estado, compId: string, hoje: string, loteF?: string) {
  const dias = diasComp(compId, hoje);
  return st.lotes.filter((L) => !loteF || L.id === loteF).map((L) => {
    let p = 0;
    let t = 0;
    for (const d of dias)
      for (const it of Object.values(est(st, L.id, d)?.itens ?? {})) {
        if (!it.c || it.c === "FE" || it.c === "FO") continue;
        t++;
        if (it.c === "P" || it.c === "LT") p++;
      }
    return { lote: L.id, pct: t ? (p * 100) / t : 0 };
  });
}

/** Férias, afastamentos e atestados cadastrados preenchem o dia sozinhos. */
export function aplicarAusenciasCadastradas(st: Estado, loteId: string, data: string, itens: Itens) {
  for (const c of colabsDia(st, loteId, data)) {
    const fixo = codigoFixo(st, c, data, itens[c.mat]);
    if (fixo) itens[c.mat] = { c: fixo.cod };
    else if (atestadoDe(st, c.mat, data) && !itens[c.mat]?.c) itens[c.mat] = { c: "AT" };
  }
  return itens;
}

export const normBusca = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/\s+/g, " ").trim();
/** Só números: matrícula pelo início. Texto: todas as palavras no nome, sem acento. */
export function buscaCasa(mat: string, nome: string, q: string) {
  const n = normBusca(q);
  if (!n) return true;
  if (/^\d+$/.test(n)) return mat.startsWith(n);
  const alvo = normBusca(nome);
  return n.split(" ").every((p) => alvo.includes(p) || mat === p);
}

export type ItemNav = { id: string; rotulo: string };
const n = (id: string, rotulo: string): ItemNav => ({ id, rotulo });
export function navItens(st: Estado, u: Usuario, hoje: string): ItemNav[] {
  let r: ItemNav[] = [];
  if (u.perfil === "RH")
    r = [n("r-painel", "Início"), n("r-mes", "Mês"), n("r-aprovar", "Aprovações"), n("r-acomp", "Acompanhamentos"), n("r-reemb", "Reembolsos"), n("r-cartao", "Cartão de ponto"), n("r-exper", "Vencimento de experiência"), n("r-fopag", "Relatório FOPAG"), n("r-hist", "Histórico de lotes"), n("r-direc", "Direcionar ao Coordenador"), n("r-colab", "Colaboradores"), n("r-lotes", "Lotes e equipes"), n("r-usuarios", "Usuários"), n("r-ferias", "Férias"), n("r-afast", "Afastamentos"), n("r-feriados", "Feriados"), n("r-subs", "Substitutos"), n("r-ocorr", "Ocorrências"), n("r-import", "Importação"), n("r-relat", "Relatórios"), n("r-audit", "Auditoria"), n("r-config", "Configuração")];
  else if (consultaGer(u)) {
    r = [n("s-painel", "Início"), n("s-mes", "Mês"), n("s-analise", "Estatísticas"), n("s-acomp", "Ausências"), n("s-reemb", "Reembolsos"), n("s-colab", "Colaboradores"), n("s-relat", "Relatórios"), n("s-cartao", "Cartão de ponto"), n("s-exper", "Vencimento de experiência"), n("s-hist", "Histórico de lotes")];
    if (lotesFiscal(st, u, hoje).length) r.splice(1, 0, n("f-preencher", "Preencher"));
    if (lotesCoordResp(st, u).some((l) => !l.dir)) r.splice(1, 0, n("s-aprovar", "Sem encarregado"));
  } else {
    const fiscal = u.perfil === "FISCAL" || lotesFiscal(st, u, hoje).length > 0;
    if (fiscal) r = [n("f-painel", "Início"), n("f-preencher", "Preencher"), n("f-grade", "Mês"), n("f-equipe", "Minha equipe"), n("f-historico", "Histórico")];
    if (u.perfil === "ENCARREGADO" || lotesEnc(st, u, hoje).length)
      r.push(n("e-painel", u.perfil === "ENCARREGADO" ? "Início" : "Painel do encarregado"), n("e-mes", fiscal ? "Mês (encarregado)" : "Mês"), n("e-aprovar", "Aprovações"), n("e-reemb", "Reembolsos"), n("e-equipe", "Equipe"));
    // Decisão do RH (22/12/2026): o orientador não consulta o histórico, nem quando substitui um encarregado.
    if (u.perfil === "ENCARREGADO") r.push(n("e-hist", "Histórico de lotes"));
    const p = fiscal ? "f" : "e";
    r.push(n(`${p}-cartao`, "Cartão de ponto"), n(`${p}-exper`, "Vencimento de experiência"));
  }
  r.push(n("com", "Comunicados"));
  return r;
}
export function permitidaView(st: Estado, u: Usuario, v: string, hoje: string) {
  if (["notif", "com", "com-ver", "com-acomp"].includes(v)) return true;
  if (v === "com-novo" || v === "com-env") return u.perfil !== "FISCAL";
  if (v === "s-aprovar") return lotesCoordResp(st, u).length > 0;
  if (v.startsWith("s-")) return consultaGer(u);
  if (v.startsWith("r-")) return u.perfil === "RH";
  if (v === "e-conferir") return u.perfil !== "RH" && lotesEnc(st, u, hoje).length > 0;
  return navItens(st, u, hoje).some((x) => x.id === v);
}
