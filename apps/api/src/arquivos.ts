import { GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";

/** Anexos dos comunicados no Cloudflare R2 (API compatível com S3). */
export function armazenamento(env: NodeJS.ProcessEnv) {
  const { R2_ACCOUNT_ID: conta, R2_ACCESS_KEY_ID: id, R2_SECRET_ACCESS_KEY: segredo, R2_BUCKET: bucket } = env;
  if (!conta || !id || !segredo || !bucket) return null;
  const s3 = new S3Client({ region: "auto", endpoint: `https://${conta}.r2.cloudflarestorage.com`, credentials: { accessKeyId: id, secretAccessKey: segredo } });
  return {
    gravar: (chave: string, corpo: Uint8Array, tipo: string) => s3.send(new PutObjectCommand({ Bucket: bucket, Key: chave, Body: corpo, ContentType: tipo })),
    async ler(chave: string) {
      const r = await s3.send(new GetObjectCommand({ Bucket: bucket, Key: chave }));
      return Buffer.from(await r.Body!.transformToByteArray());
    },
  };
}
