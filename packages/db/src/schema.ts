import { boolean, index, integer, jsonb, pgTable, primaryKey, text, timestamp, uuid } from "drizzle-orm/pg-core";

/** Cadastros e movimentos do sistema: um documento por registro, separado por coleção. */
export const registros = pgTable(
  "registros",
  {
    colecao: text("colecao").notNull(),
    id: text("id").notNull(),
    dados: jsonb("dados").notNull(),
    atualizadoEm: timestamp("atualizado_em", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.colecao, t.id] })],
);

export const auditoria = pgTable(
  "auditoria",
  {
    id: text("id").primaryKey(),
    em: text("em").notNull(),
    por: text("por").notNull(),
    acao: text("acao").notNull(),
    ent: text("ent").notNull(),
    antes: text("antes").notNull().default(""),
    depois: text("depois").notNull().default(""),
    just: text("just").notNull().default(""),
    criadoEm: timestamp("criado_em", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("auditoria_criado").on(t.criadoEm)],
);

export const notificacoes = pgTable(
  "notificacoes",
  {
    id: text("id").primaryKey(),
    para: text("para").notNull(),
    em: text("em").notNull(),
    txt: text("txt").notNull(),
    key: text("key"),
    lida: boolean("lida").notNull().default(false),
    criadoEm: timestamp("criado_em", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("notificacoes_para").on(t.para, t.criadoEm)],
);

/** Senhas e códigos ficam fora do estado que vai para o aparelho. */
export const credenciais = pgTable("credenciais", {
  mat: text("mat").primaryKey(),
  senha: text("senha"),
  codigo: text("codigo"),
  /** Código de ativação cifrado, só até a pessoa criar a senha: permite ao RH rever o código sem gerar outro. */
  codigoVisivel: text("codigo_visivel"),
  tentativas: integer("tentativas").notNull().default(0),
  bloqueadoAte: timestamp("bloqueado_ate", { withTimezone: true }),
});

export const sessoes = pgTable("sessoes", {
  token: text("token").primaryKey(),
  mat: text("mat").notNull(),
  expira: timestamp("expira", { withTimezone: true }).notNull(),
});

/** Envios já processados: reenviar depois de uma queda de sinal não repete a ação. */
export const acoesAplicadas = pgTable("acoes_aplicadas", {
  id: uuid("id").primaryKey(),
  mat: text("mat").notNull(),
  resultado: jsonb("resultado").notNull(),
  criadoEm: timestamp("criado_em", { withTimezone: true }).notNull().defaultNow(),
});

export const anexos = pgTable("anexos", {
  id: text("id").primaryKey(),
  nome: text("nome").notNull(),
  ext: text("ext").notNull(),
  tipo: text("tipo").notNull(),
  tam: integer("tam").notNull(),
  sha: text("sha").notNull(),
  enviadoPor: text("enviado_por").notNull(),
  criadoEm: timestamp("criado_em", { withTimezone: true }).notNull().defaultNow(),
});

/** Aparelhos que aceitaram receber avisos (Web Push). Um aparelho pertence a uma matrícula por vez. */
export const assinaturasPush = pgTable(
  "assinaturas_push",
  {
    endpoint: text("endpoint").primaryKey(),
    mat: text("mat").notNull(),
    p256dh: text("p256dh").notNull(),
    auth: text("auth").notNull(),
    agente: text("agente").notNull().default(""),
    criadoEm: timestamp("criado_em", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("assinaturas_push_mat").on(t.mat)],
);
