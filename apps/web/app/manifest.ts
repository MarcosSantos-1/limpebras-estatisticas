import { APP_NOME } from "@limpebras/domain";
import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: `${APP_NOME} · Limpebras`,
    short_name: APP_NOME,
    start_url: "/",
    display: "standalone",
    lang: "pt-BR",
    background_color: "#001b52",
    theme_color: "#001b52",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
