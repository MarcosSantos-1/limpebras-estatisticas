"use client";

import { Copy, MessageCircle, Printer } from "lucide-react";
import { Button } from "@/components/ui";
import { avisar } from "@/lib/loja";

export type CodigoGerado = { mat: string; nome: string; perfil: string; codigo: string };

const primeiroNome = (n: string) => {
  const p = n.trim().split(/\s+/)[0] ?? "";
  return p ? p[0]!.toUpperCase() + p.slice(1).toLowerCase() : "";
};
/** Mensagem pronta para enviar à pessoa. */
export const mensagemCodigo = (c: CodigoGerado) =>
  `Olá, ${primeiroNome(c.nome)}! Seu acesso ao ESTATÍSTICA (Limpebras):\n\n1. Abra ${location.origin}\n2. Toque em "Primeiro acesso"\n3. Matrícula: ${c.mat}\n4. Código de ativação: ${c.codigo}\n5. Crie sua senha (8 caracteres ou mais, com letras e números)\n\nO código vale uma vez. Não compartilhe.`;
/** O WhatsApp abre com o texto pronto e você escolhe a conversa (não guardamos telefone). */
const linkWhats = (c: CodigoGerado) => `https://wa.me/?text=${encodeURIComponent(mensagemCodigo(c))}`;

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Abre uma página só com os cartões e chama a impressão: um cartão por pessoa, para recortar e entregar. */
export function imprimirCodigos(itens: CodigoGerado[]) {
  const w = window.open("", "_blank");
  if (!w) return avisar("O navegador bloqueou a janela de impressão. Permita pop-ups para este site e tente de novo.", "bad");
  const site = location.origin;
  const cartoes = itens
    .map(
      (c) => `<article>
  <img src="${site}/logotipo.png" alt="Limpebras" />
  <p class="nome">${esc(c.nome)}</p>
  <p class="meta">${esc(c.perfil)} · matrícula <b>${esc(c.mat)}</b></p>
  <p class="rot">Código de ativação</p>
  <p class="cod">${esc(c.codigo)}</p>
  <ol><li>Abra <b>${esc(site.replace(/^https?:\/\//, ""))}</b></li><li>Toque em <b>Primeiro acesso</b></li><li>Informe a matrícula e o código e crie sua senha (8 caracteres ou mais, com letras e números)</li></ol>
  <p class="aviso">O código vale uma vez. Não compartilhe.</p>
</article>`,
    )
    .join("");
  w.document.write(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Códigos de ativação</title><style>
@page { margin: 12mm; }
* { box-sizing: border-box; }
body { margin: 0; font: 13px/1.4 system-ui, "Segoe UI", Arial, sans-serif; color: #111; }
.grade { display: grid; grid-template-columns: 1fr 1fr; gap: 10mm; }
article { border: 1.5px dashed #888; border-radius: 8px; padding: 12px 14px; break-inside: avoid; }
img { height: 26px; margin-bottom: 8px; }
.nome { margin: 0; font-size: 16px; font-weight: 700; }
.meta { margin: 2px 0 10px; color: #444; }
.rot { margin: 0; font-size: 11px; letter-spacing: .08em; text-transform: uppercase; color: #555; }
.cod { margin: 2px 0 10px; font: 700 24px ui-monospace, Consolas, monospace; letter-spacing: .06em; }
ol { margin: 0 0 8px; padding-left: 18px; } li { margin-bottom: 2px; }
.aviso { margin: 0; font-size: 11px; color: #555; }
</style></head><body><div class="grade">${cartoes}</div></body></html>`);
  w.document.close();
  w.focus();
  // Dá tempo de o logotipo carregar antes de imprimir.
  setTimeout(() => w.print(), 600);
}

/** Conteúdo da janela depois de gerar vários códigos. */
export function CodigosGerados({ itens }: { itens: CodigoGerado[] }) {
  const copiarTudo = () => void navigator.clipboard?.writeText(itens.map((c) => `${c.mat} · ${c.nome} · ${c.codigo}`).join("\n")).then(() => avisar("Lista copiada.", "ok"));
  return (
    <div className="flex flex-col gap-3">
      <p className="text-muted">Entregue cada código só à própria pessoa. No WhatsApp, a mensagem abre pronta e você escolhe a conversa.</p>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" icone={Printer} onPress={() => imprimirCodigos(itens)}>Imprimir todos</Button>
        <Button size="sm" variant="secondary" icone={Copy} onPress={copiarTudo}>Copiar lista</Button>
      </div>
      <ul className="flex flex-col gap-2">
        {itens.map((c) => (
          <li key={c.mat} className="codigo-linha">
            <div className="min-w-0">
              <b className="block truncate">{c.nome}</b>
              <span className="pequeno muted">{c.mat} · {c.perfil}</span>
              <span className="num codigo-valor">{c.codigo}</span>
            </div>
            <div className="flex flex-col gap-1">
              <Button size="sm" variant="secondary" icone={MessageCircle} onPress={() => window.open(linkWhats(c), "_blank", "noopener")}>WhatsApp</Button>
              <Button size="sm" variant="ghost" icone={Copy} onPress={() => void navigator.clipboard?.writeText(mensagemCodigo(c)).then(() => avisar("Mensagem copiada.", "ok"))}>Copiar</Button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
