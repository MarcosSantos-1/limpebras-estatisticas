import { APP_NOME } from "@limpebras/domain";
import type { Metadata, Viewport } from "next";
import { Provedores } from "@/components/provedores";
import "./globals.css";

export const metadata: Metadata = {
  title: `${APP_NOME} · Limpebras`,
  description: "Controle diário das equipes da Limpebras",
  robots: { index: false, follow: false },
  appleWebApp: { capable: true, title: APP_NOME, statusBarStyle: "black-translucent" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#0b2d6b" };

/** Aplica o tema salvo antes da primeira pintura, para a tela não piscar. */
const SCRIPT_TEMA = `try{var t=localStorage.getItem("estatistica-tema"),d=document.documentElement;if(t==="claro"||t==="escuro")d.dataset.tema=t;d.classList.toggle("dark",t==="escuro"||(t!=="claro"&&matchMedia("(prefers-color-scheme: dark)").matches))}catch(e){}`;

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: SCRIPT_TEMA }} />
      </head>
      <body>
        <Provedores>{children}</Provedores>
      </body>
    </html>
  );
}
