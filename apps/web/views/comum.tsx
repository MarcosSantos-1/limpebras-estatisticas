"use client";

import {
  type Alerta, type Estado, type Estatistica, type Lote, type OrdemPessoas, type Usuario, DSEM, ROT_ALERTA, STATUS, TEXTO_CONSEC_RH, competencias, diaSemana, diasComp, fmt, fmtEm, fmtL, lotesFiscal, nomeU, statusDia, vermelho, lote as acharLote,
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

export const SemLote = () => (
  <Cartao titulo="Você ainda não tem lote atribuído">
    <p className="text-sm text-muted">O RH atribui lotes no cadastro ou cadastra você como substituto de outro orientador.</p>
  </Cartao>
);

export const Status = ({ s }: { s: string }) => <Etiqueta tom={STATUS[s]!.c}>{STATUS[s]!.t}</Etiqueta>;

export function BlocoAlerta({ a, rh, semContagem, nome }: { a: Alerta; rh?: boolean; semContagem?: boolean; nome?: boolean }) {
  const [titulo, texto] = a.tipo === "CONSEC" && rh ? TEXTO_CONSEC_RH : [a.titulo, a.texto];
  // O Orientador não vê a contagem de faltas nem a medida de referência.
  const esconder = a.tipo === "FALTA" && semContagem;
  return (
    <div className={`alerta-lanc t-${a.tipo.toLowerCase()}`}>
      <b>⚠ {titulo}</b>
      {nome && <span className="pequeno"> · <span className="num">{a.mat}</span> {a.nome}</span>}
      {!esconder && <p className="pequeno">{a.linha}</p>}
      {texto !== a.linha && (
        <details>
          <summary className="pequeno">Ver orientação completa</summary>
          <p className="pequeno pre">{texto}</p>
        </details>
      )}
    </div>
  );
}
export function CartaoAlertas({ lista, rh, semContagem }: { lista: Alerta[]; rh?: boolean; semContagem?: boolean }) {
  if (!lista.length) return null;
  return (
    <div className="aviso alerta" role="status">
      <b>⚠ Alertas deste dia ({lista.length})</b> <span className="pequeno">— orientação; não impedem o lançamento nem a aprovação.</span>
      <div className="mt-2 flex flex-col gap-2">
        {lista.map((a, i) => <BlocoAlerta key={i} a={a} rh={rh} semContagem={semContagem} nome />)}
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
