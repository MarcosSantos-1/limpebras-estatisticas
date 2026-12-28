"use client";

import { codigo, competencias, diasComp, consultaGer, ehFalta, est, fmtL, inicioSuspensao, lotesEnc, pessoasPeriodo, presencaPorLote } from "@limpebras/domain";
import { useState } from "react";
import { Button, Cartao, Cod, Data, Escolha, Filtros, Tabela, Titulo } from "@/components/ui";
import { agir, avisar } from "@/lib/loja";
import { baixar, gerarExcel, pdfPreenchido, relatorioColaboradores } from "@/lib/exportar";
import { FiltroResponsaveis, Status, respondeNoDia, respondeu, type Tela, compAtual, mudar, opcoesComp, opcoesLote } from "./comum";

export function Relatorios(t: Tela) {
  const { st, u, hoje, rota, ordem } = t;
  const comp = rota.p.comp || compAtual(hoje);
  const c = competencias(hoje).find((x) => x.id === comp)!;
  const [ini, setIni] = useState(c.ini);
  const [fim, setFim] = useState(hoje < c.fim ? hoje : c.fim);
  const [loteX, setLoteX] = useState("");
  const [gerando, setGerando] = useState(false);
  const tipo = rota.p.tipo || "resumo";
  const dia = rota.p.dia || hoje;
  const rh = u.perfil === "RH";
  const doPeriodo = tipo === "diario" ? [dia] : diasComp(comp, hoje);
  const autorizados = consultaGer(u) ? st.lotes : lotesEnc(st, u, hoje);
  const lotes = st.lotes.filter((L) => (!rota.p.lote || L.id === rota.p.lote) && respondeu(L, doPeriodo, rota.p)).sort((a, b) => a.id.localeCompare(b.id));
  const cods = st.codigos.filter((x) => x.ativo).map((x) => x.cod);

  async function completo() {
    setGerando(true);
    try {
      const r = await relatorioColaboradores(st, u, hoje);
      baixar(`colaboradores_completo_${hoje}.xlsx`, r.blob);
      void agir({ tipo: "auditar", acao: "Exportou relatório completo de colaboradores", ent: "Todos", depois: `${r.n} colaborador(es)` }, true);
    } catch {
      avisar("Não foi possível gerar o Excel.", "bad");
    }
    setGerando(false);
  }
  async function emPdf() {
    setGerando(true);
    try {
      const r = await pdfPreenchido(st, u, ini, fim, autorizados.filter((L) => !loteX || L.id === loteX));
      baixar(`estatistica_${ini}_${fim}${loteX ? `_lote${loteX}` : ""}.pdf`, r.blob);
      void agir({ tipo: "auditar", acao: "Exportou PDF da estatística", ent: `${loteX ? `Lote ${loteX}` : "Todos os lotes"} · ${fmtL(ini)} a ${fmtL(fim)}`, depois: `${r.n} colaborador(es)` }, true);
    } catch (e) {
      avisar(e instanceof Error ? e.message : "Não foi possível gerar o PDF.", "bad");
    }
    setGerando(false);
  }
  async function exportar(modo: "preenchido" | "branco") {
    setGerando(true);
    try {
      const alvo = autorizados.filter((L) => !loteX || L.id === loteX);
      const r = await gerarExcel(st, u, modo, ini, fim, alvo);
      baixar(`estatistica_${modo}_${ini}_${fim}${loteX ? `_lote${loteX}` : ""}.xlsx`, r.blob);
      void agir({ tipo: "auditar", acao: "Exportou Excel", ent: `${loteX ? `Lote ${loteX}` : "Todos os lotes"} · ${fmtL(ini)} a ${fmtL(fim)}`, depois: `${modo} · ${r.n} colaborador(es)` }, true);
    } catch (e) {
      avisar(e instanceof Error ? e.message : "Não foi possível gerar o Excel.", "bad");
    }
    setGerando(false);
  }

  const contar = (cont: Record<string, number>, cod?: string) => cod && (cont[cod] = (cont[cod] ?? 0) + 1);
  let tabela: { cab: React.ReactNode[]; linhas: { key: string; cel: React.ReactNode[] }[] };
  if (tipo === "resumo") {
    const pres = new Map(presencaPorLote(st, comp, hoje).map((p) => [p.lote, p.pct]));
    const dias = diasComp(comp, hoje);
    tabela = {
      cab: ["Lote", "Dias finalizados", ...cods, "Presença"],
      linhas: lotes.map((L) => {
        const cont: Record<string, number> = {};
        let fin = 0;
        for (const d of dias) {
          const e = est(st, L.id, d);
          if (!e || !respondeNoDia(L, d, rota.p)) continue;
          if (e.status === "FINALIZADA") fin++;
          for (const i of Object.values(e.itens)) contar(cont, i.c);
        }
        return { key: L.id, cel: [`${L.id} ${L.nome}`, `${fin}/${dias.filter((d) => d <= hoje && respondeNoDia(L, d, rota.p)).length}`, ...cods.map((x) => cont[x] ?? 0), `${(pres.get(L.id) ?? 0).toFixed(1)}%`] };
      }),
    };
  } else if (tipo === "colab") {
    const dias = diasComp(comp, hoje);
    tabela = {
      cab: ["Matrícula", "Nome", "Lote", ...cods],
      linhas: lotes.flatMap((L) =>
        pessoasPeriodo(st, L.id, dias.filter((d) => d <= hoje && respondeNoDia(L, d, rota.p)), ordem).map((cl) => {
          const cont: Record<string, number> = {};
          for (const d of dias) if (respondeNoDia(L, d, rota.p)) contar(cont, est(st, L.id, d)?.itens[cl.mat]?.c);
          return { key: `${L.id}|${cl.mat}`, cel: [cl.mat, cl.nome, L.id, ...cods.map((x) => cont[x] ?? "")] };
        }),
      ),
    };
  } else {
    tabela = {
      cab: ["Lote", "Matrícula", "Nome", "Ocorrência", "Motivo", "Situação"],
      linhas: lotes.flatMap((L) => {
        const e = est(st, L.id, dia);
        if (!e) return [];
        return pessoasPeriodo(st, L.id, [dia], ordem).flatMap((cl) => {
          const it = e.itens[cl.mat];
          if (!it || !(ehFalta(it.c) || ["SU", "AT", "FJ"].includes(it.c))) return [];
          const her = inicioSuspensao(st, cl.mat, dia, e.itens);
          return [{ key: cl.mat, cel: [L.id, cl.mat, cl.nome, <span key="o"><Cod st={st} cod={it.c} /> {codigo(st, it.c)?.nome}</span>, it.j || (her ? `Suspensão iniciada em ${fmtL(her)}` : ""), <Status key="s" s={e.status} />] }];
        });
      }),
    };
  }

  return (
    <>
      <Titulo sub="Por competência, lote, colaborador e ocorrência. Exportações ficam na auditoria.">Relatórios</Titulo>
      <Cartao titulo="Exportar estatística">
        <div className="grid gap-3 md:grid-cols-3">
          <Data rotulo="Data inicial" valor={ini} onChange={setIni} />
          <Data rotulo="Data final" valor={fim} onChange={setFim} />
          <Escolha rotulo="Lote" vazio={`Todos os lotes (${autorizados.length})`} valor={loteX} opcoes={opcoesLote(autorizados)} onChange={setLoteX} />
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button isDisabled={gerando} onPress={() => exportar("preenchido")}>Baixar preenchido (só finalizado)</Button>
          <Button variant="secondary" isDisabled={gerando} onPress={emPdf}>Baixar PDF preenchido</Button>
          {rh && <Button variant="secondary" isDisabled={gerando} onPress={() => exportar("branco")}>Baixar em branco</Button>}
        </div>
        <p className="mt-2 pequeno muted">O PDF sai com um lote por parte, até 31 dias, e indica os dias ainda não finalizados.</p>
      </Cartao>
      {rh && (
        <Cartao titulo="Relatório completo de colaboradores" acao={<Button size="sm" variant="secondary" isDisabled={gerando} onPress={completo}>Baixar Excel</Button>}>
          <p className="text-sm text-muted">Ativos e inativos, com lotes, escalas, férias, afastamentos, atestados (sem CID), lançamentos, acompanhamentos, reembolsos e cartão de ponto. Contém dados pessoais: uso interno do RH.</p>
        </Cartao>
      )}
      <Filtros>
        <FiltroResponsaveis t={t} />
        <Escolha rotulo="Relatório" valor={tipo} onChange={(v) => mudar(rota, { tipo: v })} opcoes={[{ id: "resumo", rotulo: "Resumo por lote" }, { id: "colab", rotulo: "Por colaborador" }, { id: "diario", rotulo: "Diário: faltas, suspensões e atestados" }]} />
        {tipo === "diario" ? <Data rotulo="Dia" valor={dia} max={hoje} onChange={(v) => mudar(rota, { dia: v })} /> : <Escolha rotulo="Competência" valor={comp} opcoes={opcoesComp(hoje)} onChange={(v) => mudar(rota, { comp: v })} />}
        <Escolha rotulo="Lote" vazio="Todos os lotes" valor={rota.p.lote ?? ""} opcoes={opcoesLote(st.lotes)} onChange={(v) => mudar(rota, { lote: v })} />
      </Filtros>
      <Cartao>
        <Tabela key={`${tipo}|${rota.p.lote}|${rota.p.fiscal}|${rota.p.enc}`} {...tabela} vazio="Nada lançado neste recorte." />
      </Cartao>
    </>
  );
}
