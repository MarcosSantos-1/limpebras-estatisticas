"use client";

import { BellOff, BellRing, Send, Smartphone } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Aviso, Button, Cartao } from "@/components/ui";
import { avisar, pedir } from "@/lib/loja";

/* Avisos no aparelho (Web Push): chegam com o app fechado, no celular ou no computador.
   O servidor guarda a assinatura de cada aparelho e envia quando nasce uma notificação. */

export type EstadoAvisos =
  | "carregando"
  | "sem-suporte" // navegador antigo
  | "instalar" // iPhone/iPad só recebe com o app instalado na tela inicial
  | "sem-servidor" // servidor sem chaves configuradas
  | "bloqueado" // o usuário negou a permissão
  | "desligado"
  | "ligado";

const suporta = () => typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
const iphone = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const instalado = () => matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
/** Celular ou tablet (toque como entrada principal, ou tela estreita). */
export const ehCelular = () => matchMedia("(pointer: coarse), (max-width: 899px)").matches;

function chaveParaBytes(b64: string) {
  const bruto = atob((b64 + "=".repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(bruto, (c) => c.charCodeAt(0));
}

async function registro() {
  return (await navigator.serviceWorker.getRegistration()) ?? (await navigator.serviceWorker.register("/sw.js"));
}
async function pronto() {
  const reg = await registro();
  return navigator.serviceWorker.ready.then(() => reg);
}

async function enviarAssinatura(sub: PushSubscription) {
  const r = await pedir("push/assinar", sub.toJSON());
  if (r.status !== 200) throw new Error(r.dados.erro ?? "Não foi possível cadastrar este aparelho.");
}

/** Chamado ao sair: este aparelho deixa de receber os avisos de quem saiu. */
export async function desligarAvisosAoSair() {
  try {
    if (!suporta()) return;
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = await reg?.pushManager.getSubscription();
    if (!sub) return;
    await pedir("push/cancelar", { endpoint: sub.endpoint }).catch(() => undefined);
    await sub.unsubscribe();
  } catch {
    // Sem sinal: o servidor remove a assinatura quando o aparelho a recusar.
  }
}

/** Já existe assinatura neste aparelho? (evita notificação duplicada na própria tela) */
export async function aparelhoRecebePush() {
  if (!suporta()) return false;
  const reg = await navigator.serviceWorker.getRegistration();
  return !!(await reg?.pushManager.getSubscription());
}

export function useAvisos() {
  const [estado, setEstado] = useState<EstadoAvisos>("carregando");
  const [ocupado, setOcupado] = useState(false);

  const conferir = useCallback(async () => {
    if (!suporta()) return setEstado(iphone() && !instalado() ? "instalar" : "sem-suporte");
    if (Notification.permission === "denied") return setEstado("bloqueado");
    try {
      const { dados } = await pedir<{ chave: string | null }>("push/chave");
      if (!dados.chave) return setEstado("sem-servidor");
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = await reg?.pushManager.getSubscription();
      if (sub && Notification.permission === "granted") {
        setEstado("ligado");
        // Mantém o servidor em dia: troca de usuário ou de aparelho passa a valer na hora.
        void enviarAssinatura(sub).catch(() => undefined);
      } else setEstado("desligado");
    } catch {
      setEstado("desligado");
    }
  }, []);
  useEffect(() => void conferir(), [conferir]);

  const ativar = useCallback(async () => {
    setOcupado(true);
    try {
      const permissao = await Notification.requestPermission();
      if (permissao !== "granted") {
        setEstado(permissao === "denied" ? "bloqueado" : "desligado");
        if (permissao === "denied") avisar("Os avisos foram bloqueados. Libere nas configurações do navegador para este site.", "alerta");
        return;
      }
      const { dados } = await pedir<{ chave: string | null }>("push/chave");
      if (!dados.chave) return setEstado("sem-servidor");
      const reg = await pronto();
      const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: chaveParaBytes(dados.chave) as BufferSource }));
      await enviarAssinatura(sub);
      setEstado("ligado");
      avisar("Avisos ativados neste aparelho.", "ok");
    } catch (e) {
      avisar((e as Error).message || "Não foi possível ativar os avisos agora.", "bad");
      await conferir();
    } finally {
      setOcupado(false);
    }
  }, [conferir]);

  const desativar = useCallback(async () => {
    setOcupado(true);
    await desligarAvisosAoSair();
    setEstado("desligado");
    setOcupado(false);
    avisar("Avisos desligados neste aparelho.", "info");
  }, []);

  const testar = useCallback(async () => {
    setOcupado(true);
    try {
      const r = await pedir("push/teste", {});
      avisar(r.status === 200 ? "Teste enviado. Se não aparecer em alguns segundos, confira as permissões do aparelho." : (r.dados.erro ?? "Não foi possível enviar o teste."), r.status === 200 ? "ok" : "bad");
    } catch {
      avisar("Sem conexão.", "bad");
    }
    setOcupado(false);
  }, []);

  return { estado, ocupado, ativar, desativar, testar };
}

const TEXTO = {
  celular: { titulo: "Receba avisos no celular", corpo: "Seja avisado quando uma estatística for aprovada, devolvida ou chegar um comunicado, mesmo com o app fechado." },
  computador: { titulo: "Receba notificações e avisos", corpo: "Seja avisado neste computador quando uma estatística for aprovada, devolvida ou chegar um comunicado, mesmo com a aba fechada." },
};
const AGORA_NAO = "estatistica-avisos-nao";

/** Convite na tela inicial: aparece enquanto os avisos estão desligados e a pessoa ainda não dispensou. */
export function ConviteAvisos() {
  const { estado, ocupado, ativar } = useAvisos();
  const [dispensado, setDispensado] = useState(true);
  const [celular, setCelular] = useState(true);
  useEffect(() => {
    setDispensado(localStorage.getItem(AGORA_NAO) === "1");
    setCelular(ehCelular());
  }, []);
  if (dispensado || !["desligado", "instalar"].includes(estado)) return null;
  const t = celular ? TEXTO.celular : TEXTO.computador;
  const dispensar = () => (localStorage.setItem(AGORA_NAO, "1"), setDispensado(true));
  return (
    <Aviso tom="info">
      <b>{t.titulo}</b>
      {estado === "instalar" ? (
        <p className="pequeno">No iPhone, os avisos só chegam com o app instalado: toque em Compartilhar e em “Adicionar à Tela de Início”, depois abra o {`ESTATÍSTICA`} por lá e ative os avisos.</p>
      ) : (
        <p className="pequeno">{t.corpo}</p>
      )}
      <div className="acoes mt-2">
        {estado === "desligado" && <Button size="sm" icone={BellRing} isDisabled={ocupado} onPress={() => void ativar().then(() => localStorage.removeItem(AGORA_NAO))}>{celular ? "Ativar avisos" : "Ativar notificações"}</Button>}
        <Button size="sm" variant="secondary" semIcone onPress={dispensar}>Agora não</Button>
      </div>
    </Aviso>
  );
}

/** Painel completo, na tela de Notificações: estado deste aparelho e como corrigir. */
export function CartaoAvisos() {
  const { estado, ocupado, ativar, desativar, testar } = useAvisos();
  const [celular, setCelular] = useState(true);
  useEffect(() => setCelular(ehCelular()), []);
  const aparelho = celular ? "neste celular" : "neste computador";
  const linha: Record<EstadoAvisos, [string, string]> = {
    carregando: ["Conferindo…", ""],
    "sem-suporte": ["Este navegador não recebe avisos fora da tela.", "Use o Chrome, Edge ou Safari atualizado, ou instale o app na tela inicial."],
    instalar: ["Instale o app para receber avisos.", "No iPhone: toque em Compartilhar → Adicionar à Tela de Início e abra o app por lá."],
    "sem-servidor": ["Avisos fora da tela ainda não foram configurados no servidor.", "Peça ao responsável pelo sistema. Os avisos continuam aparecendo dentro do app."],
    bloqueado: ["Os avisos estão bloqueados neste navegador.", celular ? "Abra as configurações do aparelho, encontre o ESTATÍSTICA (ou o navegador) em Notificações e permita." : "Clique no cadeado ao lado do endereço do site, escolha Notificações e permita."],
    desligado: [`Os avisos estão desligados ${aparelho}.`, "Ative para receber aprovações, devoluções e comunicados mesmo com o app fechado."],
    ligado: [`Avisos ativados ${aparelho}.`, "Você recebe aprovações, devoluções, alertas e comunicados na hora. Cada aparelho precisa ser ativado uma vez."],
  };
  const [titulo, detalhe] = linha[estado];
  return (
    <Cartao titulo={celular ? "Avisos no celular" : "Notificações do computador"}>
      <div className="flex items-start gap-3">
        <span className="icone-tit" aria-hidden>{estado === "ligado" ? <BellRing size={18} /> : estado === "desligado" ? <Smartphone size={18} /> : <BellOff size={18} />}</span>
        <div className="min-w-0 flex-1">
          <b>{titulo}</b>
          {detalhe && <p className="pequeno muted">{detalhe}</p>}
          <div className="acoes mt-3">
            {estado === "desligado" && <Button size="sm" icone={BellRing} isDisabled={ocupado} onPress={() => void ativar()}>{celular ? "Ativar avisos" : "Ativar notificações"}</Button>}
            {estado === "ligado" && <Button size="sm" variant="secondary" icone={Send} isDisabled={ocupado} onPress={() => void testar()}>Enviar um teste</Button>}
            {estado === "ligado" && <Button size="sm" variant="ghost" semIcone isDisabled={ocupado} onPress={() => void desativar()}>Desligar</Button>}
          </div>
        </div>
      </div>
    </Cartao>
  );
}
