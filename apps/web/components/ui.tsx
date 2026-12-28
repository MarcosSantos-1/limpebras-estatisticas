"use client";

/* Componentes do app: botões com ícone e efeitos, campos do HeroUI (seleção, data e hora sem controles nativos),
   cartões, indicadores, tabelas que viram cartões no celular, janelas, folhas e esqueletos de carregamento. */

import { Calendar, DateField, DatePicker, Label, ListBox, Select, TimeField } from "@heroui/react";
import { parseDate, parseTime } from "@internationalized/date";
import { type Tom, buscaCasa, codigo, type Estado } from "@limpebras/domain";
import {
  AlertTriangle, ArrowLeft, BarChart3, Bell, CalendarCheck, CalendarDays, Check, CheckCheck, CheckCircle2, ChevronDown, ClipboardCheck, Clock, Copy, Download, ExternalLink, Eye, FileSpreadsheet, FileText, History, Hourglass, Info, KeyRound, Loader2, Lock, LogIn, LogOut, type LucideIcon,
  MailCheck, MapPin, Megaphone, MessageSquare, Pencil, PartyPopper, Paperclip, Phone, Plus, Receipt, RefreshCw, Save, Search, Send, ShieldAlert, Smartphone, Trash2, TreePalm, Undo2, Unlock, UserCog, Users, X, XCircle, Inbox,
} from "lucide-react";
import { Children, isValidElement, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";

export type Opcao = { id: string; rotulo: string };

/* ---------- ícones escolhidos pelo texto, para os botões, cartões e indicadores ganharem ícone sem repetir código ---------- */
const TEMAS: [RegExp, LucideIcon][] = [
  [/importar|anexar|enviar arquivo|enviando arquivo|planilha: /, Paperclip],
  [/pdf/, FileText],
  [/excel|xlsx|planilha/, FileSpreadsheet],
  [/baixar|exportar|download/, Download],
  [/salvar/, Save],
  [/marcar todas/, CheckCheck],
  [/instalar/, Smartphone],
  [/revisar e enviar|enviar|envio|enviados|enviaram/, Send],
  [/desbloquear|liberar/, Unlock],
  [/bloquear/, Lock],
  [/c[óo]digo/, KeyRound],
  [/aprova|confirmar|gravar|entendi|criar senha|finalizar|finalizada/, Check],
  [/devolv|reabrir|reaberta/, Undo2],
  [/voltar/, ArrowLeft],
  [/descartar|remover|excluir|cancelar f|apagar/, Trash2],
  [/cancelar|fechar|encerrar|agora n[ãa]o/, X],
  [/nov[oa]\b|adicionar|mais uma|cadastrar/, Plus],
  [/conferir|conferência/, ClipboardCheck],
  [/preencher|preenchimento/, ClipboardCheck],
  [/acompanhar|acompanhamento|abrir|ver e|analis/, ExternalLink],
  [/contato/, Phone],
  [/observa[çc][ãa]o/, MessageSquare],
  [/copiar|cabeçalho/, Copy],
  [/mostrar mais/, ChevronDown],
  [/alterar|corrigir|registrar|editar/, Pencil],
  [/tentar de novo|trocar|atualizar/, RefreshCw],
  [/sair/, LogOut],
  [/entrar/, LogIn],
  [/cart[ãa]o|entregas|em atraso/, Clock],
  [/vencimento|experi[êe]ncia|per[íi]odo/, CalendarCheck],
  [/reembolso|solicita/, Receipt],
  [/colaborador|equipe|destinat|usu[áa]rio|pessoa/, Users],
  [/lote/, MapPin],
  [/pend[êe]nc|pendente|aguard|rascunho/, Hourglass],
  [/alerta|falta|consec|tentativa|bloquead/, AlertTriangle],
  [/presen[çc]a|an[áa]lise|relat[óo]rio/, BarChart3],
  [/f[ée]rias/, TreePalm],
  [/feriado/, PartyPopper],
  [/hoje|m[êe]s|competência|calend/, CalendarDays],
  [/hist[óo]rico|audit/, History],
  [/comunicado/, Megaphone],
  [/notifica/, Bell],
  [/leram|lidos|lida/, MailCheck],
  [/permiss|acesso/, UserCog],
  [/busca|buscar|procur/, Search],
  [/conectado|em dia/, CheckCircle2],
];
export function iconeDe(texto: string): LucideIcon | undefined {
  const t = texto.toLowerCase();
  return TEMAS.find(([r]) => r.test(t))?.[1];
}
const textoDe = (n: ReactNode): string => (typeof n === "string" || typeof n === "number" ? String(n) : Array.isArray(n) ? n.map(textoDe).join("") : "");
/** Texto de qualquer conteúdo de célula (inclui filhos de elementos e o código de <Cod>), para buscar e ordenar. */
function textoProfundo(n: ReactNode): string {
  if (n === null || n === undefined || typeof n === "boolean") return "";
  if (typeof n === "string" || typeof n === "number") return String(n);
  if (Array.isArray(n)) return n.map(textoProfundo).join(" ");
  if (isValidElement(n)) {
    const p = n.props as { children?: ReactNode; cod?: string; titulo?: string };
    return [p.cod, textoProfundo(Children.toArray(p.children) as ReactNode)].filter(Boolean).join(" ");
  }
  return "";
}
const semAcento = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

type Variante = "primary" | "secondary" | "tertiary" | "ghost" | "danger" | "danger-soft";
export function Button({
  children, onPress, variant = "primary", size, isDisabled, isIconOnly, fullWidth, className = "", type = "button", icone, semIcone, ...resto
}: {
  children?: ReactNode; onPress?: () => unknown; variant?: Variante; size?: "sm" | "md" | "lg"; isDisabled?: boolean; isIconOnly?: boolean; fullWidth?: boolean;
  className?: string; type?: "button" | "submit"; icone?: LucideIcon; semIcone?: boolean; "aria-label"?: string;
}) {
  const [ocupado, setOcupado] = useState(false);
  const vivo = useRef(true);
  useEffect(() => () => void (vivo.current = false), []);
  const v = { primary: "prim", secondary: "", tertiary: "", ghost: "sem-borda", danger: "perigo cheio", "danger-soft": "perigo" }[variant];
  const s = size === "sm" ? "mini" : size === "lg" ? "grande" : "";
  const Ic = semIcone ? undefined : (icone ?? iconeDe(textoDe(children)));
  async function clicar() {
    if (!onPress || ocupado) return;
    // Ações assíncronas mostram um indicador de espera e não deixam clicar duas vezes.
    const r = onPress();
    if (r && typeof (r as Promise<unknown>).then === "function") {
      setOcupado(true);
      try {
        await r;
      } finally {
        if (vivo.current) setOcupado(false);
      }
    }
  }
  const tam = size === "lg" ? 22 : size === "sm" ? 15 : 17;
  return (
    <button type={type} disabled={isDisabled} aria-busy={ocupado || undefined} onClick={onPress ? () => void clicar() : undefined} className={["btn", v, s, isIconOnly && "icone", fullWidth && "largo", className].filter(Boolean).join(" ")} {...resto}>
      {ocupado ? <Loader2 size={tam} className="giro" /> : Ic && <Ic size={tam} aria-hidden />}
      {children}
    </button>
  );
}

/** Rótulo em cima do campo. */
const Campo = ({ rotulo, id, children, className = "" }: { rotulo?: string; id: string; children: ReactNode; className?: string }) => (
  <div className={`campo ${className}`}>
    {rotulo && <label htmlFor={id}>{rotulo}</label>}
    {children}
  </div>
);

/** Tela de celular? (mesmo corte do CSS) */
export const useCelular = () =>
  useSyncExternalStore(
    (f) => {
      const m = matchMedia("(max-width: 899px)");
      m.addEventListener("change", f);
      return () => m.removeEventListener("change", f);
    },
    () => matchMedia("(max-width: 899px)").matches,
    () => false,
  );

export type OpcaoFolha = Opcao & { nome?: string };
/**
 * No computador, o seletor comum. No celular, um botão que abre uma folha de baixo para cima (estilo iPhone):
 * nome da pessoa em destaque, opções grandes lado a lado e "Cancelar" separado, sem rolagem interna.
 */
export function EscolhaFolha({ titulo, subtitulo, rotulo, valor, opcoes, onChange, vazio = "Escolher situação", chip, desativado }: {
  titulo: string; subtitulo?: string; rotulo?: string; valor: string; opcoes: OpcaoFolha[]; onChange: (v: string) => void; vazio?: string; chip?: (id: string) => ReactNode; desativado?: boolean;
}) {
  const celular = useCelular();
  const [aberta, setAberta] = useState(false);
  useEffect(() => {
    if (!aberta) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setAberta(false);
    addEventListener("keydown", esc);
    document.body.style.overflow = "hidden";
    return () => {
      removeEventListener("keydown", esc);
      document.body.style.overflow = "";
    };
  }, [aberta]);
  if (!celular) return <Escolha rotulo={rotulo} valor={valor} opcoes={opcoes} vazio={vazio === "Escolher situação" ? "— escolha —" : vazio} onChange={onChange} desativado={desativado} />;
  const atual = opcoes.find((o) => o.id === valor);
  return (
    <div className="campo">
      {rotulo && <span>{rotulo}</span>}
      <button type="button" className={`gatilho-folha ${atual ? "" : "vazio"}`} disabled={desativado} onClick={() => setAberta(true)} aria-haspopup="dialog">
        {atual ? (
          <>
            {chip?.(atual.id)}
            <span className="gf-nome">{atual.nome ?? atual.rotulo}</span>
          </>
        ) : (
          <span className="gf-nome">{vazio}</span>
        )}
        <ChevronDown size={18} aria-hidden />
      </button>
      {aberta &&
        createPortal(
          <div className="folha-ios-fundo" onClick={() => setAberta(false)}>
            <div className="folha-ios" role="dialog" aria-modal="true" aria-label={titulo} onClick={(e) => e.stopPropagation()}>
              <div className="fi-painel">
                <span className="fi-alca" aria-hidden />
                <div className="fi-cab">
                  <b>{titulo}</b>
                  {subtitulo && <span>{subtitulo}</span>}
                </div>
                <div className="fi-grade">
                  {opcoes.map((o) => (
                    <button key={o.id} type="button" className={`fi-op ${o.id === valor ? "sel" : ""}`} aria-pressed={o.id === valor} onClick={() => (onChange(o.id), setAberta(false))}>
                      {chip?.(o.id)}
                      <span>{o.nome ?? o.rotulo}</span>
                      {o.id === valor && <Check size={18} className="fi-ck" aria-hidden />}
                    </button>
                  ))}
                </div>
              </div>
              <button type="button" className="fi-cancelar" onClick={() => setAberta(false)}>Cancelar</button>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}

export function Escolha({ rotulo, valor, opcoes, onChange, vazio, className = "", desativado }: { rotulo?: string; valor: string; opcoes: Opcao[]; onChange: (v: string) => void; vazio?: string; className?: string; desativado?: boolean }) {
  // O HeroUI não aceita id vazio: "~" representa a opção vazia ("Todos").
  const lista = vazio ? [{ id: "~", rotulo: vazio }, ...opcoes] : opcoes;
  return (
    <Select
      aria-label={rotulo ?? vazio ?? "Escolha"}
      placeholder={vazio ?? "Escolha"}
      className={className || "w-full"}
      isDisabled={desativado}
      value={valor || (vazio ? "~" : null)}
      onChange={(v) => onChange(v === "~" || v === null ? "" : String(v))}
    >
      {rotulo && <Label>{rotulo}</Label>}
      <Select.Trigger>
        <Select.Value />
        <Select.Indicator />
      </Select.Trigger>
      <Select.Popover>
        <ListBox>
          {lista.map((o) => (
            <ListBox.Item key={o.id} id={o.id} textValue={o.rotulo}>
              {o.rotulo}
              <ListBox.ItemIndicator />
            </ListBox.Item>
          ))}
        </ListBox>
      </Select.Popover>
    </Select>
  );
}

export function Data({ rotulo, valor, onChange, max, min, className = "" }: { rotulo?: string; valor: string; onChange: (v: string) => void; max?: string; min?: string; className?: string }) {
  const limites = { maxValue: max ? parseDate(max) : undefined, minValue: min ? parseDate(min) : undefined };
  return (
    <DatePicker aria-label={rotulo ?? "Data"} className={className || "w-full"} value={valor ? parseDate(valor) : null} onChange={(v) => v && onChange(v.toString())} {...limites}>
      {rotulo && <Label>{rotulo}</Label>}
      <DateField.Group fullWidth>
        <DateField.Input>{(s) => <DateField.Segment segment={s} />}</DateField.Input>
        <DateField.Suffix>
          <DatePicker.Trigger>
            <DatePicker.TriggerIndicator />
          </DatePicker.Trigger>
        </DateField.Suffix>
      </DateField.Group>
      <DatePicker.Popover>
        <Calendar aria-label="Escolher o dia" {...limites}>
          <Calendar.Header>
            <Calendar.NavButton slot="previous" />
            <Calendar.Heading />
            <Calendar.NavButton slot="next" />
          </Calendar.Header>
          <Calendar.Grid>
            <Calendar.GridHeader>{(d) => <Calendar.HeaderCell>{d}</Calendar.HeaderCell>}</Calendar.GridHeader>
            <Calendar.GridBody>{(d) => <Calendar.Cell date={d} />}</Calendar.GridBody>
          </Calendar.Grid>
        </Calendar>
      </DatePicker.Popover>
    </DatePicker>
  );
}

export function Hora({ rotulo, valor, onChange }: { rotulo: string; valor: string; onChange: (v: string) => void }) {
  return (
    <TimeField aria-label={rotulo} className="w-full" hourCycle={24} value={valor ? parseTime(valor) : null} onChange={(v) => onChange(v ? v.toString().slice(0, 5) : "")}>
      <Label>{rotulo}</Label>
      <TimeField.Group fullWidth>
        <TimeField.Input>{(s) => <TimeField.Segment segment={s} />}</TimeField.Input>
      </TimeField.Group>
    </TimeField>
  );
}

export function Texto({ rotulo, valor, onChange, tipo = "text", dica, className = "", modo, auto, icone: Ic }: { rotulo?: string; valor: string; onChange: (v: string) => void; tipo?: string; dica?: string; className?: string; modo?: "numeric" | "decimal"; auto?: string; icone?: LucideIcon }) {
  const id = useId();
  return (
    <Campo rotulo={rotulo} id={id} className={className}>
      <div className={Ic ? "campo-icone" : undefined}>
        {Ic && <Ic size={17} aria-hidden />}
        <input id={id} type={tipo} aria-label={rotulo ? undefined : (dica ?? "Texto")} value={valor} placeholder={dica} inputMode={modo} autoComplete={auto ?? "off"} onChange={(e) => onChange(e.target.value)} />
      </div>
    </Campo>
  );
}

export function Area({ rotulo, valor, onChange, linhas = 3, dica }: { rotulo: string; valor: string; onChange: (v: string) => void; linhas?: number; dica?: string }) {
  const id = useId();
  return (
    <Campo rotulo={rotulo} id={id}>
      <textarea id={id} rows={linhas} value={valor} placeholder={dica} onChange={(e) => onChange(e.target.value)} />
    </Campo>
  );
}

/** Botão que abre um arquivo do aparelho (até 15 MB). */
export function Arquivo({ rotulo, aceita, onArquivo }: { rotulo: string; aceita: string; onArquivo: (f: File) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  const [grande, setGrande] = useState(false);
  return (
    <>
      <input ref={ref} type="file" hidden accept={aceita} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (!f) return; setGrande(f.size > 15 * 1048576); if (f.size <= 15 * 1048576) onArquivo(f); }} />
      <Button variant="secondary" onPress={() => ref.current?.click()}>{rotulo}</Button>
      {grande && <span className="msg-erro" role="alert">Arquivo maior que 15 MB.</span>}
    </>
  );
}
export function Marca({ rotulo, marcado, onChange, desativado, children }: { rotulo?: string; marcado: boolean; onChange: (v: boolean) => void; desativado?: boolean; children?: ReactNode }) {
  return (
    <label className="marca-campo">
      <input type="checkbox" className="chk" aria-label={children ? undefined : (rotulo ?? "Selecionar")} checked={marcado} disabled={desativado} onChange={(e) => onChange(e.target.checked)} />
      {children}
    </label>
  );
}

const PILL: Record<Tom, string> = { neutro: "neutro", info: "info", alerta: "alerta", ok: "ok", bad: "bad" };
const ICONE_TOM: Record<Tom, LucideIcon> = { neutro: Info, info: Info, alerta: AlertTriangle, ok: CheckCircle2, bad: XCircle };
export const Etiqueta = ({ tom = "neutro", children, titulo }: { tom?: Tom; children: ReactNode; titulo?: string }) => (
  <span title={titulo} className={`pill ${PILL[tom]}`}>{children}</span>
);
export const Aviso = ({ tom = "info", children }: { tom?: Tom; children: ReactNode }) => {
  const Ic = ICONE_TOM[tom];
  return (
    <div role={tom === "bad" ? "alert" : "status"} className={`aviso ${tom}`}>
      <span className="aviso-ic"><Ic size={18} aria-hidden /></span>
      <div className="aviso-tx">{children}</div>
    </div>
  );
};

export function Cod({ st, cod }: { st: Estado; cod?: string }) {
  if (!cod) return <span className="muted">—</span>;
  const c = codigo(st, cod);
  return <span title={c?.nome} className={`cod ${c?.cor ?? "neutro"}`}>{cod}</span>;
}

export const Cartao = ({ titulo, acao, children, className = "", icone }: { titulo?: ReactNode; acao?: ReactNode; children: ReactNode; className?: string; icone?: LucideIcon }) => {
  const Ic = icone ?? (typeof titulo === "string" ? (iconeDe(titulo) ?? FileText) : FileText);
  return (
    <section className={`card ${className}`}>
      {(titulo || acao) && (
        <div className="card-cab">
          <h2>
            <span className="icone-tit"><Ic size={17} aria-hidden /></span>
            {titulo}
          </h2>
          {acao}
        </div>
      )}
      {children}
    </section>
  );
};

export const Titulo = ({ children, sub, acao }: { children: ReactNode; sub?: ReactNode; acao?: ReactNode }) => (
  <div className="cab">
    <div className="min-w-0">
      <h1>{children}</h1>
      {sub && <p className="muted mt-1">{sub}</p>}
    </div>
    {acao}
  </div>
);

export const Filtros = ({ children }: { children: ReactNode }) => <div className="filtros">{children}</div>;

const TONS_KPI = ["k-azul", "k-violeta", "k-verde", "k-ambar", "k-rosa"];
function tomKpi(rotulo: string, i: number, alerta?: boolean) {
  const r = rotulo.toLowerCase();
  if (alerta) return /falta|consec|tentativa|devolv/.test(r) ? "k-rosa" : "k-ambar";
  if (/enviad|enviaram|leram|final/.test(r)) return "k-verde";
  if (/colab|lotes|destinat/.test(r)) return "k-azul";
  if (/aguard|acomp|reemb/.test(r)) return "k-violeta";
  return TONS_KPI[i % TONS_KPI.length]!;
}
export const Indicadores = ({ itens }: { itens: [string, ReactNode, boolean?][] }) => (
  <div className="kpis">
    {itens.map(([r, v, alerta], i) => {
      const Ic = iconeDe(r) ?? BarChart3;
      return (
        <div key={r} className={`kpi ${tomKpi(r, i, alerta)} ${alerta ? "alerta" : ""}`}>
          <span className="ic"><Ic size={18} aria-hidden /></span>
          <div className="rotulo">{r}</div>
          <div className="v">{v}</div>
        </div>
      );
    })}
  </div>
);

export const Vazio = ({ children, icone: Ic = Inbox }: { children: ReactNode; icone?: LucideIcon }) => (
  <div className="vazio">
    <span className="ic-vazio"><Ic size={26} aria-hidden /></span>
    <p>{children}</p>
  </div>
);

/** No computador é uma tabela; no celular cada linha vira um cartão com os rótulos ao lado, sem rolagem lateral.
 *  Tem busca (acima de 8 linhas) e ordenação ao tocar no título da coluna. */
export function Tabela({ cab, linhas, vazio = "Nada encontrado.", pagina = 100, busca }: { cab: ReactNode[]; linhas: { key: string; cel: ReactNode[]; classe?: string; /** Fica no topo mesmo quando a lista é reordenada. */ fixa?: boolean }[]; vazio?: string; pagina?: number; busca?: boolean }) {
  const [max, setMax] = useState(pagina);
  const [q, setQ] = useState("");
  const [ord, setOrd] = useState<{ col: number; desc: boolean } | null>(null);
  const textos = useMemo(() => linhas.map((l) => l.cel.map(textoProfundo)), [linhas]);
  const comBusca = busca ?? linhas.length > 8;
  const idx = useMemo(() => {
    let r = linhas.map((_, i) => i);
    const t = semAcento(q.trim());
    if (t) r = r.filter((i) => semAcento(textos[i]!.join(" ")).includes(t));
    if (ord) r.sort((x, y) => Number(!!linhas[y]!.fixa) - Number(!!linhas[x]!.fixa) || textos[x]![ord.col]!.localeCompare(textos[y]![ord.col]!, "pt-BR", { numeric: true }) * (ord.desc ? -1 : 1));
    return r;
  }, [linhas, textos, q, ord]);
  if (!linhas.length) return <Vazio>{vazio}</Vazio>;
  const ordenaveis = cab.map((c, i) => typeof c === "string" && c !== "" && linhas.some((l) => textos[linhas.indexOf(l)]![i] !== ""));
  return (
    <>
      {comBusca && (
        <div className="barra-busca">
          <div className="campo-icone">
            <Search size={17} aria-hidden />
            <input value={q} onChange={(e) => { setQ(e.target.value); setMax(pagina); }} placeholder="Buscar nesta lista…" aria-label="Buscar nesta lista" />
          </div>
          <span className="pequeno muted" aria-live="polite">{idx.length === linhas.length ? `${linhas.length} itens` : `${idx.length} de ${linhas.length}`}</span>
        </div>
      )}
      <div className="rol">
        <table className="t">
          <thead>
            <tr>
              {cab.map((c, i) => (
                <th key={i} aria-sort={ord?.col === i ? (ord.desc ? "descending" : "ascending") : undefined}>
                  {ordenaveis[i] ? (
                    <button type="button" className="th-ord" onClick={() => setOrd(ord?.col === i ? (ord.desc ? null : { col: i, desc: true }) : { col: i, desc: false })}>
                      {c}
                      <span aria-hidden className={ord?.col === i ? "on" : ""}>{ord?.col === i ? (ord.desc ? "↓" : "↑") : "↕"}</span>
                    </button>
                  ) : c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {idx.slice(0, max).map((i) => (
              <tr key={linhas[i]!.key} className={linhas[i]!.classe}>{linhas[i]!.cel.map((c, k) => <td key={k} data-label={typeof cab[k] === "string" ? cab[k] : ""}>{c}</td>)}</tr>
            ))}
          </tbody>
        </table>
        {!idx.length && <Vazio icone={Search}>Nada encontrado para “{q}”.</Vazio>}
      </div>
      {idx.length > max && (
        <Button variant="secondary" className="mt-3" onPress={() => setMax(max + pagina)}>
          Mostrar mais ({idx.length - max} restantes)
        </Button>
      )}
    </>
  );
}

/** Menu suspenso (seções do menu e conta do usuário). Fecha ao clicar fora ou com Esc. */
export function Suspenso({ gatilho, children, alinhar = "esq", className = "", rotulo }: { gatilho: (aberto: boolean) => ReactNode; children: (fechar: () => void) => ReactNode; alinhar?: "esq" | "dir"; className?: string; rotulo: string }) {
  const [aberto, setAberto] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!aberto) return;
    const fora = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setAberto(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setAberto(false);
    document.addEventListener("pointerdown", fora);
    addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", fora);
      removeEventListener("keydown", esc);
    };
  }, [aberto]);
  return (
    <div ref={ref} className={`susp ${className}`}>
      <button type="button" className="susp-gatilho" aria-haspopup="menu" aria-expanded={aberto} aria-label={rotulo} onClick={() => setAberto(!aberto)}>{gatilho(aberto)}</button>
      {aberto && <div role="menu" className={`susp-menu ${alinhar}`}>{children(() => setAberto(false))}</div>}
    </div>
  );
}

export const Abas = ({ itens, atual, onChange }: { itens: Opcao[]; atual: string; onChange: (v: string) => void }) => (
  <div role="tablist" className="abas">
    {itens.map((o) => (
      <button key={o.id} role="tab" aria-selected={o.id === atual} className={o.id === atual ? "ativo" : ""} onClick={() => onChange(o.id)}>
        {o.rotulo}
      </button>
    ))}
  </div>
);

/** Busca por matrícula ou nome, sem despejar mil nomes numa lista. */
export function BuscaPessoa({ rotulo, pessoas, valor, onChange }: { rotulo: string; pessoas: { mat: string; nome: string; extra?: string }[]; valor: string; onChange: (mat: string) => void }) {
  const [q, setQ] = useState("");
  const escolhida = pessoas.find((p) => p.mat === valor);
  if (escolhida)
    return (
      <div className="campo">
        <span>{rotulo}</span>
        <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--line)] bg-[var(--surface2)] px-3 py-1.5 text-sm font-normal">
          <span><b className="mat">{escolhida.mat}</b> · {escolhida.nome}</span>
          <Button size="sm" variant="secondary" onPress={() => { onChange(""); setQ(""); }}>Trocar</Button>
        </div>
      </div>
    );
  const achados = q.trim() ? pessoas.filter((p) => buscaCasa(p.mat, p.nome, q)).slice(0, 8) : [];
  return (
    <div className="flex flex-col gap-1">
      <Texto rotulo={rotulo} valor={q} onChange={setQ} dica="Matrícula ou nome" icone={Search} />
      {achados.map((p) => (
        <button type="button" key={p.mat} onClick={() => onChange(p.mat)} className="rounded-xl px-3 py-2 text-left text-sm transition hover:bg-[var(--azul-claro)]">
          <b className="mat">{p.mat}</b> · {p.nome} {p.extra && <span className="muted">({p.extra})</span>}
        </button>
      ))}
      {q.trim() && !achados.length && <p className="px-3 text-sm muted">Nenhum colaborador encontrado.</p>}
    </div>
  );
}

/* ---------- esqueletos de carregamento ---------- */
export const Esqueleto = ({ className = "" }: { className?: string }) => <div className={`skel ${className}`} aria-hidden />;
export function TelaEsqueleto() {
  return (
    <div className="skel-tela" role="status" aria-label="Carregando">
      <Esqueleto className="titulo-s" />
      <div className="kpis">
        {[0, 1, 2, 3].map((i) => <Esqueleto key={i} className="kpi-s" />)}
      </div>
      <Esqueleto className="card-s" />
      <Esqueleto className="card-s" />
    </div>
  );
}

/* ---------- janela de confirmação e formulários curtos ---------- */
export type CampoJanela =
  | { k: string; tipo: "texto" | "area" | "data" | "hora"; rotulo: string; inicial?: string; dica?: string; max?: string }
  | { k: string; tipo: "escolha"; rotulo: string; opcoes: Opcao[]; inicial?: string; vazio?: string }
  | { k: string; tipo: "marca"; rotulo: string; inicial?: string }
  | { k: string; tipo: "lista"; rotulo: string; opcoes: Opcao[]; inicial?: string };
type Pedido = { titulo: string; corpo?: ReactNode; campos?: CampoJanela[]; ok?: string; perigo?: boolean; aoConfirmar?: (v: Record<string, string>) => unknown };

let pedido: (Pedido & { n: number }) | null = null;
let serie = 0;
const ouvintes = new Set<() => void>();
export function abrirJanela(p: Pedido | null) {
  pedido = p && { ...p, n: ++serie };
  ouvintes.forEach((f) => f());
}
export const campoMotivo = (rotulo = "Motivo"): CampoJanela => ({ k: "motivo", tipo: "area", rotulo });

function Formulario({ p }: { p: Pedido }) {
  const [v, setV] = useState<Record<string, string>>(() => Object.fromEntries((p.campos ?? []).map((c) => [c.k, c.inicial ?? ""])));
  const [ocupado, setOcupado] = useState(false);
  const por = (k: string) => (x: string) => setV((a) => ({ ...a, [k]: x }));
  async function confirmar() {
    setOcupado(true);
    const n = serie;
    // Quem devolve `false` (ou um erro) mantém a janela aberta.
    const r = await p.aoConfirmar?.(v);
    setOcupado(false);
    if (n === serie && r !== false && !(r && typeof r === "object" && "erro" in r && r.erro)) abrirJanela(null);
  }
  const Ic = p.perigo ? AlertTriangle : (iconeDe(p.titulo) ?? (p.campos?.length ? Pencil : Info));
  return (
    <>
      <div className="modal-cab">
        <span className="icone-tit"><Ic size={22} aria-hidden /></span>
        <h2 id="janela-titulo" className="text-lg">{p.titulo}</h2>
      </div>
      <div className="flex flex-col gap-3 text-sm">
        {p.corpo}
        {p.campos?.map((c) => {
          if (c.tipo === "escolha") return <Escolha key={c.k} rotulo={c.rotulo} opcoes={c.opcoes} vazio={c.vazio} valor={v[c.k] ?? ""} onChange={por(c.k)} />;
          if (c.tipo === "area") return <Area key={c.k} rotulo={c.rotulo} valor={v[c.k] ?? ""} onChange={por(c.k)} dica={c.dica} />;
          if (c.tipo === "data") return <Data key={c.k} rotulo={c.rotulo} valor={v[c.k] ?? ""} onChange={por(c.k)} max={c.max} />;
          if (c.tipo === "hora") return <Hora key={c.k} rotulo={c.rotulo} valor={v[c.k] ?? ""} onChange={por(c.k)} />;
          if (c.tipo === "marca")
            return (
              <Marca key={c.k} rotulo={c.rotulo} marcado={v[c.k] === "sim"} onChange={(x) => por(c.k)(x ? "sim" : "")}>
                <span>{c.rotulo}</span>
              </Marca>
            );
          if (c.tipo === "lista") {
            const sel = (v[c.k] ?? "").split(",").filter(Boolean);
            return (
              <div key={c.k} className="flex flex-col gap-1">
                <Marca rotulo="Marcar todos" marcado={sel.length === c.opcoes.length} onChange={(x) => por(c.k)(x ? c.opcoes.map((o) => o.id).join(",") : "")}>
                  <b>{c.rotulo} (marcar todos)</b>
                </Marca>
                <div className="flex max-h-48 flex-col overflow-y-auto">
                  {c.opcoes.map((o) => (
                    <Marca key={o.id} rotulo={o.rotulo} marcado={sel.includes(o.id)} onChange={(x) => por(c.k)((x ? [...sel, o.id] : sel.filter((i) => i !== o.id)).join(","))}>
                      <span>{o.rotulo}</span>
                    </Marca>
                  ))}
                </div>
              </div>
            );
          }
          return <Texto key={c.k} rotulo={c.rotulo} valor={v[c.k] ?? ""} onChange={por(c.k)} dica={c.dica} />;
        })}
      </div>
      <div className="rodape-acoes" style={{ justifyContent: "flex-end" }}>
        <Button variant="secondary" icone={X} onPress={() => abrirJanela(null)}>{p.aoConfirmar ? "Cancelar" : "Fechar"}</Button>
        {p.aoConfirmar && (
          <Button variant={p.perigo ? "danger" : "primary"} icone={p.perigo ? Trash2 : Check} isDisabled={ocupado} onPress={confirmar}>{p.ok ?? "Confirmar"}</Button>
        )}
      </div>
    </>
  );
}

export function Janela() {
  const p = useSyncExternalStore((f) => (ouvintes.add(f), () => void ouvintes.delete(f)), () => pedido, () => null);
  useEffect(() => {
    if (!p) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && abrirJanela(null);
    addEventListener("keydown", esc);
    document.body.style.overflow = "hidden";
    return () => {
      removeEventListener("keydown", esc);
      document.body.style.overflow = "";
    };
  }, [p]);
  if (!p) return null;
  return (
    <div className="fundo" onClick={() => abrirJanela(null)}>
      <div className={`modal ${p.perigo ? "perigo" : ""}`} role="dialog" aria-modal="true" aria-labelledby="janela-titulo" onClick={(e) => e.stopPropagation()}>
        <Formulario key={p.n} p={p} />
      </div>
    </div>
  );
}

/** Folha que sobe de baixo (celular) ou janela central (computador), para menus. */
export function Folha({ aberta, aoFechar, titulo, children }: { aberta: boolean; aoFechar: () => void; titulo: string; children: ReactNode }) {
  useEffect(() => {
    if (!aberta) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && aoFechar();
    addEventListener("keydown", esc);
    return () => removeEventListener("keydown", esc);
  }, [aberta, aoFechar]);
  if (!aberta) return null;
  return (
    <div className="fundo" onClick={aoFechar}>
      <div className="modal folha-menu" role="dialog" aria-modal="true" aria-label={titulo} onClick={(e) => e.stopPropagation()}>
        {children}
      </div>
    </div>
  );
}

/* ---------- avisos flutuantes ---------- */
export type AvisoTela = { texto: string; tom: "ok" | "bad" | "info" | "alerta"; n: number; titulo?: string };
const ICONE_TOAST = { ok: CheckCircle2, bad: XCircle, info: Bell, alerta: AlertTriangle } as const;
export function Toasts({ itens, aoFechar }: { itens: AvisoTela[]; aoFechar: (n: number) => void }) {
  if (!itens.length) return null;
  return (
    <div className="toasts" aria-live="polite">
      {itens.map((a) => {
        const Ic = ICONE_TOAST[a.tom];
        return (
          <div key={a.n} role={a.tom === "bad" ? "alert" : "status"} className={`aviso-flut ${a.tom}`} onClick={() => aoFechar(a.n)}>
            <span className="t-ic"><Ic size={19} aria-hidden /></span>
            <span className="t-tx">
              {a.titulo && <small>{a.titulo}</small>}
              {a.texto}
            </span>
            <span className="t-bar" style={{ animationDuration: a.tom === "bad" ? "6s" : "4s" }} />
          </div>
        );
      })}
    </div>
  );
}
