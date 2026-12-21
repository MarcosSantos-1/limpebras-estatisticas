import { createCipheriv, createDecipheriv, createHash, randomBytes, randomInt, scrypt, timingSafeEqual } from "node:crypto";

const derivar = (senha: string, sal: Buffer) => new Promise<Buffer>((ok, falha) => scrypt(senha, sal, 32, (e, k) => (e ? falha(e) : ok(k))));

export async function gerarHash(senha: string) {
  const sal = randomBytes(16);
  return `${sal.toString("base64")}:${(await derivar(senha, sal)).toString("base64")}`;
}
export async function conferirHash(senha: string, guardado: string) {
  const [sal, hash] = guardado.split(":");
  if (!sal || !hash) return false;
  const a = await derivar(senha, Buffer.from(sal, "base64"));
  const b = Buffer.from(hash, "base64");
  return a.length === b.length && timingSafeEqual(a, b);
}
/** Cifra curta (AES-256-GCM) para guardar o código de ativação até o primeiro acesso. */
export function cifrar(texto: string, segredo: string) {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", createHash("sha256").update(segredo).digest(), iv);
  const dados = Buffer.concat([c.update(texto, "utf8"), c.final()]);
  return [iv, c.getAuthTag(), dados].map((b) => b.toString("base64")).join(":");
}
export function decifrar(guardado: string, segredo: string) {
  try {
    const [iv, tag, dados] = guardado.split(":").map((p) => Buffer.from(p, "base64"));
    const d = createDecipheriv("aes-256-gcm", createHash("sha256").update(segredo).digest(), iv!);
    d.setAuthTag(tag!);
    return Buffer.concat([d.update(dados!), d.final()]).toString("utf8");
  } catch {
    return null;
  }
}
/** Aceita o código com ou sem hífens, com ou sem "ATV", em qualquer caixa. */
export function normalizarCodigo(digitado: string) {
  let c = digitado.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (c.length === 11 && c.startsWith("ATV")) c = c.slice(3);
  return c.length === 8 ? `ATV-${c.slice(0, 4)}-${c.slice(4)}` : digitado.trim().toUpperCase();
}
export const sha256 = (v: string | Uint8Array) => createHash("sha256").update(v).digest("hex");

/** Código de ativação: ATV-XXXX-XXXX, sem caracteres ambíguos. */
export function novoCodigo() {
  const a = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bloco = () => Array.from({ length: 4 }, () => a[randomInt(a.length)]).join("");
  return `ATV-${bloco()}-${bloco()}`;
}
