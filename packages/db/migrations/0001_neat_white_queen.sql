CREATE TABLE "assinaturas_push" (
	"endpoint" text PRIMARY KEY NOT NULL,
	"mat" text NOT NULL,
	"p256dh" text NOT NULL,
	"auth" text NOT NULL,
	"agente" text DEFAULT '' NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "assinaturas_push_mat" ON "assinaturas_push" USING btree ("mat");