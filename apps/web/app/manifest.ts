import { APP_NOME } from "@limpebras/domain";
import type { MetadataRoute } from "next";

/* App instalável (PWA) para orientadores e encarregados: abre da tela inicial, em tela cheia, e funciona sem sinal. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: `${APP_NOME} · Limpebras`,
    short_name: APP_NOME,
    description: "Estatística diária das equipes da Limpebras: preenchimento, aprovação e conferência.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    lang: "pt-BR",
    dir: "ltr",
    background_color: "#0b2d6b",
    theme_color: "#0b2d6b",
    categories: ["business", "productivity"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Preencher o dia", short_name: "Preencher", url: "/#/f-preencher", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Aprovações", short_name: "Aprovações", url: "/#/e-aprovar", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
