import { createHash, randomBytes, randomInt, scrypt, timingSafeEqual } from "node:crypto";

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
export const sha256 = (v: string | Uint8Array) => createHash("sha256").update(v).digest("hex");

/** Código de ativação: ATV-XXXX-XXXX, sem caracteres ambíguos. */
export function novoCodigo() {
  const a = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bloco = () => Array.from({ length: 4 }, () => a[randomInt(a.length)]).join("");
  return `ATV-${bloco()}-${bloco()}`;
}
