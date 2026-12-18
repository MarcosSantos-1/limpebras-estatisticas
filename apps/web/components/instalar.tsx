"use client";

import { APP_NOME } from "@limpebras/domain";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui";

/* Convite para instalar o app na tela inicial do celular (orientadores e encarregados usam em campo).
   Android/Chrome oferece a instalação direta; no iPhone só existe o caminho pelo botão Compartilhar. */

type PedidoInstalacao = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
let guardado: PedidoInstalacao | null = null;
const ouvintes = new Set<() => void>();
if (typeof window !== "undefined") {
  addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    guardado = e as PedidoInstalacao;
    ouvintes.forEach((f) => f());
  });
  addEventListener("appinstalled", () => {
    guardado = null;
    localStorage.setItem("estatistica-instalado", "1");
    ouvintes.forEach((f) => f());
  });
}

const CHAVE = "estatistica-convite-instalar";

export function InstalarApp() {
  const [, render] = useState(0);
  const [mostrar, setMostrar] = useState(false);
  useEffect(() => {
    const f = () => render((n) => n + 1);
    ouvintes.add(f);
    const instalado = matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true || localStorage.getItem("estatistica-instalado") === "1";
    const celular = matchMedia("(max-width: 899px), (pointer: coarse)").matches;
    const adiado = Number(localStorage.getItem(CHAVE) ?? 0);
    setMostrar(!instalado && celular && Date.now() - adiado > 7 * 864e5);
    return () => void ouvintes.delete(f);
  }, []);
  if (!mostrar) return null;

  const iphone = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const adiar = () => {
    localStorage.setItem(CHAVE, String(Date.now()));
    setMostrar(false);
  };
  async function instalar() {
    if (!guardado) return;
    await guardado.prompt();
    const r = await guardado.userChoice;
    guardado = null;
    if (r.outcome === "accepted") setMostrar(false);
  }

  return (
    <div className="aviso info flex flex-col gap-2">
      <b>Instale o {APP_NOME} no celular</b>
      <p className="pequeno">Ele abre como um aplicativo, direto da tela inicial, e funciona sem sinal: o dia fica salvo no aparelho e é enviado quando a conexão voltar.</p>
      {guardado ? null : iphone ? (
        <ol className="passos pequeno">
          <li>Abra este endereço no <b>Safari</b>.</li>
          <li>Toque em <b>Compartilhar</b> (o quadrado com a seta para cima).</li>
          <li>Escolha <b>Adicionar à Tela de Início</b> e confirme.</li>
        </ol>
      ) : (
        <p className="pequeno">No Chrome, toque no menu <b>⋮</b> e escolha <b>Instalar app</b> ou <b>Adicionar à tela inicial</b>.</p>
      )}
      <div className="acoes">
        {guardado && <Button onPress={instalar}>Instalar agora</Button>}
        <Button variant="secondary" size={guardado ? undefined : "sm"} onPress={adiar}>Agora não</Button>
      </div>
    </div>
  );
}
