import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as schema from "./schema.ts";

export * from "./schema.ts";
export * from "./estado.ts";
export * from "./senhas.ts";

export function criarBanco(url: string) {
  // Servidor de longa duração: node-postgres com pool, na URL pooled do Neon.
  const pool = new pg.Pool({ connectionString: url.replace("sslmode=require", "sslmode=verify-full"), max: 5, idleTimeoutMillis: 30_000 });
  pool.on("error", (erro) => console.error("conexão ociosa encerrada:", erro.message));
  return { db: drizzle(pool, { schema }), pool };
}
export type Banco = ReturnType<typeof criarBanco>["db"];
