"use client";

import {
  ANTECEDENCIA_EXP, COLUNAS_FOPAG, EVENTOS_FOPAG, NOTAS_FOPAG, type Estado, type Estatistica, type Fopag, addDias, competencias, consultaGer, erroPeriodo, fmtL, fopag, lotesEnc, lotesFiscal, vencimentos,
} from "@limpebras/domain";
import { useMemo, useState } from "react";
import { Aviso, Button, Cartao, Data, Escolha, Etiqueta, Filtros, Indicadores, Marca, Tabela, Titulo } from "@/components/ui";
import { baixar, planilha } from "@/lib/exportar";
import { agir, avisar, pedir } from "@/lib/loja";
import { ir } from "@/lib/rota";
import { type Tela, compAtual, mudar, opcoesComp, opcoesLote } from "./comum";

/** Lotes que a pessoa acompanha; vazio (undefined) = todos. */
export const meusLotes = ({ st, u, hoje }: Tela) =>
  u.perfil === "RH" || consultaGer(u) ? undefined : new Set([...lotesFiscal(st, u, hoje), ...lotesEnc(st, u, hoje)].map((l) => l.id));

/* ---------- contrato de experiência ---------- */
/** Cartão do painel inicial: o que vence de hoje até daqui a uma semana. */
export function CartaoExperiencia({ t, v }: { t: Tela; v: string }) {
  const l = useMemo(() => vencimentos(t.st, t.hoje, ANTECEDENCIA_EXP, meusLotes(t)), [t.st, t.hoje]);
  return (
    <Cartao titulo="Vencimento de experiência" acao={<Button size="sm" variant="secondary" onPress={() => ir(v, { dias: String(ANTECEDENCIA_EXP) })}>Abrir</Button>}>
      <p className="text-sm">
        {l.length ? <><b>{l.length} contrato(s) vencem nos próximos {ANTECEDENCIA_EXP} dias:</b> {l.filter((x) => x.dia === 45).length} de 45 dias e {l.filter((x) => x.dia === 90).length} de 90 dias.</> : `Nenhum contrato vence nos próximos ${ANTECEDENCIA_EXP} dias.`}
      </p>
    </Cartao>
  );
}

const PRAZOS = [7, 15, 30, 90];
const falta = (n: number) => (n === 0 ? "vence hoje" : n === 1 ? "1 dia" : `${n} dias`);

export function Experiencia(t: Tela) {
  const { st, hoje, rota } = t;
  const lotes = meusLotes(t);
  const prazo = PRAZOS.includes(Number(rota.p.dias)) ? Number(rota.p.dias) : 30;
  const lista = vencimentos(st, hoje, prazo, lotes).filter((v) => !rota.p.marco || String(v.dia) === rota.p.marco);
  const sem = st.colab.filter((c) => c.ativo && !c.desligado && !c.admissao && (!lotes || lotes.has(c.lote))).length;
  const nomeLote = new Map(st.lotes.map((l) => [l.id, l]));
  async function exportar() {
    const b = await planilha([{
      nome: "Vencimentos",
      cab: ["Matrícula", "Nome", "Função", "Unidade", "Lote", "Admissão", "Prazo", "Vence em", "Faltam (dias)", "Situação"],
      linhas: lista.map(({ c, dia, data, faltam }) => [Number(c.mat), c.nome, c.cargo, nomeLote.get(c.lote)?.unidade ?? c.unidade ?? "", c.lote || "Sem lote", fmtL(c.admissao!), `${dia} dias`, fmtL(data), faltam, c.situacao || "Ativo"]),
    }]);
    baixar(`vencimento_experiencia_${hoje}.xlsx`, b);
    void agir({ tipo: "auditar", acao: "Exportou vencimentos de experiência", ent: `Próximos ${prazo} dias`, depois: `${lista.length} linha(s)` }, true);
  }
  return (
    <>
      <Titulo sub="O dia da admissão conta como o 1º dia. Esta tela só informa: não prorroga, não efetiva e não desliga." acao={<Button variant="secondary" isDisabled={!lista.length} onPress={exportar}>Baixar Excel</Button>}>Vencimento de experiência</Titulo>
      <Filtros>
        <Escolha rotulo="Vence em até" valor={String(prazo)} opcoes={PRAZOS.map((p) => ({ id: String(p), rotulo: `${p} dias` }))} onChange={(v) => mudar(rota, { dias: v })} />
        <Escolha rotulo="Prazo" vazio="45 e 90 dias" valor={rota.p.marco ?? ""} opcoes={[{ id: "45", rotulo: "45 dias" }, { id: "90", rotulo: "90 dias" }]} onChange={(v) => mudar(rota, { marco: v })} />
      </Filtros>
      {sem > 0 && <Aviso tom="alerta">{sem} colaborador(es) ativo(s) sem data de admissão no cadastro: não aparecem nesta lista.</Aviso>}
      <Cartao titulo={`${lista.length} vencimento(s)`}>
        <Tabela
          vazio="Nenhum contrato vence neste prazo."
          cab={["Matrícula", "Nome", "Função", "Lote", "Admissão", "Prazo", "Vence em", "Faltam"]}
          linhas={lista.map(({ c, dia, data, faltam }) => ({ key: `${c.mat}|${dia}`, cel: [c.mat, c.nome, c.cargo, c.lote || "Sem lote", fmtL(c.admissao!), `${dia} dias`, fmtL(data), <Etiqueta key="f" tom={faltam <= 7 ? "alerta" : "neutro"}>{falta(faltam)}</Etiqueta>] }))}
        />
      </Cartao>
    </>
  );
}

/* ---------- FOPAG ---------- */
/** O aparelho guarda completos só os últimos 100 dias; período mais antigo vem do servidor na hora. */
async function comLancamentos(st: Estado, ini: string, fim: string, hoje: string): Promise<Estado> {
  const desde = addDias(ini, -6);
  if (desde >= addDias(hoje, -100)) return st;
  const { status, dados } = await pedir<{ est: Record<string, Estatistica> }>(`lancamentos?ini=${desde}&fim=${fim}`);
  if (status !== 200) throw new Error(dados.erro ?? "Não foi possível buscar os lançamentos do período.");
  return { ...st, est: { ...st.est, ...dados.est } };
}

export function RelatorioFopag(t: Tela) {
  const { st, hoje, rota } = t;
  const comp = rota.p.comp || compAtual(hoje);
  const [de, setDe] = useState("");
  const [ate, setAte] = useState("");
  const [lote, setLote] = useState("");
  const [unidade, setUnidade] = useState("");
  const [soOcorr, setSoOcorr] = useState(false);
  const [r, setR] = useState<(Fopag & { ini: string; fim: string; filtro: string }) | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const unidades = [...new Set(st.lotes.map((l) => l.unidade).filter((x): x is string => !!x))].sort();
  const limpar = <T,>(f: (v: T) => void) => (v: T) => (f(v), setR(null));

  async function gerar() {
    const c = competencias(hoje).find((x) => x.id === comp)!;
    const livre = !!(de || ate);
    const [ini, fim] = livre ? [de, ate] : [c.ini, c.fim];
    const e = erroPeriodo(ini, fim);
    if (e) return avisar(e, "bad");
    setOcupado(true);
    try {
      const x = fopag(await comLancamentos(st, ini, fim, hoje), ini, fim, hoje, lote);
      const daUnidade = new Set(st.lotes.filter((l) => l.unidade === unidade).map((l) => l.id));
      const linhas = x.linhas.filter((l) => (!unidade || daUnidade.has(l.lote)) && (!soOcorr || EVENTOS_FOPAG.some((k) => l.n[k])));
      const mats = new Set(linhas.map((l) => l.mat));
      const filtro = [lote && `lote ${lote}`, unidade && `unidade ${unidade}`, soOcorr && "só com ocorrência"].filter(Boolean).join(", ") || "todos os lotes";
      setR({ ...x, linhas, detalhe: x.detalhe.filter((d) => mats.has(d.mat)), ini, fim, filtro });
      void agir({ tipo: "auditar", acao: "Consultou o relatório FOPAG", ent: `${fmtL(ini)} a ${fmtL(fim)}`, depois: `${filtro} · ${linhas.length} matrícula(s)` }, true);
    } catch (erro) {
      avisar(erro instanceof Error && erro.message ? erro.message : "Sem conexão. Este período precisa de internet.", "bad");
    }
    setOcupado(false);
  }
  async function exportar() {
    if (!r) return;
    const topo = [`Relatório FOPAG · ${fmtL(r.ini)} a ${fmtL(r.fim)} · ${r.filtro}`, ...r.avisos];
    const b = await planilha([
      { nome: "Resumo por matrícula", topo, cab: ["Matrícula", "Nome", "Função", "Lote", "Admissão", "Situação", "Escala", ...COLUNAS_FOPAG.map(([, x]) => x)], linhas: r.linhas.map((l) => [Number(l.mat), l.nome, l.cargo, l.lote || "Sem lote", l.admissao ? fmtL(l.admissao) : "", l.situacao, l.escala, ...COLUNAS_FOPAG.map(([k]) => l.n[k] ?? 0)]) },
      { nome: "Detalhe por dia", cab: ["Matrícula", "Nome", "Lote", "Data", "Código", "Descrição", "Horário", "Justificativa", "Observação", "Finalizado pelo RH"], linhas: r.detalhe.map((d) => [Number(d.mat), d.nome, d.lote, fmtL(d.data), d.cod, d.desc, d.hora, d.just, d.obs, d.fin ? "Sim" : "Não"]) },
      { nome: "Como ler", cab: ["Notas"], linhas: NOTAS_FOPAG.map((x) => [x]) },
    ]);
    baixar(`fopag_${r.ini}_${r.fim}.xlsx`, b);
    void agir({ tipo: "auditar", acao: "Exportou o relatório FOPAG", ent: `${fmtL(r.ini)} a ${fmtL(r.fim)}`, depois: `${r.filtro} · ${r.linhas.length} matrícula(s)` }, true);
  }
  const soma = (k: string) => r?.linhas.reduce((n, l) => n + (l.n[k] ?? 0), 0) ?? 0;
  return (
    <>
      <Titulo sub="Conta os lançamentos da estatística por matrícula para apoiar a folha. Não calcula valores nem decide descontos." acao={r && <Button isDisabled={!r.linhas.length} onPress={exportar}>Baixar Excel</Button>}>Relatório FOPAG</Titulo>
      <Cartao titulo="Período e filtros">
        <div className="grid gap-3 md:grid-cols-3">
          <Escolha rotulo="Competência" valor={comp} opcoes={opcoesComp(hoje)} onChange={(v) => { mudar(rota, { comp: v }); setR(null); }} />
          <Data rotulo="Ou de" valor={de} onChange={limpar(setDe)} />
          <Data rotulo="Até" valor={ate} onChange={limpar(setAte)} />
          <Escolha rotulo="Lote" vazio="Todos os lotes" valor={lote} opcoes={opcoesLote(st.lotes)} onChange={limpar(setLote)} />
          {unidades.length > 0 && <Escolha rotulo="Unidade" vazio="Todas as unidades" valor={unidade} opcoes={unidades.map((x) => ({ id: x, rotulo: x }))} onChange={limpar(setUnidade)} />}
        </div>
        <div className="mt-3"><Marca rotulo="Só quem tem ocorrência" marcado={soOcorr} onChange={limpar(setSoOcorr)}><span className="text-sm">Só quem tem ocorrência</span></Marca></div>
        <p className="mt-2 pequeno muted">Com as duas datas preenchidas, elas valem no lugar da competência (até 366 dias).</p>
        <Button className="mt-3" isDisabled={ocupado} onPress={gerar}>Gerar relatório</Button>
      </Cartao>
      {r && (
        <>
          {r.avisos.map((a) => <Aviso key={a} tom="alerta">{a}</Aviso>)}
          <Indicadores itens={[["Matrículas", r.linhas.length], ["Faltas injustificadas", soma("FI")], ["Semanas com FI", soma("dsr")], ["Atestados", soma("AT")], ["Feriados trabalhados", soma("feriado") + soma("feriado12")]]} />
          <Cartao titulo={`${fmtL(r.ini)} a ${fmtL(r.fim)}`}>
            <Tabela vazio="Ninguém neste recorte." cab={["Matrícula", "Nome", "Lote", "FI", "Sem. FI", "FJ", "SU", "SC", "LT", "AT", "AF", "LIC", "FE", "OU", "Feriado", "Fer. 12x36", "Pres.", "FO", "Sem lanç.", "Não final."]} linhas={r.linhas.map((l) => ({ key: l.mat, cel: [l.mat, l.nome, l.lote || <Etiqueta key="l" tom="alerta">sem lote</Etiqueta>, ...COLUNAS_FOPAG.map(([k]) => l.n[k] ?? "")] }))} />
          </Cartao>
          <Cartao titulo="Como ler"><ul className="flex list-disc flex-col gap-1 pl-5 pequeno muted">{NOTAS_FOPAG.map((x) => <li key={x}>{x}</li>)}</ul></Cartao>
        </>
      )}
    </>
  );
}
