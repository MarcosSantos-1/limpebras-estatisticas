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

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>
        <Provedores>{children}</Provedores>
      </body>
    </html>
  );
}
