"use client";

import { APP_NOME } from "@limpebras/domain";
import { Download, Share, SquarePlus, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui";

/* Convite para instalar o app na tela inicial. Aparece como um aviso que desce do topo, já na tela de login.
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
const ADIAR_DIAS = 3;

export function InstalarApp() {
  const [, render] = useState(0);
  const [mostrar, setMostrar] = useState(false);
  useEffect(() => {
    const f = () => render((n) => n + 1);
    ouvintes.add(f);
    const instalado = matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true || localStorage.getItem("estatistica-instalado") === "1";
    const celular = matchMedia("(max-width: 899px), (pointer: coarse)").matches;
    const adiado = Number(localStorage.getItem(CHAVE) ?? 0);
    const livre = !instalado && (celular || guardado !== null) && Date.now() - adiado > ADIAR_DIAS * 864e5;
    // Um instante depois de abrir, para não competir com o carregamento.
    const t = livre ? setTimeout(() => setMostrar(true), 1400) : undefined;
    return () => {
      ouvintes.delete(f);
      clearTimeout(t);
    };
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
    else adiar();
  }

  return (
    <aside className="pop-instalar" role="dialog" aria-label={`Instalar o ${APP_NOME}`}>
      <button className="fechar" aria-label="Fechar" onClick={adiar}><X size={15} /></button>
      <div className="p-topo">
        <span className="p-ic">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icons/icon-192.png" alt="" />
        </span>
        <div>
          <b>Instale o {APP_NOME}</b>
          <p>Abre direto da tela inicial e funciona sem sinal: o dia fica salvo no aparelho e sobe quando a conexão voltar.</p>
        </div>
      </div>
      {!guardado && iphone && (
        <ol>
          <li className="flex items-center gap-1.5">Toque em <Share size={14} /> <b>Compartilhar</b> no Safari.</li>
          <li className="flex items-center gap-1.5">Escolha <SquarePlus size={14} /> <b>Adicionar à Tela de Início</b>.</li>
        </ol>
      )}
      {!guardado && !iphone && <p className="mt-2">No Chrome, toque no menu <b>⋮</b> e escolha <b>Instalar app</b> ou <b>Adicionar à tela inicial</b>.</p>}
      <div className="p-acoes">
        {guardado && <Button className="claro" icone={Download} onPress={instalar}>Instalar agora</Button>}
        <Button className="vidro" semIcone variant="secondary" onPress={adiar}>Agora não</Button>
      </div>
    </aside>
  );
}
