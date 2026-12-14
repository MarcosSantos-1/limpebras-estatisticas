"use client";

import {
  Button, Calendar, Checkbox, DateField, DatePicker, Input, Label, ListBox, Modal, Select, TextArea, TextField, TimeField,
} from "@heroui/react";
import { parseDate, parseTime } from "@internationalized/date";
import { type Tom, buscaCasa, codigo, type Estado } from "@limpebras/domain";
import { useState, useSyncExternalStore, type ReactNode } from "react";

export { Button };

export type Opcao = { id: string; rotulo: string };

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

export function Texto({ rotulo, valor, onChange, tipo = "text", dica, className = "", modo, auto }: { rotulo?: string; valor: string; onChange: (v: string) => void; tipo?: string; dica?: string; className?: string; modo?: "numeric" | "decimal"; auto?: string }) {
  return (
    <TextField aria-label={rotulo ?? dica ?? "Texto"} className={className || "w-full"} type={tipo} value={valor} onChange={onChange}>
      {rotulo && <Label>{rotulo}</Label>}
      <Input placeholder={dica} inputMode={modo} autoComplete={auto ?? "off"} />
    </TextField>
  );
}

export function Area({ rotulo, valor, onChange, linhas = 3, dica }: { rotulo: string; valor: string; onChange: (v: string) => void; linhas?: number; dica?: string }) {
  return (
    <TextField aria-label={rotulo} className="w-full" value={valor} onChange={onChange}>
      <Label>{rotulo}</Label>
      <TextArea rows={linhas} placeholder={dica} />
    </TextField>
  );
}

export function Marca({ rotulo, marcado, onChange, desativado, children }: { rotulo?: string; marcado: boolean; onChange: (v: boolean) => void; desativado?: boolean; children?: ReactNode }) {
  return (
    <Checkbox aria-label={rotulo ?? "Selecionar"} isSelected={marcado} onChange={onChange} isDisabled={desativado}>
      <Checkbox.Content className="flex items-center gap-2">
        <Checkbox.Control>
          <Checkbox.Indicator />
        </Checkbox.Control>
        {children}
      </Checkbox.Content>
    </Checkbox>
  );
}

const TONS: Record<Tom, string> = {
  neutro: "bg-surface-secondary text-muted",
  info: "bg-sky-100 text-sky-900",
  alerta: "bg-amber-100 text-amber-900",
  ok: "bg-emerald-100 text-emerald-900",
  bad: "bg-red-100 text-red-900",
};
export const Etiqueta = ({ tom = "neutro", children, titulo }: { tom?: Tom; children: ReactNode; titulo?: string }) => (
  <span title={titulo} className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${TONS[tom]}`}>{children}</span>
);
export const Aviso = ({ tom = "info", children }: { tom?: Tom; children: ReactNode }) => (
  <div role={tom === "bad" ? "alert" : "status"} className={`rounded-2xl p-4 text-sm ${TONS[tom]}`}>{children}</div>
);

const CORES: Record<string, string> = { ok: "bg-emerald-100 text-emerald-900", bad: "bg-red-200 text-red-900", warn: "bg-yellow-100 text-yellow-900", info: "bg-sky-100 text-sky-900", roxo: "bg-purple-100 text-purple-900", neutro: "bg-slate-200 text-slate-800" };
export function Cod({ st, cod }: { st: Estado; cod?: string }) {
  if (!cod) return <span className="text-muted">—</span>;
  const c = codigo(st, cod);
  return <span title={c?.nome} className={`inline-block min-w-7 rounded-md px-1.5 py-0.5 text-center text-xs font-semibold ${CORES[c?.cor ?? "neutro"] ?? CORES.neutro}`}>{cod}</span>;
}

export const Cartao = ({ titulo, acao, children, className = "" }: { titulo?: ReactNode; acao?: ReactNode; children: ReactNode; className?: string }) => (
  <section className={`rounded-3xl bg-surface p-4 md:p-5 ${className}`}>
    {(titulo || acao) && (
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">{titulo}</h2>
        {acao}
      </div>
    )}
    {children}
  </section>
);

export const Titulo = ({ children, sub, acao }: { children: ReactNode; sub?: ReactNode; acao?: ReactNode }) => (
  <div className="flex flex-wrap items-end justify-between gap-3">
    <div className="min-w-0">
      <h1 className="text-2xl font-semibold tracking-tight">{children}</h1>
      {sub && <p className="text-sm text-muted">{sub}</p>}
    </div>
    {acao}
  </div>
);

export const Filtros = ({ children }: { children: ReactNode }) => <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{children}</div>;

export const Indicadores = ({ itens }: { itens: [string, ReactNode, boolean?][] }) => (
  <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
    {itens.map(([r, v, alerta]) => (
      <div key={r} className={`rounded-3xl p-4 ${alerta ? "bg-amber-100 text-amber-950" : "bg-surface"}`}>
        <p className="text-xs opacity-70">{r}</p>
        <p className="text-2xl font-semibold tabular-nums">{v}</p>
      </div>
    ))}
  </div>
);

export function Tabela({ cab, linhas, vazio = "Nada encontrado.", pagina = 100 }: { cab: ReactNode[]; linhas: { key: string; cel: ReactNode[] }[]; vazio?: string; pagina?: number }) {
  const [max, setMax] = useState(pagina);
  if (!linhas.length) return <p className="py-6 text-center text-sm text-muted">{vazio}</p>;
  return (
    <>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr>
              {cab.map((c, i) => (
                <th key={i} className="px-2 py-2 text-left text-xs font-medium text-muted whitespace-nowrap">{c}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {linhas.slice(0, max).map((l) => (
              <tr key={l.key} className="odd:bg-surface-secondary/60">
                {l.cel.map((c, i) => (
                  <td key={i} className="px-2 py-2 align-top first:rounded-l-xl last:rounded-r-xl">{c}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {linhas.length > max && (
        <Button variant="tertiary" className="mt-3" onPress={() => setMax(max + pagina)}>
          Mostrar mais ({linhas.length - max} restantes)
        </Button>
      )}
    </>
  );
}

export const Abas = ({ itens, atual, onChange }: { itens: Opcao[]; atual: string; onChange: (v: string) => void }) => (
  <div role="tablist" className="flex gap-1 overflow-x-auto rounded-full bg-surface-secondary p-1">
    {itens.map((o) => (
      <button key={o.id} role="tab" aria-selected={o.id === atual} onClick={() => onChange(o.id)} className="rounded-full px-4 py-1.5 text-sm whitespace-nowrap text-muted aria-selected:bg-surface aria-selected:text-foreground aria-selected:shadow-sm">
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
      <div className="flex flex-col gap-1">
        <span className="text-sm font-medium">{rotulo}</span>
        <div className="flex items-center justify-between gap-2 rounded-2xl bg-surface-secondary px-3 py-2 text-sm">
          <span><b>{escolhida.mat}</b> · {escolhida.nome}</span>
          <Button size="sm" variant="ghost" onPress={() => { onChange(""); setQ(""); }}>Trocar</Button>
        </div>
      </div>
    );
  const achados = q.trim() ? pessoas.filter((p) => buscaCasa(p.mat, p.nome, q)).slice(0, 8) : [];
  return (
    <div className="flex flex-col gap-1">
      <Texto rotulo={rotulo} valor={q} onChange={setQ} dica="Matrícula ou nome" />
      {achados.map((p) => (
        <button type="button" key={p.mat} onClick={() => onChange(p.mat)} className="rounded-xl px-3 py-2 text-left text-sm hover:bg-surface-secondary">
          <b>{p.mat}</b> · {p.nome} {p.extra && <span className="text-muted">({p.extra})</span>}
        </button>
      ))}
      {q.trim() && !achados.length && <p className="px-3 text-sm text-muted">Nenhum colaborador encontrado.</p>}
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
      <Modal.Header>
        <Modal.Heading>{p.titulo}</Modal.Heading>
      </Modal.Header>
      <Modal.Body className="flex flex-col gap-3 text-sm">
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
              <div key={c.k} className="flex flex-col gap-2">
                <Marca rotulo="Marcar todos" marcado={sel.length === c.opcoes.length} onChange={(x) => por(c.k)(x ? c.opcoes.map((o) => o.id).join(",") : "")}>
                  <b>{c.rotulo} (marcar todos)</b>
                </Marca>
                <div className="flex max-h-48 flex-col gap-2 overflow-y-auto">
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
      </Modal.Body>
      <Modal.Footer>
        <Button variant="tertiary" onPress={() => abrirJanela(null)}>{p.aoConfirmar ? "Cancelar" : "Fechar"}</Button>
        {p.aoConfirmar && (
          <Button variant={p.perigo ? "danger" : "primary"} isDisabled={ocupado} onPress={confirmar}>{p.ok ?? "Confirmar"}</Button>
        )}
      </Modal.Footer>
    </>
  );
}

export function Janela() {
  const p = useSyncExternalStore((f) => (ouvintes.add(f), () => void ouvintes.delete(f)), () => pedido, () => null);
  return (
    <Modal.Backdrop isOpen={!!p} onOpenChange={(aberto) => !aberto && abrirJanela(null)}>
      <Modal.Container scroll="inside">
        <Modal.Dialog aria-label={p?.titulo ?? "Janela"}>{p && <Formulario key={p.n} p={p} />}</Modal.Dialog>
      </Modal.Container>
    </Modal.Backdrop>
  );
}
