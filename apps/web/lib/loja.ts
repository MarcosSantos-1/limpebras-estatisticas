"use client";

import { ACOES_OFFLINE, type Acao, type Estado, type Usuario, agoraSP, executar, hojeSP } from "@limpebras/domain";
import Dexie, { type EntityTable } from "dexie";
import { useSyncExternalStore } from "react";

type Acessos = Record<string, { ativado: boolean; tentativas: number; temCodigo?: boolean }>;
type Foto = { eu: string; estado: Estado; acessos?: Acessos; /** Acesso espelho: vê como `eu`, sem gravar. */ espelho?: boolean; espelhos?: Usuario[] };
export type Envio = { seq?: number; id: string; mat: string; acao: Acao; erro?: string };

const db = new Dexie("estatistica-v2") as Dexie & {
  cache: EntityTable<{ chave: string; foto: Foto }, "chave">;
  fila: EntityTable<Envio, "seq">;
};
db.version(1).stores({ cache: "chave", fila: "++seq, mat" });

export type Loja = {
  situacao: "carregando" | "fora" | "dentro" | "sem-rede";
  eu: Usuario | null;
  estado: Estado | null;
  acessos?: Acessos;
  espelho?: boolean;
  espelhos?: Usuario[];
  hoje: string;
  pendentes: number;
  rejeitadas: Envio[];
  avisos: { texto: string; tom: "ok" | "bad" | "info" | "alerta"; n: number; titulo?: string }[];
};

const inicial: Loja = { situacao: "carregando", eu: null, estado: null, hoje: "", pendentes: 0, rejeitadas: [], avisos: [] };
let loja = inicial;
const ouvintes = new Set<() => void>();
function definir(p: Partial<Loja>) {
  loja = { ...loja, ...p };
  ouvintes.forEach((f) => f());
}
export const useLoja = () =>
  useSyncExternalStore(
    (f) => (ouvintes.add(f), () => void ouvintes.delete(f)),
    () => loja,
    () => inicial,
  );

let nAviso = 0;
export function avisar(texto: string, tom: "ok" | "bad" | "info" | "alerta" = "ok", titulo?: string) {
  if (!texto) return;
  const n = ++nAviso;
  definir({ avisos: [...loja.avisos.slice(-2), { texto, tom, n, titulo }] });
  setTimeout(() => fecharAviso(n), tom === "bad" ? 6000 : 4000);
}
export const fecharAviso = (n: number) => definir({ avisos: loja.avisos.filter((a) => a.n !== n) });

class SemRede extends Error {}
export async function pedir<T = Record<string, unknown>>(caminho: string, corpo?: unknown): Promise<{ status: number; dados: T & { erro?: string } }> {
  let r: Response;
  try {
    r = await fetch(`/api/${caminho}`, corpo === undefined ? { cache: "no-store" } : { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(corpo) });
  } catch {
    throw new SemRede();
  }
  if ([502, 503, 504].includes(r.status)) throw new SemRede();
  return { status: r.status, dados: await r.json().catch(() => ({})) };
}

const ambiente = () => ({ hoje: hojeSP(), agora: agoraSP(), id: () => crypto.randomUUID() });

/** Reaplica sobre a foto do servidor o que ainda está só no aparelho. */
async function comPendentes(foto: Foto) {
  const estado = structuredClone(foto.estado);
  const u = estado.usuarios.find((x) => x.mat === foto.eu);
  // A fila deste aparelho é da pessoa espelhada, não de quem está consultando.
  const fila = foto.espelho ? [] : await db.fila.where("mat").equals(foto.eu).sortBy("seq");
  if (u) for (const e of fila) if (!e.erro) executar(estado, u, e.acao, ambiente());
  definir({
    situacao: "dentro",
    eu: u ?? null,
    estado,
    acessos: foto.acessos,
    espelho: foto.espelho,
    espelhos: foto.espelhos,
    hoje: hojeSP(),
    pendentes: fila.filter((e) => !e.erro).length,
    rejeitadas: fila.filter((e) => e.erro),
  });
}

let base: Foto | null = null;
let enviando: Promise<void> | null = null;
let emVoo = -1;
// Pedido de envio feito enquanto outro estava em andamento: confere a fila de novo antes de encerrar.
let deNovo = false;

export function sincronizar(): Promise<void> {
  if (enviando) {
    deNovo = true;
    return enviando;
  }
  return (enviando = (async () => {
    try {
      for (;;) {
        deNovo = false;
        if (!base || base.espelho || !navigator.onLine) return;
        const proximo = (await db.fila.where("mat").equals(base.eu).sortBy("seq")).find((e) => !e.erro);
        if (!proximo) {
          if (deNovo) continue;
          return;
        }
        emVoo = proximo.seq!;
        const { status, dados } = await pedir("acao", { id: proximo.id, acao: proximo.acao });
        if (status === 401) return;
        if (status === 200) await db.fila.delete(proximo.seq!);
        else if (status === 429 || status >= 500) return;
        else {
          await db.fila.update(proximo.seq!, { erro: dados.erro ?? "Recusado pelo servidor." });
          avisar(`Um envio foi recusado: ${dados.erro}`, "bad");
        }
      }
    } catch (e) {
      if (!(e instanceof SemRede)) throw e;
    } finally {
      emVoo = -1;
      enviando = null;
    }
  })());
}

let atualizando: Promise<void> | null = null;
export function atualizar(): Promise<void> {
  return (atualizando ??= (async () => {
    try {
      await sincronizar();
      const { status, dados } = await pedir<Foto>("estado");
      if (status === 401) {
        base = null;
        await db.cache.clear();
        definir({ ...inicial, situacao: "fora", hoje: hojeSP() });
        return;
      }
      if (status !== 200) throw new SemRede();
      base = dados;
      await db.cache.put({ chave: "foto", foto: dados });
      await comPendentes(dados);
    } catch (e) {
      if (!(e instanceof SemRede)) throw e;
      if (base) await comPendentes(base);
      else definir({ situacao: "sem-rede" });
    } finally {
      atualizando = null;
    }
  })());
}

export async function iniciar() {
  const guardada = await db.cache.get("foto");
  if (guardada) {
    base = guardada.foto;
    await comPendentes(base);
  }
  await atualizar();
}

async function enfileirar(mat: string, acao: Acao) {
  // Vários salvamentos do mesmo dia viram um só.
  if (acao.tipo === "estatistica.salvar") {
    const iguais = await db.fila.where("mat").equals(mat).toArray();
    for (const e of iguais) if (!e.erro && e.seq !== emVoo && e.acao.tipo === "estatistica.salvar" && e.acao.lote === acao.lote && e.acao.data === acao.data) await db.fila.delete(e.seq!);
  }
  await db.fila.add({ id: crypto.randomUUID(), mat, acao });
}

export type Retorno = { erro?: string; msg?: string; codigos?: { mat: string; nome: string; codigo: string }[] };

/** Executa uma ação. As de campo funcionam sem sinal; as demais precisam de conexão. */
export async function agir(acao: Acao, silencioso = false): Promise<Retorno> {
  if (!base || !loja.estado || !loja.eu) return { erro: "Sessão encerrada." };
  if (base.espelho) {
    const erro = "Acesso espelho: só consulta. Nada foi alterado.";
    if (!silencioso) avisar(erro, "alerta");
    return { erro };
  }
  let r: Retorno;
  if (ACOES_OFFLINE.includes(acao.tipo)) {
    const teste = structuredClone(loja.estado);
    const local = executar(teste, loja.eu, acao, ambiente());
    if (local.erro !== undefined) r = { erro: local.erro };
    else {
      await enfileirar(loja.eu.mat, acao);
      definir({ estado: teste, pendentes: loja.pendentes + 1 });
      r = { msg: navigator.onLine ? local.msg : `${local.msg} Salvo no aparelho; será enviado quando houver sinal.` };
      void sincronizar().then(atualizar);
    }
  } else {
    try {
      const { status, dados } = await pedir<Retorno>("acao", { id: crypto.randomUUID(), acao });
      r = status === 200 ? dados : { erro: dados.erro ?? "Não foi possível concluir." };
      await atualizar();
    } catch (e) {
      if (!(e instanceof SemRede)) throw e;
      r = { erro: "Sem conexão. Esta ação precisa de internet." };
    }
  }
  if (!silencioso) avisar(r.erro ?? r.msg ?? "", r.erro ? "bad" : "ok");
  return r;
}

export async function descartarRejeitada(seq: number) {
  await db.fila.delete(seq);
  if (base) await comPendentes(base);
}

export async function sair() {
  try {
    await pedir("sair", {});
  } catch {
    // Sem sinal: a sessão expira sozinha; o que está no aparelho é apagado mesmo assim.
  }
  base = null;
  await db.cache.clear();
  definir({ ...inicial, situacao: "fora", hoje: hojeSP() });
}
