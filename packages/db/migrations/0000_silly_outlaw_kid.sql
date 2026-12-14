CREATE TABLE "acoes_aplicadas" (
	"id" uuid PRIMARY KEY NOT NULL,
	"mat" text NOT NULL,
	"resultado" jsonb NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "anexos" (
	"id" text PRIMARY KEY NOT NULL,
	"nome" text NOT NULL,
	"ext" text NOT NULL,
	"tipo" text NOT NULL,
	"tam" integer NOT NULL,
	"sha" text NOT NULL,
	"enviado_por" text NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "auditoria" (
	"id" text PRIMARY KEY NOT NULL,
	"em" text NOT NULL,
	"por" text NOT NULL,
	"acao" text NOT NULL,
	"ent" text NOT NULL,
	"antes" text DEFAULT '' NOT NULL,
	"depois" text DEFAULT '' NOT NULL,
	"just" text DEFAULT '' NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "credenciais" (
	"mat" text PRIMARY KEY NOT NULL,
	"senha" text,
	"codigo" text,
	"tentativas" integer DEFAULT 0 NOT NULL,
	"bloqueado_ate" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "notificacoes" (
	"id" text PRIMARY KEY NOT NULL,
	"para" text NOT NULL,
	"em" text NOT NULL,
	"txt" text NOT NULL,
	"key" text,
	"lida" boolean DEFAULT false NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "registros" (
	"colecao" text NOT NULL,
	"id" text NOT NULL,
	"dados" jsonb NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "registros_colecao_id_pk" PRIMARY KEY("colecao","id")
);
--> statement-breakpoint
CREATE TABLE "sessoes" (
	"token" text PRIMARY KEY NOT NULL,
	"mat" text NOT NULL,
	"expira" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE INDEX "auditoria_criado" ON "auditoria" USING btree ("criado_em");--> statement-breakpoint
CREATE INDEX "notificacoes_para" ON "notificacoes" USING btree ("para","criado_em");