"use client";

import {
  FALTA_ASSINAR, MOTIVOS_CARTAO, ROT_CARTAO, type Cartao as CartaoPonto, type ModoCartao, type OpCartao, analisarCartoes, buscaCasa, cartoesDe, cmpPessoa, compsCartao, consultaGer, fmtEm, nomeU, resumoCartoes, rotCartao, sitCartao, textoPrazo,
} from "@limpebras/domain";
import { Search } from "lucide-react";
import { useState } from "react";
import { Abas, Area, Arquivo, Aviso, BuscaPessoa, Button, Cartao, Escolha, Etiqueta, Filtros, Indicadores, Marca, Tabela, Texto, Titulo, abrirJanela } from "@/components/ui";
import { baixar, planilha, planilhaParaTexto } from "@/lib/exportar";
import { agir, avisar } from "@/lib/loja";
import { type Tela, mudar, opcoesLote } from "./comum";

const opc = (l: string[]) => l.map((x) => ({ id: x, rotulo: x }));

export function CartoesPonto(t: Tela) {
  const { st, u, hoje, rota, ordem } = t;
  const rh = u.perfil === "RH";
  const comps = compsCartao(hoje);
  const comp = comps.includes(rota.p.comp ?? "") ? rota.p.comp! : comps[1]!; // abre no mês anterior
  const aba = rh ? rota.p.aba || "rel" : "rel";
  const [q, setQ] = useState("");
  const todos = cartoesDe(st, comp);
  const escopo = todos.filter((k) => !rota.p.lote || k.lote === rota.p.lote);
  const lista = escopo.filter((k) => (!rota.p.sit || sitCartao(k, hoje) === rota.p.sit) && buscaCasa(k.mat, k.nome, q)).sort(cmpPessoa(ordem));
  const r = resumoCartoes(escopo, hoje);
  const lotes = st.lotes.filter((l) => todos.some((k) => k.lote === l.id));

  async function exportar() {
    const b = await planilha([{
      nome: `Cartões ${comp}`,
      topo: [`Cartão de ponto manual · ${rotCartao(comp)}`, textoPrazo(st, comp)],
      cab: ["Matrícula", "Nome", "Função", "Escala", "Lote", "Situação", "Pendência", "Entregue em"],
      linhas: lista.map((k) => [Number(k.mat), k.nome, k.cargo, k.escala, k.lote || "Sem lote", ROT_CARTAO[sitCartao(k, hoje)].t, k.pend ?? "", k.entregue ? fmtEm(k.entregue.em) : ""]),
    }]);
    baixar(`cartao_ponto_${comp}.xlsx`, b);
    void agir({ tipo: "auditar", acao: "Exportou cartões de ponto", ent: rotCartao(comp), depois: `${lista.length} cartão(ões)` }, true);
  }
  return (
    <>
      <Titulo sub={textoPrazo(st, comp)} acao={<Button variant="secondary" isDisabled={!lista.length} onPress={exportar}>Baixar Excel</Button>}>Cartão de ponto manual</Titulo>
      {rh && <Abas atual={aba} onChange={(v) => mudar(rota, { aba: v })} itens={[{ id: "rel", rotulo: "Acompanhar" }, { id: "RELACAO", rotulo: "Importar relação do mês" }, { id: "ENTREGAS", rotulo: "Importar entregas" }]} />}
      <Filtros>
        <Escolha rotulo="Competência" valor={comp} opcoes={comps.map((c) => ({ id: c, rotulo: rotCartao(c) }))} onChange={(v) => mudar(rota, { comp: v })} />
        {aba === "rel" && (
          <>
            <Escolha rotulo="Lote" vazio="Todos os lotes" valor={rota.p.lote ?? ""} opcoes={opcoesLote(lotes)} onChange={(v) => mudar(rota, { lote: v })} />
            <Escolha rotulo="Situação" vazio="Todas" valor={rota.p.sit ?? ""} opcoes={Object.entries(ROT_CARTAO).map(([id, x]) => ({ id, rotulo: x.t }))} onChange={(v) => mudar(rota, { sit: v })} />
            <Texto rotulo="Colaborador" dica="Matrícula ou nome" valor={q} onChange={setQ} icone={Search} />
          </>
        )}
      </Filtros>
      {aba !== "rel" ? <Importar key={`${aba}|${comp}`} t={t} modo={aba as ModoCartao} comp={comp} /> : (
        <>
          <Indicadores itens={[["Previstos", r.total], ["Entregues", r.ENTREGUE], ["Pendentes", r.PENDENTE], ["Em atraso", r.ATRASO, r.ATRASO > 0], ["Refazer", r.REFAZER, r.REFAZER > 0], ["Aguardando assinatura", r.ASSINATURA, r.ASSINATURA > 0], ["Regularizados", r.REGULARIZADO], ["Concluído", `${r.pct.toLocaleString("pt-BR")}%`]]} />
          <Cartao titulo={`${lista.length} cartão(ões)`} acao={rh && <Button size="sm" variant="secondary" onPress={() => incluir(t, comp)}>Incluir colaborador</Button>}>
            <Tabela
              key={`${comp}|${q}|${rota.p.sit}|${rota.p.lote}`}
              busca={false}
              vazio={todos.length ? "Nenhum cartão neste filtro." : rh ? "A relação deste mês ainda não foi importada." : "O RH ainda não importou a relação deste mês."}
              cab={["Matrícula", "Nome", "Função", "Lote", "Situação", ""]}
              linhas={lista.map((k) => {
                const s = ROT_CARTAO[sitCartao(k, hoje)];
                return { key: k.id, cel: [k.mat, k.nome, k.cargo, k.lote || "Sem lote", <div key="s"><Etiqueta tom={s.c}>{s.t}</Etiqueta>{k.pend && <p className="pequeno">{k.pend}</p>}</div>, <Acoes key="a" t={t} k={k} rh={rh} />] };
              })}
            />
          </Cartao>
        </>
      )}
    </>
  );
}

function incluir({ st }: Tela, comp: string) {
  let mat = "";
  const Campo = () => {
    const [v, setV] = useState("");
    return <BuscaPessoa rotulo="Colaborador" pessoas={st.colab.filter((c) => c.ativo)} valor={v} onChange={(m) => { mat = m; setV(m); }} />;
  };
  abrirJanela({ titulo: `Incluir na relação de ${rotCartao(comp)}`, corpo: <Campo />, ok: "Incluir", aoConfirmar: () => agir({ tipo: "cartao.incluir", comp, mat }) });
}

function Acoes({ t, k, rh }: { t: Tela; k: CartaoPonto; rh: boolean }) {
  const fazer = (op: OpCartao, motivo?: string, detalhe?: string) => agir({ tipo: "cartao.registrar", id: k.id, op, motivo, detalhe });
  const titulo = `${k.mat} · ${k.nome}`;
  const historico = () =>
    abrirJanela({
      titulo: `Histórico · ${titulo}`,
      corpo: <ul className="tempo pequeno">{[...k.hist].reverse().map((h, i) => <li key={i}><b>{h.acao}</b><span className="muted">{fmtEm(h.em)} · {nomeU(t.st, h.por)}</span>{h.motivo && <p>{h.motivo}</p>}</li>)}</ul>,
    });
  const b = (rot: string, f: () => unknown, v: "secondary" | "tertiary" | "danger-soft" = "secondary") => <Button size="sm" variant={v} onPress={() => void f()}>{rot}</Button>;
  if (!rh) return <div className="flex flex-wrap gap-1">{consultaGer(t.u) && b("Histórico", historico, "tertiary")}</div>;
  return (
    <div className="flex flex-wrap gap-1">
      {k.sit === "PENDENTE" && b("Confirmar entrega", () => fazer("ENTREGAR"))}
      {(k.sit === "REFAZER" || k.sit === "ASSINATURA") && b("Regularizar", () => fazer("REGULARIZAR"))}
      {k.entregue && b("Refazer", () => abrirJanela({ titulo: `Refazer cartão · ${titulo}`, campos: [{ k: "motivo", tipo: "escolha", rotulo: "Motivo", opcoes: opc(MOTIVOS_CARTAO) }, { k: "detalhe", tipo: "texto", rotulo: "Detalhe (obrigatório em “Outro motivo”)" }], ok: "Devolver para refazer", aoConfirmar: (v) => fazer("REFAZER", v.motivo, v.detalhe) }), "tertiary")}
      {k.entregue && b("Falta assinatura", () => abrirJanela({ titulo: `Falta assinatura · ${titulo}`, campos: [{ k: "motivo", tipo: "escolha", rotulo: "O que falta", opcoes: opc(FALTA_ASSINAR) }], ok: "Registrar", aoConfirmar: (v) => fazer("ASSINATURA", v.motivo) }), "tertiary")}
      {k.sit === "PENDENTE" && b("Retirar", () => abrirJanela({ titulo: `Retirar da relação · ${titulo}`, campos: [{ k: "detalhe", tipo: "area", rotulo: "Motivo" }], ok: "Retirar", perigo: true, aoConfirmar: (v) => fazer("RETIRAR", undefined, v.detalhe) }), "danger-soft")}
      {b("Histórico", historico, "tertiary")}
    </div>
  );
}

function Importar({ t, modo, comp }: { t: Tela; modo: ModoCartao; comp: string }) {
  const { st } = t;
  const [texto, setTexto] = useState("");
  const [analisado, setAnalisado] = useState<string | null>(null);
  const [retirar, setRetirar] = useState(false);
  const p = analisado === null ? null : analisarCartoes(st, modo, comp, analisado);
  const pendentes = p?.ausentes.filter((k) => k.sit === "PENDENTE").length ?? 0;
  const muda = p?.linhas.filter((l) => !l.erro && l.acao !== "Sem mudança").length ?? 0;
  async function gravar() {
    const r = await agir({ tipo: "cartao.importar", modo, comp, texto: analisado!, retirar });
    if (!r.erro) mudar(t.rota, { aba: "rel", comp });
  }
  return (
    <>
      <Cartao titulo={modo === "RELACAO" ? `Relação de ${rotCartao(comp)}: quem entrega cartão manual` : `Entregas de ${rotCartao(comp)}: cartões recebidos`}>
        <p className="mb-3 text-sm text-muted">Coluna: <b>Matrícula</b>. {modo === "RELACAO" ? "Inclui quem falta e atualiza os dados. Nunca muda uma entrega já registrada." : "Confirma a entrega de quem está pendente. Correções e assinaturas em aberto não mudam."}</p>
        <Area rotulo="Cole as matrículas (uma por linha)" valor={texto} onChange={(v) => { setTexto(v); setAnalisado(null); }} linhas={6} />
        <div className="mt-3 flex flex-wrap gap-2">
          <Button isDisabled={!texto.trim()} onPress={() => setAnalisado(texto)}>Analisar</Button>
          <Arquivo rotulo="Abrir arquivo Excel" aceita=".xlsx,.csv" onArquivo={async (f) => {
            try {
              const c = /\.csv$/i.test(f.name) ? await f.text() : await planilhaParaTexto(await f.arrayBuffer());
              setTexto(c);
              setAnalisado(c);
            } catch {
              avisar("Não foi possível ler o arquivo.", "bad");
            }
          }} />
        </div>
      </Cartao>
      {p && (
        <Cartao titulo={`Conferência: ${p.linhas.length} linha(s)`}>
          {p.erros > 0 && <Aviso tom="bad">{p.erros} linha(s) com erro. Corrija a planilha: nada é gravado enquanto houver erro.</Aviso>}
          {p.ausentes.length > 0 && (
            <Aviso tom="alerta">
              {p.ausentes.length} pessoa(s) da relação atual não estão nesta planilha.
              {pendentes > 0 && <div className="mt-2"><Marca rotulo="Retirar pendentes" marcado={retirar} onChange={setRetirar}><span>Retirar da relação os {pendentes} que ainda estão pendentes (quem já entregou fica).</span></Marca></div>}
            </Aviso>
          )}
          <Tabela cab={["Origem", "Matrícula", "Nome", "O que será feito"]} vazio="Nenhuma matrícula encontrada." linhas={p.linhas.map((l, i) => ({ key: String(i), cel: [l.ref, l.mat, l.nome, l.erro ? <Etiqueta key="e" tom="bad">{l.erro}</Etiqueta> : <span key="o">{l.acao}{l.aviso && <span className="pequeno muted"> · {l.aviso}</span>}</span>] }))} />
          <Button className="mt-3" isDisabled={p.erros > 0 || !(muda || (retirar && pendentes))} onPress={gravar}>Gravar</Button>
        </Cartao>
      )}
    </>
  );
}
