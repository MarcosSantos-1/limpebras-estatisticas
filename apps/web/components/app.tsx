"use client";

import { APP_NOME, EMPRESA, ROT_PERFIL, comNaoLidos, fmtEm, navItens, permitidaView, subsVigentes, nomeU } from "@limpebras/domain";
import {
  ArrowLeftRight, BarChart3, Bell, BellRing, CalendarCheck, CalendarClock, CalendarDays, ClipboardCheck, Clock, Cloud, CloudOff, CloudUpload, Eye, EyeOff, FileSpreadsheet, FileUp, History, House, KeyRound, LayoutGrid, ListChecks, LogIn, LogOut, Map as MapIcon, Megaphone, Menu, PartyPopper, Receipt, ScrollText, Settings, ShieldCheck, Smartphone, Tags, TreePalm, UserMinus, UserRound, UserRoundCheck, UserRoundSearch, Users, UserCog, WifiOff, X, ChevronDown,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Aviso, Button, Folha, Janela, Suspenso, TelaEsqueleto, Toasts, abrirJanela } from "@/components/ui";
import { ConviteAvisos, aparelhoRecebePush, desligarAvisosAoSair } from "@/components/avisos";
import { InstalarApp } from "@/components/instalar";
import { SeletorTema } from "@/components/tema";
import { type Loja, atualizar, avisar, descartarRejeitada, fecharAviso, iniciar, pedir, sair, sincronizar, useLoja } from "@/lib/loja";
import { ir, useRota } from "@/lib/rota";
import { Aprovacoes, Conferir, Equipe, HistoricoOrientador, Mes, PainelEncarregado, PainelOrientador, Preencher } from "@/views/campo";
import { Afastamentos } from "@/views/afastamentos";
import { CartoesPonto } from "@/views/cartao";
import { Experiencia, RelatorioFopag } from "@/views/folha";
import { ConsultaColaboradores, Direcionar, ExcluirColaboradores, HistoricoLotes } from "@/views/vinculos";
import { Enviados, Leitura, NovoComunicado, Recebidos, VerComunicado } from "@/views/comunicados";
import { type Tela, useOrdem } from "@/views/comum";
import { Acompanhamentos, Analise, PainelGerencial, ReembolsoEncarregado, ReembolsoGerencial, ReembolsoRH } from "@/views/gestao";
import { Importacao } from "@/views/importacao";
import { Relatorios } from "@/views/relatorios";
import { AprovacoesRH, Auditoria, Colaboradores, Configuracao, Feriados, Ferias, Lotes, Notificacoes, Ocorrencias, PainelRH, Substitutos, Usuarios } from "@/views/rh";

const TELAS: Record<string, React.ComponentType<Tela>> = {
  "f-painel": PainelOrientador, "f-preencher": Preencher, "f-grade": Mes, "f-equipe": Equipe, "f-historico": HistoricoOrientador,
  "e-painel": PainelEncarregado, "e-mes": Mes, "e-aprovar": Aprovacoes, "e-reemb": ReembolsoEncarregado, "e-equipe": Equipe, "e-conferir": Conferir,
  "s-painel": PainelGerencial, "s-mes": Mes, "s-aprovar": Aprovacoes, "s-analise": Analise, "s-acomp": Acompanhamentos, "s-reemb": ReembolsoGerencial, "s-conferir": Conferir,
  "r-painel": PainelRH, "r-mes": Mes, "r-aprovar": AprovacoesRH, "r-conferir": Conferir, "r-acomp": Acompanhamentos, "r-reemb": ReembolsoRH,
  "r-colab": Colaboradores, "r-lotes": Lotes, "r-ferias": Ferias, "r-afast": Afastamentos, "r-feriados": Feriados, "r-subs": Substitutos, "r-ocorr": Ocorrencias,
  "r-import": Importacao, "r-relat": Relatorios, "r-audit": Auditoria, "r-config": Configuracao,
  "f-cartao": CartoesPonto, "e-cartao": CartoesPonto, "s-cartao": CartoesPonto, "r-cartao": CartoesPonto, "f-exper": Experiencia, "e-exper": Experiencia, "s-exper": Experiencia, "r-exper": Experiencia,
  "e-hist": HistoricoLotes, "s-hist": HistoricoLotes, "r-hist": HistoricoLotes, "s-colab": ConsultaColaboradores, "s-relat": Relatorios, "r-fopag": RelatorioFopag, "r-direc": Direcionar, "r-excluir": ExcluirColaboradores,
  com: Recebidos, "com-novo": NovoComunicado, "com-ver": VerComunicado, "com-env": Enviados, "com-acomp": Leitura, notif: Notificacoes,
};
const ICONES: Record<string, React.ComponentType<{ className?: string; size?: number }>> = {
  painel: LayoutGrid, preencher: ClipboardCheck, grade: CalendarDays, mes: CalendarDays, equipe: Users, historico: History, aprovar: CalendarCheck, reemb: Receipt, analise: BarChart3,
  acomp: UserRoundSearch, colab: Users, lotes: MapIcon, usuarios: UserCog, ferias: TreePalm, afast: UserMinus, feriados: PartyPopper, subs: ArrowLeftRight, ocorr: Tags, import: FileUp,
  relat: ScrollText, audit: ShieldCheck, config: Settings, com: Megaphone, cartao: Clock, exper: CalendarClock, hist: History, fopag: FileSpreadsheet, direc: UserRoundCheck,
};
const icone = (id: string) => ICONES[id.includes("-") ? id.split("-")[1]! : id] ?? ListChecks;
/** Rótulos curtos para a barra do celular. */
const CURTO: Record<string, string> = { "Minha equipe": "Equipe", "Painel do encarregado": "Painel", "Mês (encarregado)": "Mês enc.", Acompanhamentos: "Acomp.", Colaboradores: "Colab.", "Sem encarregado": "Sem enc.", Comunicados: "Avisos" };

const GRUPOS = [
  { rotulo: "Cadastros", ids: ["r-colab", "r-lotes", "r-direc", "r-usuarios", "r-ferias", "r-afast", "r-feriados", "r-subs", "r-ocorr"] },
  { rotulo: "Dados", ids: ["r-import", "r-relat", "r-fopag", "r-exper", "r-cartao", "r-hist", "r-audit"] },
  { rotulo: "Consultas", ids: ["s-colab", "s-relat", "s-cartao", "s-exper", "s-hist"] },
];
const iniciais = (nome: string) => nome.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join("");

/** Notificação do sistema (celular ou computador), só se o usuário já permitiu. */
async function notificarAparelho(titulo: string, corpo: string) {
  if (typeof Notification === "undefined" || Notification.permission !== "granted" || document.visibilityState === "visible") return;
  // Com o aviso do servidor ligado, é ele quem notifica (evita aviso em dobro).
  if (await aparelhoRecebePush()) return;
  const reg = "serviceWorker" in navigator ? await navigator.serviceWorker.getRegistration() : undefined;
  if (reg) void reg.showNotification(titulo, { body: corpo, icon: "/icons/icon-192.png", badge: "/icons/icon-192.png", tag: "estatistica" });
  else new Notification(titulo, { body: corpo, icon: "/icons/icon-192.png" });
}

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
    // O serviço do app avisa quando chega um aviso do servidor enquanto a tela está aberta.
    const doServico = (e: MessageEvent) => {
      if (e.data?.tipo !== "push") return;
      void atualizar();
      if (e.data.teste) avisar(e.data.corpo ?? "Teste recebido.", "ok", "Aviso do aparelho");
    };
    navigator.serviceWorker?.addEventListener("message", doServico);
    return () => {
      navigator.serviceWorker?.removeEventListener("message", doServico);
      removeEventListener("online", enviar);
      document.removeEventListener("visibilitychange", tentar);
      clearInterval(timer);
    };
  }, []);

  return (
    <>
      {loja.situacao === "carregando" ? (
        <Carregando />
      ) : loja.situacao === "fora" ? (
        <Login />
      ) : loja.situacao === "sem-rede" ? (
        <Centro>
          <span className="icone-tit" style={{ width: 64, height: 64, borderRadius: 20 }}><WifiOff size={30} /></span>
          <p>Sem conexão. O primeiro acesso neste aparelho precisa de internet.</p>
          <Button onPress={() => atualizar()}>Tentar de novo</Button>
        </Centro>
      ) : (
        <Estrutura loja={loja} />
      )}
      <Janela />
      <Toasts itens={loja.avisos} aoFechar={fecharAviso} />
      {loja.situacao !== "carregando" && <InstalarApp />}
    </>
  );
}

/** Casca do app com esqueletos enquanto os dados do aparelho abrem. */
const Carregando = () => (
  <>
    <header className="topo">
      <div className="wrap gutter">
        <div className="topo-in"><Logo /></div>
      </div>
    </header>
    <main className="conteudo wrap gutter"><TelaEsqueleto /></main>
  </>
);

const Centro = ({ children }: { children: React.ReactNode }) => <div className="flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-center">{children}</div>;

const Logo = () => (
  <span className="placa-logo">
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img src="/logotipo-white.png" width={595} height={160} alt="Limpebras — Engenharia Ambiental" />
  </span>
);

/** ATV-XXXX-XXXX: os hífens entram sozinhos; vale digitar ou colar com ou sem eles. */
function mascaraCodigo(v: string) {
  const limpo = v.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const resto = v.toUpperCase().startsWith("ATV-") || (limpo.length === 11 && limpo.startsWith("ATV")) ? limpo.replace(/^ATV/, "") : limpo;
  const r = resto.slice(0, 8);
  return r ? `ATV-${r.slice(0, 4)}${r.length > 4 ? `-${r.slice(4)}` : ""}` : "";
}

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
    if (aba === "primeiro") {
      if (senha !== senha2) return setErro("As duas senhas não são iguais.");
      if (senha.length < 8 || !/[A-Za-z]/.test(senha) || !/\d/.test(senha)) return setErro("A senha precisa de 8 caracteres ou mais, com letras e números.");
    }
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
  const trocar = (a: typeof aba) => {
    setAba(a);
    setErro("");
    setSenha("");
    setSenha2("");
  };

  return (
    <div className="login">
      <aside className="login-lado">
        <LinhasFundo />
        <div className="login-marca">
          <Logo />
        </div>
        <div className="login-texto">
          <p className="login-nome">{APP_NOME}</p>
          <h2>Controle diário das equipes, do campo ao RH.</h2>
          <p>Lançamento, aprovação e conferência da estatística de cada lote, com ou sem sinal.</p>
        </div>
        <p className="login-fim">{EMPRESA.razao} · CNPJ {EMPRESA.cnpj}</p>
      </aside>
      <main className="login-area">
        <div className="login-tema"><SeletorTema /></div>
        <form className="login-form" onSubmit={enviar}>
          <div>
            <h1>{aba === "entrar" ? "Entrar" : "Primeiro acesso"}</h1>
            <p className="muted mt-1">{aba === "entrar" ? "Use sua matrícula e senha." : "Use o código de ativação entregue pelo RH."}</p>
          </div>
          <div className="login-abas" role="tablist">
            <button type="button" role="tab" aria-selected={aba === "entrar"} className={aba === "entrar" ? "ativo" : ""} onClick={() => trocar("entrar")}>Já tenho senha</button>
            <button type="button" role="tab" aria-selected={aba === "primeiro"} className={aba === "primeiro" ? "ativo" : ""} onClick={() => trocar("primeiro")}>Primeiro acesso</button>
          </div>
          <label className="campo">
            Matrícula
            <input value={mat} onChange={(e) => setMat(e.target.value.trim().toLowerCase())} inputMode="numeric" pattern="[0-9]+|admin" title="Digite só os números da matrícula" autoCapitalize="none" autoCorrect="off" autoComplete="username" required />
          </label>
          {aba === "primeiro" && (
            <label className="campo">
              Código de ativação
              <input value={codigo} onChange={(e) => setCodigo(mascaraCodigo(e.target.value))} placeholder="ATV-XXXX-XXXX" maxLength={13} className="codigo-campo" autoComplete="one-time-code" autoCapitalize="characters" autoCorrect="off" spellCheck={false} required />
            </label>
          )}
          <label className="campo">
            {aba === "entrar" ? "Senha" : "Crie sua senha"}
            <span className="senha-campo">
              <input type={ver ? "text" : "password"} value={senha} onChange={(e) => setSenha(e.target.value)} autoComplete={aba === "entrar" ? "current-password" : "new-password"} required />
              <button type="button" aria-label={ver ? "Ocultar senha" : "Mostrar senha"} onClick={() => setVer(!ver)}>{ver ? <EyeOff size={18} /> : <Eye size={18} />}</button>
            </span>
          </label>
          {aba === "primeiro" && (
            <label className="campo">
              Repita a senha
              <input type={ver ? "text" : "password"} value={senha2} onChange={(e) => setSenha2(e.target.value)} autoComplete="new-password" required />
            </label>
          )}
          {erro && <Aviso tom="bad">{erro}</Aviso>}
          <Button type="submit" size="lg" semIcone isDisabled={ocupado || !mat || !senha}>{ocupado ? "Aguarde…" : aba === "entrar" ? "Entrar" : "Criar senha e entrar"}</Button>
          <p className="pequeno muted">
            {aba === "entrar" ? "Esqueceu a senha? Procure o RH: ele confere sua identidade e gera um novo código. Não é preciso e-mail." : "A senha precisa de 8 caracteres ou mais, com letras e números."}
          </p>
        </form>
      </main>
    </div>
  );
}

/** Linhas de contorno que se movem devagar no painel da marca (só CSS). */
function LinhasFundo() {
  return (
    <svg className="login-linhas" viewBox="0 0 696 560" preserveAspectRatio="xMidYMax slice" fill="none" aria-hidden>
      {Array.from({ length: 34 }, (_, i) => (
        <path key={i} pathLength={1} d={`M-${380 - i * 5} -${189 + i * 6}C-${380 - i * 5} -${189 + i * 6} -${312 - i * 5} ${216 - i * 6} ${152 - i * 5} ${343 - i * 6}C${616 - i * 5} ${470 - i * 6} ${684 - i * 5} ${875 - i * 6} ${684 - i * 5} ${875 - i * 6}`} strokeWidth={0.5 + i * 0.02} style={{ animationDelay: `-${(i * 1.7) % 24}s`, opacity: 0.2 + i * 0.014 }} />
      ))}
    </svg>
  );
}

function Estrutura({ loja }: { loja: Loja }) {
  const rota = useRota();
  const ordem = useOrdem();
  const online = useSyncExternalStore(assinarRede, () => navigator.onLine, () => true);
  const [menu, setMenu] = useState(false);
  const fecharMenu = useCallback(() => setMenu(false), []);
  const st = loja.estado!;
  const u = loja.eu!;
  const hoje = loja.hoje;
  // Quem é orientador e encarregado ao mesmo tempo vê dois "Início": o segundo vira "Painel do encarregado".
  const itens = navItens(st, u, hoje).map((i, _, todos) => (i.id === "e-painel" && todos.some((x) => x.id === "f-painel") ? { ...i, rotulo: "Painel do encarregado" } : i));
  const v = rota.v && (rota.v === "r-usuarios" || TELAS[rota.v]) && permitidaView(st, u, rota.v, hoje) ? rota.v : itens[0]!.id;
  const nCom = comNaoLidos(st, u);
  const nNot = st.notif.filter((n) => n.para === u.mat && !n.lida).length;
  const t: Tela = { st, u, hoje, rota: { ...rota, v }, ordem };
  const Vista = TELAS[v];
  const ativo = v.endsWith("-conferir") ? (rota.p.volta ?? "") : v.startsWith("com") ? "com" : v;
  const subs = subsVigentes(st, hoje).filter((s) => s.subst === u.mat);
  useEffect(() => {
    setMenu(false);
    abrirJanela(null);
  }, [v]);
  // Notificação nova: aviso na tela e, se o usuário permitiu, no aparelho.
  const vistas = useRef<number | null>(null);
  useEffect(() => {
    const nova = st.notif.filter((n) => n.para === u.mat && !n.lida);
    if (vistas.current !== null && nova.length > vistas.current) {
      const ultima = nova.at(-1)!;
      avisar(ultima.txt, "info", "Nova notificação");
      void notificarAparelho(`${APP_NOME}`, ultima.txt);
    }
    vistas.current = nova.length;
  }, [st, u.mat]);

  // Comunicados ficam no botão do topo, com contador; as abas mostram o resto.
  const abas = itens.filter((i) => i.id !== "com");
  // No computador, as telas de cadastro e de dados ficam em menus; Comunicados e Configuração ficam no topo e no menu da conta.
  const noMenu = new Set(["com", "r-config"]);
  const navDesk: ({ item: (typeof itens)[number] } | { grupo: (typeof GRUPOS)[number]; itens: typeof itens })[] = [];
  for (const i of itens) {
    if (noMenu.has(i.id)) continue;
    const g = GRUPOS.find((x) => x.ids.includes(i.id));
    if (!g) navDesk.push({ item: i });
    else if (!navDesk.some((e) => "grupo" in e && e.grupo === g)) navDesk.push({ grupo: g, itens: itens.filter((x) => g.ids.includes(x.id)) });
  }
  // Na barra do celular cabem 5: com mais itens, ficam os de uso diário em campo e o resto vai para "Mais".
  const PRIORIDADE = ["s-painel", "f-painel", "f-preencher", "e-painel", "e-aprovar"];
  const peso = (id: string) => (PRIORIDADE.includes(id) ? PRIORIDADE.indexOf(id) : 99);
  const naBarra = abas.length > 5 ? [...abas].sort((a, b) => peso(a.id) - peso(b.id)).slice(0, 4) : abas;
  const quem = `${ROT_PERFIL[u.perfil]} · mat. ${u.mat}${subs.length ? ` · substituindo ${subs.map((s) => nomeU(st, s.titular)).join(", ")}` : ""}`;
  const sairAgora = async () => (await desligarAvisosAoSair(), sair());
  const pedirSaida = () =>
    loja.pendentes
      ? abrirJanela({ titulo: "Sair com envios pendentes?", corpo: <p>Há {loja.pendentes} envio(s) que ainda não subiram. Eles ficam guardados neste aparelho e sobem quando você entrar de novo.</p>, ok: "Sair", perigo: true, aoConfirmar: () => void sairAgora() })
      : void sairAgora();

  const Sinal = () => (
    <span role="status" title={online ? "Conectado" : "Sem sinal"} className={`sinal ${!online ? "off" : loja.pendentes ? "envio" : ""}`}>
      {!online ? <CloudOff size={15} /> : loja.pendentes ? <CloudUpload size={15} /> : <Cloud size={15} />}
      {!online ? <span>Sem sinal</span> : loja.pendentes ? <span><span className="so-desktop">A enviar </span>{loja.pendentes}</span> : <span className="so-desktop">Em dia</span>}
    </span>
  );

  return (
    <>
      <header className="topo">
        <div className="wrap gutter">
          <div className="topo-in">
            <div className="marca">
              <Logo />
              <span className="sep so-desktop" />
              <div className="so-desktop">
                {APP_NOME}
                <small>Limpebras SP</small>
              </div>
            </div>
            <span className="esp" />
            <Sinal />
            <button className="btn-topo" aria-label={`Comunicados: ${nCom} não lidos`} title="Comunicados" onClick={() => ir("com")}>
              <Megaphone size={18} />
              {nCom > 0 && <span className="badge turq">{nCom}</span>}
            </button>
            <button className="btn-topo" aria-label={`Notificações: ${nNot} não lidas`} title="Notificações" onClick={() => ir("notif")}>
              <Bell size={18} />
              {nNot > 0 && <span className="badge">{nNot}</span>}
            </button>
            <Suspenso rotulo="Menu da conta" alinhar="dir" gatilho={(ab) => (
              <>
                <span className="avatar" aria-hidden>{iniciais(u.nome)}</span>
                <span className="quem so-desktop"><b>{u.nome}</b>{ROT_PERFIL[u.perfil]}</span>
                <ChevronDown size={16} className={`seta ${ab ? "aberta" : ""}`} aria-hidden />
              </>
            )}>
              {(fechar) => (
                <>
                  <div className="susp-cab">
                    <span className="avatar" style={{ width: 44, height: 44 }} aria-hidden>{iniciais(u.nome)}</span>
                    <div className="min-w-0"><b>{u.nome}</b><span>{quem}</span></div>
                  </div>
                  <button role="menuitem" onClick={() => (fechar(), ir("notif"))}><Bell size={17} /> Notificações {nNot > 0 && <em>{nNot}</em>}</button>
                  <button role="menuitem" onClick={() => (fechar(), ir("com"))}><Megaphone size={17} /> Comunicados {nCom > 0 && <em className="turq">{nCom}</em>}</button>
                  {itens.some((i) => i.id === "r-config") && <button role="menuitem" onClick={() => (fechar(), ir("r-config"))}><Settings size={17} /> Configurações</button>}
                  <hr />
                  <div className="menu-tema"><span className="rotulo">Aparência</span><SeletorTema /></div>
                  <hr />
                  <button role="menuitem" className="perigo" onClick={() => (fechar(), pedirSaida())}><LogOut size={17} /> Sair</button>
                </>
              )}
            </Suspenso>
            <button className="btn-topo so-celular" aria-label="Menu" onClick={() => setMenu(true)}><Menu size={18} /></button>
          </div>
          <nav className="nav so-desktop" aria-label="Menu">
            {navDesk.map((e) =>
              "grupo" in e ? (
                <Suspenso key={e.grupo.rotulo} rotulo={e.grupo.rotulo} className="nav-susp" gatilho={(ab) => (
                  <span className={`nav-b ${e.itens.some((i) => i.id === ativo) ? "ativo" : ""}`}>
                    {e.grupo.rotulo}
                    <ChevronDown size={15} className={`seta ${ab ? "aberta" : ""}`} aria-hidden />
                  </span>
                )}>
                  {(fechar) => e.itens.map((i) => {
                    const I = icone(i.id);
                    return <button key={i.id} role="menuitem" className={ativo === i.id ? "ativo" : ""} onClick={() => (fechar(), ir(i.id))}><I size={17} /> {i.rotulo}</button>;
                  })}
                </Suspenso>
              ) : (
                <button key={e.item.id} className={ativo === e.item.id ? "ativo" : ""} aria-current={ativo === e.item.id ? "page" : undefined} onClick={() => ir(e.item.id)}>
                  {e.item.rotulo}
                </button>
              ),
            )}
          </nav>
        </div>
      </header>

      <main className="conteudo wrap gutter">
        {loja.espelho && <Aviso tom="alerta"><b>Modo consulta.</b> Você está vendo o sistema como {u.nome}. Os dados são reais, e nenhuma alteração é gravada.</Aviso>}
        {!online && <Aviso tom="alerta">Sem sinal. Você pode preencher e aprovar; o envio acontece sozinho quando a conexão voltar.</Aviso>}
        {loja.rejeitadas.map((r) => (
          <Aviso key={r.seq} tom="bad">
            Um envio feito sem sinal foi recusado: {r.erro} {"lote" in r.acao && "data" in r.acao ? `(Lote ${r.acao.lote}, ${fmtEm(r.acao.data as string)})` : ""}
            <button className="ml-2 underline" onClick={() => void descartarRejeitada(r.seq!)}>Entendi, descartar</button>
          </Aviso>
        ))}
        {v === itens[0]!.id && !loja.espelho && <ConviteAvisos />}
        {v === "r-usuarios" ? <Usuarios {...t} acessos={loja.acessos} espelhos={loja.espelhos} /> : Vista && <Vista key={v} {...t} />}
      </main>

      <nav className="barra-app" aria-label="Menu principal">
        {naBarra.map((i) => {
          const I = icone(i.id);
          return (
            <button key={i.id} className={ativo === i.id ? "ativo" : ""} aria-current={ativo === i.id ? "page" : undefined} onClick={() => ir(i.id)}>
              <I size={21} />
              <span className="r">{CURTO[i.rotulo] ?? i.rotulo}</span>
            </button>
          );
        })}
        {abas.length > naBarra.length && (
          <button className={!naBarra.some((i) => i.id === ativo) && abas.some((i) => i.id === ativo) ? "ativo" : ""} onClick={() => setMenu(true)}>
            <Menu size={21} />
            <span className="r">Mais</span>
          </button>
        )}
      </nav>

      <Folha aberta={menu} aoFechar={fecharMenu} titulo="Menu">
        <div className="flex items-center gap-3">
          <span className="avatar" style={{ width: 44, height: 44 }} aria-hidden>{iniciais(u.nome)}</span>
          <div className="min-w-0">
            <b>{u.nome}</b>
            <p className="pequeno muted">{quem}</p>
          </div>
        </div>
        <div className="flex flex-col">
          {itens.map((i) => {
            const I = icone(i.id);
            return (
              <button key={i.id} className={`item ${ativo === i.id ? "ativo" : ""}`} onClick={() => (setMenu(false), ir(i.id))}>
                <span className="ic"><I size={19} /></span>
                <span className="flex-1">{i.rotulo}</span>
                {i.id === "com" && nCom > 0 && <span className="tag-n">{nCom}</span>}
              </button>
            );
          })}
        </div>
        <div className="rodape-acoes">
          <Button variant="secondary" icone={X} onPress={() => setMenu(false)}>Fechar</Button>
          <Button variant="danger-soft" onPress={() => (setMenu(false), pedirSaida())}><LogOut size={16} /> Sair</Button>
        </div>
      </Folha>
    </>
  );
}
