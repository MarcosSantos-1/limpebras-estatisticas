"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { useSyncExternalStore } from "react";

export type Tema = "auto" | "claro" | "escuro";
const CHAVE = "estatistica-tema";
const ouvintes = new Set<() => void>();

const ler = (): Tema => {
  const t = typeof localStorage === "undefined" ? null : localStorage.getItem(CHAVE);
  return t === "claro" || t === "escuro" ? t : "auto";
};

/** Grava a escolha e aplica no <html>. "auto" segue o aparelho. */
export function definirTema(t: Tema) {
  if (t === "auto") localStorage.removeItem(CHAVE);
  else localStorage.setItem(CHAVE, t);
  aplicar();
  ouvintes.forEach((f) => f());
}
function aplicar() {
  const t = ler();
  const d = document.documentElement;
  if (t === "auto") delete d.dataset.tema;
  else d.dataset.tema = t;
  d.classList.toggle("dark", t === "escuro" || (t === "auto" && matchMedia("(prefers-color-scheme: dark)").matches));
}
if (typeof window !== "undefined") matchMedia("(prefers-color-scheme: dark)").addEventListener("change", aplicar);

export const useTema = () =>
  useSyncExternalStore(
    (f) => (ouvintes.add(f), () => void ouvintes.delete(f)),
    ler,
    () => "auto" as Tema,
  );

const OPCOES: { id: Tema; rotulo: string; Icone: typeof Sun }[] = [
  { id: "auto", rotulo: "Automático", Icone: Monitor },
  { id: "claro", rotulo: "Claro", Icone: Sun },
  { id: "escuro", rotulo: "Escuro", Icone: Moon },
];

/** Controle de três posições: Automático, Claro e Escuro. */
export function SeletorTema({ escuro = false }: { escuro?: boolean }) {
  const tema = useTema();
  return (
    <div className={`seg seg-tema ${escuro ? "escuro" : ""}`} role="radiogroup" aria-label="Aparência do site">
      {OPCOES.map(({ id, rotulo, Icone }) => (
        <button key={id} type="button" role="radio" aria-checked={tema === id} className={tema === id ? "ativo" : ""} onClick={() => definirTema(id)} title={rotulo}>
          <Icone size={15} aria-hidden /> <span>{rotulo}</span>
        </button>
      ))}
    </div>
  );
}
