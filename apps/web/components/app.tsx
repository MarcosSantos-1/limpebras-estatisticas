"use client";

import { APP_NOME, EMPRESA, ROT_PERFIL, comNaoLidos, fmtEm, navItens, permitidaView, subsVigentes, nomeU } from "@limpebras/domain";
import {
  ArrowLeftRight, BarChart3, Bell, CalendarCheck, CalendarDays, ClipboardCheck, Cloud, CloudOff, CloudUpload, FileUp, History, House, ListChecks, LogOut, Map as MapIcon, Megaphone, Menu, PartyPopper, Receipt, ScrollText, Settings, ShieldCheck, Tags, TreePalm, UserRoundSearch, Users, UserCog, X,
} from "lucide-react";
import Image from "next/image";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Aviso, Button, Escolha, Janela, Texto, abrirJanela } from "@/components/ui";
import { type Loja, atualizar, descartarRejeitada, iniciar, pedir, sair, sincronizar, useLoja } from "@/lib/loja";
import { ir, useRota } from "@/lib/rota";
import { Aprovacoes, Conferir, Equipe, HistoricoOrientador, Mes, PainelEncarregado, PainelOrientador, Preencher } from "@/views/campo";
import { Enviados, Leitura, NovoComunicado, Recebidos, VerComunicado } from "@/views/comunicados";
import { type Tela, definirOrdem, useOrdem } from "@/views/comum";
import { Acompanhamentos, Analise, PainelGerencial, ReembolsoEncarregado, ReembolsoGerencial, ReembolsoRH } from "@/views/gestao";
import { Importacao } from "@/views/importacao";
import { Relatorios } from "@/views/relatorios";
import { AprovacoesRH, Auditoria, Colaboradores, Configuracao, Feriados, Ferias, Lotes, Notificacoes, Ocorrencias, PainelRH, Substitutos, Usuarios } from "@/views/rh";

const TELAS: Record<string, React.ComponentType<Tela>> = {
  "f-painel": PainelOrientador, "f-preencher": Preencher, "f-grade": Mes, "f-equipe": Equipe, "f-historico": HistoricoOrientador,
  "e-painel": PainelEncarregado, "e-mes": Mes, "e-aprovar": Aprovacoes, "e-reemb": ReembolsoEncarregado, "e-equipe": Equipe, "e-conferir": Conferir,
  "s-painel": PainelGerencial, "s-mes": Mes, "s-aprovar": Aprovacoes, "s-analise": Analise, "s-acomp": Acompanhamentos, "s-reemb": ReembolsoGerencial, "s-conferir": Conferir,
  "r-painel": PainelRH, "r-mes": Mes, "r-aprovar": AprovacoesRH, "r-conferir": Conferir, "r-acomp": Acompanhamentos, "r-reemb": ReembolsoRH,
  "r-colab": Colaboradores, "r-lotes": Lotes, "r-ferias": Ferias, "r-feriados": Feriados, "r-subs": Substitutos, "r-ocorr": Ocorrencias,
  "r-import": Importacao, "r-relat": Relatorios, "r-audit": Auditoria, "r-config": Configuracao,
  com: Recebidos, "com-novo": NovoComunicado, "com-ver": VerComunicado, "com-env": Enviados, "com-acomp": Leitura, notif: Notificacoes,
};
const ICONES: Record<string, React.ComponentType<{ className?: string }>> = {
  painel: House, preencher: ClipboardCheck, grade: CalendarDays, mes: CalendarDays, equipe: Users, historico: History, aprovar: CalendarCheck, reemb: Receipt, analise: BarChart3,
  acomp: UserRoundSearch, colab: Users, lotes: MapIcon, usuarios: UserCog, ferias: TreePalm, feriados: PartyPopper, subs: ArrowLeftRight, ocorr: Tags, import: FileUp,
  relat: ScrollText, audit: ShieldCheck, config: Settings, com: Megaphone,
};
const icone = (id: string) => ICONES[id.includes("-") ? id.split("-")[1]! : id] ?? ListChecks;

const assinarRede = (f: () => void) => {
  addEventListener("online", f);
  addEventListener("offline", f);
  return () => {
    removeEventListener("online", f);
    removeEventListener("offline", f);
  };
};

export function App() {
  const loja = useLoja();
  useEffect(() => {
    void iniciar();
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") void navigator.serviceWorker.register("/sw.js");
    // O iPhone não sincroniza em segundo plano: tentamos ao abrir, ao voltar e de tempos em tempos.
    const tentar = () => document.visibilityState === "visible" && void atualizar();
    const enviar = () => void sincronizar().then(atualizar);
    addEventListener("online", enviar);
    document.addEventListener("visibilitychange", tentar);
    const timer = setInterval(tentar, 60_000);
    return () => {
      removeEventListener("online", enviar);
      document.removeEventListener("visibilitychange", tentar);
      clearInterval(timer);
    };
  }, []);

  return (
    <>
      {loja.situacao === "carregando" ? (
        <Centro><p className="text-sm text-muted">Carregando…</p></Centro>
      ) : loja.situacao === "fora" ? (
        <Login />
      ) : loja.situacao === "sem-rede" ? (
        <Centro>
          <p className="text-sm">Sem conexão. O primeiro acesso neste aparelho precisa de internet.</p>
          <Button onPress={() => void atualizar()}>Tentar de novo</Button>
        </Centro>
      ) : (
        <Estrutura loja={loja} />
      )}
      <Janela />
      {loja.aviso && (
        <div role="status" className={`fixed inset-x-4 bottom-36 z-[200000] mx-auto max-w-md rounded-2xl px-4 py-3 text-sm text-white shadow-lg md:bottom-6 ${loja.aviso.tom === "bad" ? "bg-red-700" : "bg-marinho"}`}>{loja.aviso.texto}</div>
      )}
    </>
  );
}

const Centro = ({ children }: { children: React.ReactNode }) => <div className="flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-center">{children}</div>;

function Login() {
  const [aba, setAba] = useState<"entrar" | "primeiro">("entrar");
  const [mat, setMat] = useState("");
  const [senha, setSenha] = useState("");
  const [senha2, setSenha2] = useState("");
  const [codigo, setCodigo] = useState("");
  const [ver, setVer] = useState(false);
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState(false);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setErro("");
    if (aba === "primeiro" && senha !== senha2) return setErro("As duas senhas não são iguais.");
    setOcupado(true);
    try {
      const { status, dados } = await pedir(aba === "entrar" ? "entrar" : "primeiro", aba === "entrar" ? { mat, senha } : { mat, codigo, senha });
      if (status === 200) {
        location.hash = "";
        await atualizar();
      } else setErro(dados.erro ?? "Não foi possível entrar.");
    } catch {
      setErro("Sem conexão. Tente de novo quando houver sinal.");
    }
    setOcupado(false);
  }

  return (
    <div className="grid min-h-dvh md:grid-cols-2">
      <div className="flex flex-col items-center justify-center gap-4 bg-marinho p-8 text-white">
        <Image src="/icons/icon-512.png" alt="" width={112} height={112} className="rounded-3xl shadow-xl" priority />
        <h1 className="text-3xl font-semibold tracking-wide">{APP_NOME}</h1>
        <p className="text-sm text-white/70">Limpebras Engenharia Ambiental</p>
      </div>
      <div className="flex flex-col items-center justify-center gap-6 p-6">
        <form onSubmit={enviar} className="flex w-full max-w-sm flex-col gap-4">
          <div className="flex gap-1 rounded-full bg-surface-secondary p-1">
            {(["entrar", "primeiro"] as const).map((a) => (
              <button type="button" key={a} aria-pressed={aba === a} onClick={() => { setAba(a); setErro(""); setSenha(""); setSenha2(""); }} className="flex-1 rounded-full py-2 text-sm text-muted aria-pressed:bg-surface aria-pressed:text-foreground aria-pressed:shadow-sm">
                {a === "entrar" ? "Entrar" : "Primeiro acesso"}
              </button>
            ))}
          </div>
          <Texto rotulo="Matrícula" valor={mat} onChange={setMat} modo="numeric" auto="username" />
          {aba === "primeiro" && <Texto rotulo="Código de ativação" valor={codigo} onChange={setCodigo} dica="ATV-XXXX-XXXX" />}
          <Texto rotulo={aba === "entrar" ? "Senha" : "Crie sua senha"} valor={senha} onChange={setSenha} tipo={ver ? "text" : "password"} auto={aba === "entrar" ? "current-password" : "new-password"} />
          {aba === "primeiro" && <Texto rotulo="Repita a senha" valor={senha2} onChange={setSenha2} tipo={ver ? "text" : "password"} auto="new-password" />}
          <button type="button" className="self-end text-xs text-muted underline" onClick={() => setVer(!ver)}>{ver ? "Ocultar senha" : "Mostrar senha"}</button>
          {erro && <Aviso tom="bad">{erro}</Aviso>}
          <Button type="submit" size="lg" isDisabled={ocupado || !mat || !senha}>{aba === "entrar" ? "Entrar" : "Criar senha e entrar"}</Button>
          <p className="text-xs text-muted">{aba === "entrar" ? "Esqueceu a senha? O RH gera um novo código de ativação." : "Mínimo de 8 caracteres, com letras e números."}</p>
        </form>
        <p className="max-w-sm text-center text-[11px] text-muted">{EMPRESA.razao} · CNPJ {EMPRESA.cnpj}</p>
      </div>
    </div>
  );
}

function Estrutura({ loja }: { loja: Loja }) {
  const rota = useRota();
  const ordem = useOrdem();
  const online = useSyncExternalStore(assinarRede, () => navigator.onLine, () => true);
  const [maisAberto, setMais] = useState(false);
  const st = loja.estado!;
  const u = loja.eu!;
  const hoje = loja.hoje;
  const itens = navItens(st, u, hoje);
  const v = rota.v && (rota.v === "r-usuarios" || TELAS[rota.v]) && permitidaView(st, u, rota.v, hoje) ? rota.v : itens[0]!.id;
  const nCom = comNaoLidos(st, u);
  const nNot = st.notif.filter((n) => n.para === u.mat && !n.lida).length;
  const t: Tela = { st, u, hoje, rota: { ...rota, v }, ordem };
  const Vista = TELAS[v];
  const ativo = v.endsWith("-conferir") ? (rota.p.volta ?? "") : v.startsWith("com") ? "com" : v;
  const subs = subsVigentes(st, hoje).filter((s) => s.subst === u.mat);
  useEffect(() => {
    setMais(false);
    abrirJanela(null);
  }, [v]);
  const moveis = itens.length > 5 ? itens.slice(0, 4) : itens;

  const Item = ({ id, rotulo, escuro }: { id: string; rotulo: string; escuro?: boolean }) => {
    const I = icone(id);
    return (
      <button onClick={() => (setMais(false), ir(id))} aria-current={ativo === id ? "page" : undefined} className={`flex items-center gap-3 rounded-xl px-3 py-2 text-left text-sm ${escuro ? "text-white/70 hover:bg-white/5 aria-[current=page]:bg-white/10 aria-[current=page]:text-white" : "hover:bg-surface-secondary aria-[current=page]:bg-surface-secondary aria-[current=page]:text-accent"}`}>
        <I className="size-4.5 shrink-0" />
        <span className="flex-1">{rotulo}</span>
        {id === "com" && nCom > 0 && <span className="rounded-full bg-emerald-500 px-2 text-xs text-white">{nCom}</span>}
      </button>
    );
  };

  return (
    <div className="min-h-dvh md:grid md:grid-cols-[15rem_minmax(0,1fr)]">
      <aside className="sticky top-0 hidden h-dvh flex-col gap-4 bg-marinho p-3 text-white md:flex">
        <div className="flex items-center gap-3 px-2 pt-1">
          <Image src="/icons/icon-192.png" alt="" width={36} height={36} className="rounded-xl" />
          <span className="font-semibold tracking-wide">{APP_NOME}</span>
        </div>
        <nav aria-label="Menu" className="flex flex-1 flex-col gap-0.5 overflow-y-auto">
          {itens.map((i) => <Item key={i.id} {...i} escuro />)}
        </nav>
      </aside>

      <div className="flex min-w-0 flex-col">
        <header className="flex items-center gap-2 px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-2 md:px-8">
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">{u.nome}</p>
            <p className="truncate text-xs text-muted">{ROT_PERFIL[u.perfil]} · mat. {u.mat}{subs.length > 0 && ` · substituindo ${subs.map((s) => nomeU(st, s.titular)).join(", ")}`}</p>
          </div>
          <span role="status" title={online ? "Conectado" : "Sem sinal"} className="flex items-center gap-1 text-xs text-muted">
            {!online ? <CloudOff className="size-4" /> : loja.pendentes ? <CloudUpload className="size-4" /> : <Cloud className="size-4" />}
            {!online ? "Sem sinal" : loja.pendentes ? "A enviar" : "Em dia"}
            {loja.pendentes > 0 && ` (${loja.pendentes})`}
          </span>
          <div className="hidden w-40 sm:block">
            <Escolha valor={ordem} onChange={(o) => definirOrdem(o === "nome" ? "nome" : "mat")} opcoes={[{ id: "mat", rotulo: "Por matrícula" }, { id: "nome", rotulo: "Por nome" }]} />
          </div>
          <Button isIconOnly variant="ghost" aria-label={`Notificações: ${nNot} não lidas`} onPress={() => ir("notif")}>
            <span className="relative"><Bell className="size-5" />{nNot > 0 && <span className="absolute -top-1 -right-1 size-2.5 rounded-full bg-red-500" />}</span>
          </Button>
          <Button isIconOnly variant="ghost" aria-label="Sair" onPress={() => { if (!loja.pendentes || confirm(`Há ${loja.pendentes} envio(s) pendente(s). Eles ficam neste aparelho e sobem quando você entrar de novo. Sair?`)) void sair(); }}>
            <LogOut className="size-5" />
          </Button>
        </header>
        <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-4 px-4 pt-2 pb-28 md:px-8 md:pb-10">
          {!online && <Aviso tom="alerta">Sem sinal. Você pode preencher e aprovar; o envio acontece quando a conexão voltar.</Aviso>}
          {loja.rejeitadas.map((r) => (
            <Aviso key={r.seq} tom="bad">
              Um envio feito sem sinal foi recusado: {r.erro} {"lote" in r.acao && "data" in r.acao ? `(Lote ${r.acao.lote}, ${fmtEm(r.acao.data as string)})` : ""}
              <button className="ml-2 underline" onClick={() => void descartarRejeitada(r.seq!)}>Entendi, descartar</button>
            </Aviso>
          ))}
          {v === "r-usuarios" ? <Usuarios {...t} acessos={loja.acessos} /> : Vista && <Vista key={v} {...t} />}
        </main>
      </div>

      <nav aria-label="Menu" className="fixed inset-x-0 bottom-0 z-20 flex bg-surface pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_24px_-16px_rgb(0_0_0/0.3)] md:hidden">
        {moveis.map((i) => {
          const I = icone(i.id);
          return (
            <button key={i.id} onClick={() => ir(i.id)} aria-current={ativo === i.id ? "page" : undefined} className="flex flex-1 flex-col items-center gap-1 py-2.5 text-[11px] text-muted aria-[current=page]:text-accent">
              <I className="size-5" />
              <span className="max-w-full truncate px-1">{i.rotulo}</span>
            </button>
          );
        })}
        {itens.length > 5 && (
          <button onClick={() => setMais(true)} className="flex flex-1 flex-col items-center gap-1 py-2.5 text-[11px] text-muted">
            <Menu className="size-5" />
            Mais
          </button>
        )}
      </nav>
      {maisAberto && (
        <div className="fixed inset-0 z-30 flex flex-col justify-end bg-black/40 md:hidden" onClick={() => setMais(false)}>
          <div className="max-h-[75dvh] overflow-y-auto rounded-t-3xl bg-surface p-3 pb-[max(1rem,env(safe-area-inset-bottom))]" onClick={(e) => e.stopPropagation()}>
            <div className="flex justify-end"><Button isIconOnly variant="ghost" aria-label="Fechar menu" onPress={() => setMais(false)}><X className="size-5" /></Button></div>
            <div className="flex flex-col gap-0.5">{itens.slice(4).map((i) => <Item key={i.id} {...i} />)}</div>
            <div className="mt-3 sm:hidden">
              <Escolha rotulo="Ordem das listas de pessoas" valor={ordem} onChange={(o) => definirOrdem(o === "nome" ? "nome" : "mat")} opcoes={[{ id: "mat", rotulo: "Por matrícula" }, { id: "nome", rotulo: "Por nome" }]} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
