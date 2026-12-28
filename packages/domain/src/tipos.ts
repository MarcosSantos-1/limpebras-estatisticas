export type Perfil = "RH" | "SUPERVISOR" | "GERENCIA" | "ENCARREGADO" | "FISCAL";

export type Usuario = { mat: string; nome: string; perfil: Perfil; ativo: boolean; ultimo?: string; /** Matrícula de quem este acesso espelha: vê o mesmo que a pessoa, sem poder gravar nada. */ espelho?: string };
export type Lote = { id: string; nome: string; unidade?: string; unidadeNome?: string; fiscal: string; enc: string; coord: string; /** Responsáveis por vigência; ausente = nunca mudou desde o início do histórico. */ resp?: Responsaveis[]; /** Grupo de pessoas direcionadas a um Coordenador, que preenche e envia direto ao RH. */ dir?: boolean };
/** `ini` vazio = situação de antes do histórico. */
export type Responsaveis = { ini: string; fiscal: string; enc: string; coord: string; por?: string; em?: string; motivo?: string };
export type Vinculo = { lote: string; ini: string; por?: string; em?: string; motivo?: string };
export type Colaborador = { mat: string; nome: string; cargo: string; lote: string; unidade?: string; ativo: boolean; folga?: number[]; escala?: string; situacao?: string; admissao?: string; /** Último dia de trabalho: depois dele não há preenchimento. */ desligado?: string; /** Lotes por vigência; ausente = sempre no lote atual. */ vinc?: Vinculo[] };
export type Ferias = { id: string; mat: string; ini: string; fim: string; por?: string; ativo: boolean; obs?: string };
export type Atestado = { id: string; mat: string; ini: string; fim: string; ativo: boolean; origem?: string };
export type Afastamento = { id: string; mat: string; ini: string; /** Primeiro dia de volta. */ retorno?: string | null; situacao?: string; cod?: "AF" | "SC" | "LIC"; por?: string; ativo: boolean };
export type Feriado = { data: string; nome: string; abr: string };
export type Substituicao = { id: string; titular: string; subst: string; ini: string; fim: string; motivo: string; por: string; ativo: boolean };
export type Codigo = { cod: string; nome: string; motivo: boolean; horario: boolean; ativo: boolean; cor: string; seq?: boolean; automatico?: boolean };

export type Item = { c: string; h?: string; j?: string; o?: "IMPORT_RH"; por?: string; em?: string; imp?: string };
export type Itens = Record<string, Item>;
export type StatusDia = "RASCUNHO" | "ENVIADA" | "DEVOLVIDA_FISCAL" | "AGUARDANDO_RH" | "DEVOLVIDA_RH" | "FINALIZADA" | "REABERTA";
export type Evento = { em: string; por: string; acao: string; para?: string; motivo?: string; det?: string };
export type Estatistica = { lote: string; data: string; status: StatusDia; itens: Itens; hist: Evento[]; salvo?: string | null; enviadoPor?: string; aprovEnc?: string | null; importRH?: string };

export type StatusReemb = "ENVIADA" | "DEVOLVIDA" | "AGUARDANDO_RH" | "EM_ANALISE_RH" | "FINALIZADA";
export type Reembolso = { id: string; num: number; mat: string; lote: string; data: string; motivo: string; status: StatusReemb; enc: string; criado: string; hist: Evento[]; valor?: number | null; calcPor?: string | null; calcEm?: string | null };
export type Ficha = { status: "ABERTO" | "EM_ACOMPANHAMENTO" | "FINALIZADO"; eventos: { em: string; por: string; tipo: string; texto: string }[]; /** Motivo da finalização: todos os que consultam veem. Os eventos (contatos) são só do RH. */ motivoFinal?: string };

export type Anexo = { id: string; nome: string; ext: string; tipo: string; tam: number; sha?: string };
export type Comunicado = { id: string; num: number; titulo: string; texto: string; rem: string; remNome: string; remPerfil: Perfil; em: string; importante?: boolean; anexos: Anexo[]; dest: { mat: string; perfil: Perfil; lido: string | null }[]; /** Apagado por quem enviou, antes de qualquer leitura: some para todos e o registro fica guardado. */ apagado?: string };

export type SituacaoCartao = "PENDENTE" | "ENTREGUE" | "REFAZER" | "ASSINATURA" | "REGULARIZADO";
/** Cartão de ponto manual do mês. Nome, cargo, escala e lote são os da competência. */
export type Cartao = { id: string; comp: string; mat: string; nome: string; cargo: string; escala: string; lote: string; sit: SituacaoCartao; fora?: boolean; entregue?: { em: string; por: string; origem: "MANUAL" | "PLANILHA" }; pend?: string; hist: Evento[] };

export type ImportacaoRH = { id: string; em: string; por: string; arquivo: string; formato: string; ini: string; fim: string; lotes: string[]; n: number; ignorados: number; enviados: string[]; rascunho: string[] };
export type Config = { devolucaoRH: "FISCAL" | "ENCARREGADO"; etapaEspecial: boolean; tentativas1: number; tentativas2: number; feriadosAuto?: number[] };

export type Notificacao = { id: string; para: string; em: string; txt: string; key?: string | null; lida: boolean };
export type Auditoria = { id: string; em: string; por: string; acao: string; ent: string; antes: string; depois: string; just: string };

export type Estado = {
  usuarios: Usuario[];
  lotes: Lote[];
  colab: Colaborador[];
  ferias: Ferias[];
  atestados: Atestado[];
  afastamentos: Afastamento[];
  feriados: Feriado[];
  subs: Substituicao[];
  codigos: Codigo[];
  est: Record<string, Estatistica>;
  reemb: Reembolso[];
  acomp: Record<string, Ficha>;
  avisados: Record<string, boolean>;
  com: Comunicado[];
  cartoes: Record<string, Cartao>;
  impRH: ImportacaoRH[];
  config: Config;
  notif: Notificacao[];
  audit: Auditoria[];
};

export const estadoVazio = (): Estado => ({
  usuarios: [], lotes: [], colab: [], ferias: [], atestados: [], afastamentos: [], feriados: [], subs: [], codigos: [],
  est: {}, reemb: [], acomp: {}, avisados: {}, com: [], cartoes: {}, impRH: [],
  config: { devolucaoRH: "FISCAL", etapaEspecial: false, tentativas1: 3, tentativas2: 5 },
  notif: [], audit: [],
});
