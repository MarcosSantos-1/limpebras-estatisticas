import sharp from "sharp";

const origem = new URL("../../../assets/appLogo.png", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const saida = (nome) => new URL(`../${nome}`, import.meta.url);
const { fileURLToPath } = await import("node:url");
const entrada = decodeURIComponent(origem);

for (const [nome, lado] of [
  ["public/icons/icon-192.png", 192],
  ["public/icons/icon-512.png", 512],
  ["app/icon.png", 64],
  ["app/apple-icon.png", 180],
]) {
  await sharp(entrada).resize(lado, lado).png({ quality: 90 }).toFile(fileURLToPath(saida(nome)));
}
