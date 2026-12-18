"use client";

/* Componentes com o visual do protótipo aprovado pelo RH (index.html): campos, botões, cartões, etiquetas e janelas.
   Seleção, data e hora usam os controles do próprio aparelho, como no protótipo: no celular abrem o seletor do sistema. */

import { type Tom, buscaCasa, codigo, type Estado } from "@limpebras/domain";
import { useEffect, useId, useState, useSyncExternalStore, type ReactNode } from "react";

export type Opcao = { id: string; rotulo: string };

type Variante = "primary" | "secondary" | "tertiary" | "ghost" | "danger" | "danger-soft";
export function Button({
  children, onPress, variant = "primary", size, isDisabled, isIconOnly, fullWidth, className = "", type = "button", ...resto
}: {
  children?: ReactNode; onPress?: () => unknown; variant?: Variante; size?: "sm" | "md" | "lg"; isDisabled?: boolean; isIconOnly?: boolean; fullWidth?: boolean;
  className?: string; type?: "button" | "submit"; "aria-label"?: string;
}) {
  const v = { primary: "prim", secondary: "", tertiary: "", ghost: "sem-borda", danger: "perigo cheio", "danger-soft": "perigo" }[variant];
  const s = size === "sm" ? "mini" : size === "lg" ? "grande" : "";
  return (
    <button type={type} disabled={isDisabled} onClick={onPress ? () => void onPress() : undefined} className={["btn", v, s, isIconOnly && "icone", fullWidth && "largo", className].filter(Boolean).join(" ")} {...resto}>
      {children}
    </button>
  );
}

/** Rótulo em cima do campo, como no protótipo. */
const Campo = ({ rotulo, id, children, className = "" }: { rotulo?: string; id: string; children: ReactNode; className?: string }) => (
  <div className={`campo ${className}`}>
    {rotulo && <label htmlFor={id}>{rotulo}</label>}
    {children}
  </div>
);

export function Escolha({ rotulo, valor, opcoes, onChange, vazio, className = "", desativado }: { rotulo?: string; valor: string; opcoes: Opcao[]; onChange: (v: string) => void; vazio?: string; className?: string; desativado?: boolean }) {
  const id = useId();
  return (
    <Campo rotulo={rotulo} id={id} className={className}>
      <select id={id} aria-label={rotulo ? undefined : (vazio ?? "Escolha")} value={valor} disabled={desativado} onChange={(e) => onChange(e.target.value)}>
        {(vazio !== undefined || !opcoes.some((o) => o.id === valor)) && <option value="">{vazio ?? "— escolha —"}</option>}
        {opcoes.map((o) => (
          <option key={o.id} value={o.id}>{o.rotulo}</option>
        ))}
      </select>
    </Campo>
  );
}

export function Data({ rotulo, valor, onChange, max, min, className = "" }: { rotulo?: string; valor: string; onChange: (v: string) => void; max?: string; min?: string; className?: string }) {
  const id = useId();
  return (
    <Campo rotulo={rotulo} id={id} className={className}>
      <input id={id} type="date" aria-label={rotulo ? undefined : "Data"} value={valor} max={max} min={min} onChange={(e) => e.target.value && onChange(e.target.value)} />
    </Campo>
  );
}

export function Hora({ rotulo, valor, onChange }: { rotulo: string; valor: string; onChange: (v: string) => void }) {
  const id = useId();
  return (
    <Campo rotulo={rotulo} id={id}>
      <input id={id} type="time" value={valor} onChange={(e) => onChange(e.target.value.slice(0, 5))} />
    </Campo>
  );
}

export function Texto({ rotulo, valor, onChange, tipo = "text", dica, className = "", modo, auto }: { rotulo?: string; valor: string; onChange: (v: string) => void; tipo?: string; dica?: string; className?: string; modo?: "numeric" | "decimal"; auto?: string }) {
  const id = useId();
  return (
    <Campo rotulo={rotulo} id={id} className={className}>
      <input id={id} type={tipo} aria-label={rotulo ? undefined : (dica ?? "Texto")} value={valor} placeholder={dica} inputMode={modo} autoComplete={auto ?? "off"} onChange={(e) => onChange(e.target.value)} />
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

export function Marca({ rotulo, marcado, onChange, desativado, children }: { rotulo?: string; marcado: boolean; onChange: (v: boolean) => void; desativado?: boolean; children?: ReactNode }) {
  return (
    <label className="marca-campo">
      <input type="checkbox" className="chk" aria-label={children ? undefined : (rotulo ?? "Selecionar")} checked={marcado} disabled={desativado} onChange={(e) => onChange(e.target.checked)} />
      {children}
    </label>
  );
}

const PILL: Record<Tom, string> = { neutro: "neutro", info: "info", alerta: "alerta", ok: "ok", bad: "bad" };
export const Etiqueta = ({ tom = "neutro", children, titulo }: { tom?: Tom; children: ReactNode; titulo?: string }) => (
  <span title={titulo} className={`pill ${PILL[tom]}`}>{children}</span>
);
export const Aviso = ({ tom = "info", children }: { tom?: Tom; children: ReactNode }) => (
  <div role={tom === "bad" ? "alert" : "status"} className={`aviso ${tom}`}>{children}</div>
);

export function Cod({ st, cod }: { st: Estado; cod?: string }) {
  if (!cod) return <span className="muted">—</span>;
  const c = codigo(st, cod);
  return <span title={c?.nome} className={`cod ${c?.cor ?? "neutro"}`}>{cod}</span>;
}

export const Cartao = ({ titulo, acao, children, className = "" }: { titulo?: ReactNode; acao?: ReactNode; children: ReactNode; className?: string }) => (
  <section className={`card ${className}`}>
    {(titulo || acao) && (
      <div className="card-cab">
        <h2>{titulo}</h2>
        {acao}
      </div>
    )}
    {children}
  </section>
);

export const Titulo = ({ children, sub, acao }: { children: ReactNode; sub?: ReactNode; acao?: ReactNode }) => (
  <div className="cab">
    <div className="min-w-0">
      <h1>{children}</h1>
      {sub && <p className="muted">{sub}</p>}
    </div>
    {acao}
  </div>
);

export const Filtros = ({ children }: { children: ReactNode }) => <div className="filtros">{children}</div>;

export const Indicadores = ({ itens }: { itens: [string, ReactNode, boolean?][] }) => (
  <div className="kpis">
    {itens.map(([r, v, alerta]) => (
      <div key={r} className={`kpi ${alerta ? "alerta" : ""}`}>
        <div className="rotulo">{r}</div>
        <div className="v">{v}</div>
      </div>
    ))}
  </div>
);

export function Tabela({ cab, linhas, vazio = "Nada encontrado.", pagina = 100 }: { cab: ReactNode[]; linhas: { key: string; cel: ReactNode[] }[]; vazio?: string; pagina?: number }) {
  const [max, setMax] = useState(pagina);
  if (!linhas.length) return <p className="vazio">{vazio}</p>;
  return (
    <>
      <div className="rol">
        <table className="t">
          <thead>
            <tr>{cab.map((c, i) => <th key={i}>{c}</th>)}</tr>
          </thead>
          <tbody>
            {linhas.slice(0, max).map((l) => (
              <tr key={l.key}>{l.cel.map((c, i) => <td key={i}>{c}</td>)}</tr>
            ))}
          </tbody>
        </table>
      </div>
      {linhas.length > max && (
        <Button variant="secondary" className="mt-3" onPress={() => setMax(max + pagina)}>
          Mostrar mais ({linhas.length - max} restantes)
        </Button>
      )}
    </>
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
        <div className="flex items-center justify-between gap-2 rounded-lg border border-[var(--line)] bg-surface-secondary px-3 py-1.5 text-sm font-normal text-foreground">
          <span><b className="mat">{escolhida.mat}</b> · {escolhida.nome}</span>
          <Button size="sm" variant="secondary" onPress={() => { onChange(""); setQ(""); }}>Trocar</Button>
        </div>
      </div>
    );
  const achados = q.trim() ? pessoas.filter((p) => buscaCasa(p.mat, p.nome, q)).slice(0, 8) : [];
  return (
    <div className="flex flex-col gap-1">
      <Texto rotulo={rotulo} valor={q} onChange={setQ} dica="Matrícula ou nome" />
      {achados.map((p) => (
        <button type="button" key={p.mat} onClick={() => onChange(p.mat)} className="rounded-lg px-3 py-2 text-left text-sm hover:bg-surface-secondary">
          <b className="mat">{p.mat}</b> · {p.nome} {p.extra && <span className="muted">({p.extra})</span>}
        </button>
      ))}
      {q.trim() && !achados.length && <p className="px-3 text-sm muted">Nenhum colaborador encontrado.</p>}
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
export const campoMotivo = (rotulo = "Motivo (mínimo 10 caracteres)"): CampoJanela => ({ k: "motivo", tipo: "area", rotulo });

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
  return (
    <>
      <h2 id="janela-titulo">{p.titulo}</h2>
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
      <div className="rodape-acoes justify-end!">
        <Button variant="secondary" onPress={() => abrirJanela(null)}>{p.aoConfirmar ? "Cancelar" : "Fechar"}</Button>
        {p.aoConfirmar && (
          <Button variant={p.perigo ? "danger" : "primary"} isDisabled={ocupado} onPress={confirmar}>{p.ok ?? "Confirmar"}</Button>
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
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="janela-titulo" onClick={(e) => e.stopPropagation()}>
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
