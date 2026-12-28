"use client";

import {
  type Alerta, type Estado, type Estatistica, type Lote, type OrdemPessoas, type Usuario, DSEM, ROT_ALERTA, STATUS, TEXTO_CONSEC_RH, competencias, diaSemana, diasComp, fmt, fmtEm, fmtL, lotesFiscal, nomeU, respEm, statusDia, vermelho, lote as acharLote,
} from "@limpebras/domain";
import { useSyncExternalStore } from "react";
import { Aviso, Cartao, Escolha, Etiqueta } from "@/components/ui";
import { ir, type Rota } from "@/lib/rota";

export type Tela = { st: Estado; u: Usuario; hoje: string; rota: Rota; ordem: OrdemPessoas };

/* preferência de ordem das listas de pessoas, deste aparelho */
const ouvintes = new Set<() => void>();
export function definirOrdem(o: OrdemPessoas) {
  localStorage.setItem("estatistica-ordem", o);
  ouvintes.forEach((f) => f());
}
export const useOrdem = () =>
  useSyncExternalStore<OrdemPessoas>(
    (f) => (ouvintes.add(f), () => void ouvintes.delete(f)),
    () => (localStorage.getItem("estatistica-ordem") === "nome" ? "nome" : "mat"),
    () => "mat",
  );

export const compAtual = (hoje: string) => competencias(hoje).at(-1)!.id;
export const opcoesComp = (hoje: string) =>
  competencias(hoje).map((c) => ({ id: c.id, rotulo: `${c.rot} (${fmt(c.ini)} a ${fmt(c.fim)})` })).reverse();
export const opcoesLote = (lotes: Lote[]) => [...lotes].sort((a, b) => a.id.localeCompare(b.id, "pt-BR", { numeric: true })).map((l) => ({ id: l.id, rotulo: `${l.id} · ${l.nome}` }));
export const opcoesUsuarios = (l: Usuario[]) => l.map((u) => ({ id: u.mat, rotulo: `${u.mat} · ${u.nome}` }));

/** Troca um parâmetro da rota atual (filtros ficam no endereço). */
export const mudar = (rota: Rota, p: Record<string, string>) => ir(rota.v, { ...rota.p, ...p });

export function SeletorLote({ t, lotes, atual }: { t: Tela; lotes: Lote[]; atual: string }) {
  return <Escolha rotulo="Lote" opcoes={opcoesLote(lotes)} valor={atual} onChange={(v) => mudar(t.rota, { lote: v })} />;
}
export const loteDaRota = (rota: Rota, lotes: Lote[]) => lotes.find((l) => l.id === rota.p.lote) ?? lotes[0];

/** Filtro por orientador e encarregado: vale quem respondia pelo lote no dia. */
export const respondeNoDia = (L: Lote, d: string, p: Record<string, string>) => {
  if (!p.fiscal && !p.enc) return true;
  const r = respEm(L, d)!;
  return (!p.fiscal || r.fiscal === p.fiscal) && (!p.enc || r.enc === p.enc);
};
export const respondeu = (L: Lote, dias: string[], p: Record<string, string>) => (!p.fiscal && !p.enc) || dias.some((d) => respondeNoDia(L, d, p));
export function FiltroResponsaveis({ t: { st, rota } }: { t: Tela }) {
  const de = (k: "fiscal" | "enc") => {
    const m = new Set(st.lotes.flatMap((l) => (l.dir ? [] : [l[k], ...(l.resp ?? []).map((r) => r[k])])));
    return opcoesUsuarios(st.usuarios.filter((x) => m.has(x.mat)));
  };
  return (
    <>
      <Escolha rotulo="Orientador" vazio="Todos os orientadores" valor={rota.p.fiscal ?? ""} opcoes={de("fiscal")} onChange={(v) => mudar(rota, { fiscal: v })} />
      <Escolha rotulo="Encarregado" vazio="Todos os encarregados" valor={rota.p.enc ?? ""} opcoes={de("enc")} onChange={(v) => mudar(rota, { enc: v })} />
    </>
  );
}

export const SemLote = () => (
  <Cartao titulo="Você ainda não tem lote atribuído">
    <p className="text-sm text-muted">O RH atribui lotes no cadastro ou cadastra você como substituto de outro orientador.</p>
  </Cartao>
);

export const Status = ({ s }: { s: string }) => <Etiqueta tom={STATUS[s]!.c}>{STATUS[s]!.t}</Etiqueta>;

function GrupoAlerta({ g, rh, semContagem }: { g: Alerta[]; rh?: boolean; semContagem?: boolean }) {
  const a = g[0]!;
  const [titulo, texto] = a.tipo === "CONSEC" && rh ? TEXTO_CONSEC_RH : [a.titulo, a.texto];
  // O Orientador não vê a contagem de faltas nem a medida de referência.
  const esconder = a.tipo === "FALTA" && semContagem;
  // Quem tem a mesma orientação fica na mesma lista; o texto não se repete por pessoa.
  const partes = new Map<string, Alerta[]>();
  for (const x of g) partes.set(esconder ? "" : x.linha, [...(partes.get(esconder ? "" : x.linha) ?? []), x]);
  // Orientação individual (contagem de faltas, por exemplo) vai na linha da pessoa.
  const individual = partes.size > 1 && [...partes.values()].every((p) => p.length === 1);
  return (
    <div className={`alerta-lanc t-${a.tipo.toLowerCase()}`}>
      <b>⚠ {titulo}</b> <span className="pequeno">· {g.length} colaborador{g.length > 1 ? "es" : ""}</span>
      {[...partes].map(([linha, p]) => (
        <div key={linha} className="mt-1">
          {linha && !individual && <p className="pequeno">{linha}</p>}
          <ul className="pequeno mt-1 flex flex-col gap-0.5">
            {p.map((x) => <li key={x.mat}><b className="num">{x.mat}</b> {x.nome}{individual && ` — ${linha}`}</li>)}
          </ul>
        </div>
      ))}
      {!partes.has(texto) && (
        <details>
          <summary className="pequeno">Ver orientação completa</summary>
          <p className="pequeno pre">{texto}</p>
        </details>
      )}
    </div>
  );
}
/** Alerta na linha da pessoa: só o título. A orientação aparece uma vez, no quadro do dia. */
export const MarcaAlerta = ({ a }: { a: Alerta }) => <div className={`alerta-lanc t-${a.tipo.toLowerCase()}`}><b>⚠ {a.titulo}</b></div>;

/** Alertas do mesmo motivo aparecem uma vez só, com a relação de matrículas e nomes. */
export function CartaoAlertas({ lista, rh, semContagem }: { lista: Alerta[]; rh?: boolean; semContagem?: boolean }) {
  if (!lista.length) return null;
  const grupos = new Map<Alerta["tipo"], Alerta[]>();
  for (const a of lista) grupos.set(a.tipo, [...(grupos.get(a.tipo) ?? []), a]);
  return (
    <div className="aviso alerta" style={{ display: "block" }} role="status">
      <b>⚠ Alertas deste dia ({grupos.size})</b> <span className="pequeno">— orientação; não impedem o lançamento nem a aprovação.</span>
      <div className="mt-2 flex flex-col gap-2">
        {[...grupos].map(([tipo, g]) => <GrupoAlerta key={tipo} g={g} rh={rh} semContagem={semContagem} />)}
      </div>
    </div>
  );
}
export const resumoAlertas = (l: Alerta[]) => {
  const por: Partial<Record<Alerta["tipo"], number>> = {};
  for (const a of l) por[a.tipo] = (por[a.tipo] ?? 0) + 1;
  return Object.entries(por).map(([k, n]) => `${ROT_ALERTA[k as Alerta["tipo"]]}: ${n}`);
};

export function HistoricoDia({ st, e }: { st: Estado; e?: Estatistica }) {
  if (!e?.hist.length) return null;
  return (
    <Cartao titulo="Histórico desta estatística">
      <ul className="tempo pequeno">
        {[...e.hist].reverse().map((h, i) => (
          <li key={i}>
            <b>{h.acao}</b>
            <span className="muted">{fmtEm(h.em)} · {nomeU(st, h.por)}</span>
            {h.det && <p>{h.det}</p>}
            {h.motivo && <p>Motivo: {h.motivo}</p>}
          </li>
        ))}
      </ul>
    </Cartao>
  );
}

/** Tira de dias da competência, com a situação de cada um (domingos e feriados em vermelho). */
const COR_ST: Record<string, string> = { ok: "ok", info: "info", alerta: "alerta", bad: "pend", neutro: "neutro" };
export function TiraDias({ st, L, comp, sel, hoje, aoEscolher }: { st: Estado; L: Lote; comp: string; sel: string; hoje: string; aoEscolher: (d: string) => void }) {
  return (
    <div className="dias" ref={(el) => void el?.querySelector(".dia.sel")?.scrollIntoView({ inline: "center", block: "nearest" })}>
      {diasComp(comp, hoje).map((d) => {
        const s = statusDia(st, L.id, d, hoje);
        const fut = d > hoje;
        return (
          <button key={d} type="button" disabled={fut} aria-pressed={d === sel} onClick={() => aoEscolher(d)} title={`${fmtL(d)} · ${STATUS[s]!.t}`} className={`dia ${vermelho(st, d) ? "verm" : ""} ${d === sel ? "sel" : ""}`}>
            <span className="ds">{DSEM[diaSemana(d)]}</span>
            <span className="dd">{d.slice(8)}</span>
            <span className={`st ${fut ? "futuro" : COR_ST[STATUS[s]!.c]}`}>{fut ? "—" : s === "PENDENTE" ? "! Pendente" : STATUS[s]!.curto}</span>
          </button>
        );
      })}
    </div>
  );
}

export const orientadorDe = (st: Estado, e: Estatistica) => {
  const L = acharLote(st, e.lote);
  return e.importRH ? `${nomeU(st, L?.fiscal)} (importação manual do RH por ${nomeU(st, e.enviadoPor)})` : nomeU(st, e.enviadoPor ?? L?.fiscal);
};
export const temLoteFiscal = (t: Tela) => lotesFiscal(t.st, t.u, t.hoje);
export const SemAcesso = () => <Aviso tom="bad">Conteúdo não encontrado ou sem permissão de acesso.</Aviso>;
