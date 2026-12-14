"use client";

import { I18nProvider } from "react-aria-components";

export function Provedores({ children }: { children: React.ReactNode }) {
  return <I18nProvider locale="pt-BR">{children}</I18nProvider>;
}
