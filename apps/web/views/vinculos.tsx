"use client";

import {
  type LinhaExclusao, type Periodo, type Tom, analisarExclusao, buscaCasa, cmpPessoa, colab, consultaGer, direcionavel, fmtEm, fmtL, lerMatriculas, lotesEnc, movimentos, nomeU, periodosDe, respEm,
} from "@limpebras/domain";
import { Search } from "lucide-react";
import { useMemo, useState } from "react";
import { Abas, Area, Arquivo, Aviso, BuscaPessoa, Button, Cartao, Data, Escolha, Etiqueta, Filtros, Marca, Tabela, Texto, Titulo, abrirJanela, campoMotivo } from "@/components/ui";
import { baixar, pdfTabela, planilha, planilhaParaTexto } from "@/lib/exportar";
import { agir, avisar } from "@/lib/loja";
import { ir } from "@/lib/rota";
import { type Tela, mudar, opcoesLote, opcoesUsuarios } from "./comum";

const rotLote = (l: string) => (l ? (l.startsWith("DIR-") ? "Direcionado ao Coordenador" : `Lote ${l}`) : "Sem lote");

/* ---------- histórico de lotes ---------- */
export function HistoricoLotes(t: Tela) {
  const { st, u, hoje, rota } = t;
  const aba = rota.p.aba || "quem";
  const visiveis = u.perfil === "RH" || consultaGer(u) ? st.lotes : lotesEnc(st, u, hoje);
  return (
    <>
      <Titulo sub="Quem respondia por cada lote e colaborador, período a período. Nada é apagado.">Histórico de lotes</Titulo>
      <Abas atual={aba} onChange={(v) => mudar(rota, { aba: v })} itens={[{ id: "quem", rotulo: "Quem era o responsável" }, { id: "mov", rotulo: "Movimentações" }]} />
      {aba === "mov" ? <Movimentacoes t={t} ids={new Set(visiveis.map((l) => l.id))} /> : <Responsavel t={t} ids={new Set(visiveis.map((l) => l.id))} />}
    </>
  );
}

function Responsavel({ t, ids }: { t: Tela; ids: Set<string> }) {
  const { st, hoje, ordem } = t;
  const [mat, setMat] = useState("");
  const [lote, setLote] = useState("");
  const [data, setData] = useState(hoje);
  const nome = (m: string) => (m ? nomeU(st, m) : "—");
  const x = mat ? colab(st, mat) : undefined;
  const L = st.lotes.find((l) => l.id === lote);
  const pessoas = useMemo(() => st.colab.filter((c) => ids.has(c.lote) || c.vinc?.some((v) => ids.has(v.lote)) || ids.size === st.lotes.length).sort(cmpPessoa(ordem)), [st, ordem]);
  const vale = (p: Periodo) => p.ini <= data && (!p.fim || p.fim >= data);
  const ps = x ? periodosDe(st, x).filter((p) => !p.lote || ids.has(p.lote) || ids.size === st.lotes.length).reverse() : [];
  const r = L && respEm(L, data);
  const periodo = (ini: string, fim: string) => `${ini ? fmtL(ini) : "início do sistema"} a ${fim ? fmtL(fim) : "hoje"}`;
  return (
    <>
      <Cartao titulo="Consultar">
        <div className="grid gap-3 md:grid-cols-3">
          <BuscaPessoa rotulo="Colaborador" pessoas={pessoas} valor={mat} onChange={(m) => { setMat(m); if (m) setLote(""); }} />
          <Escolha rotulo="Ou lote" vazio="Escolher lote" valor={lote} opcoes={opcoesLote(st.lotes.filter((l) => ids.has(l.id) && !l.dir))} onChange={(v) => { setLote(v); if (v) setMat(""); }} />
          <Data rotulo="Na data" valor={data} onChange={(v) => setData(v || hoje)} />
        </div>
      </Cartao>
      {r && L && (
        <Cartao titulo={`Lote ${L.id} em ${fmtL(data)}`}>
          <p>Orientador: <b>{nome(r.fiscal)}</b> · Encarregado: <b>{nome(r.enc)}</b> · Coordenador: <b>{nome(r.coord)}</b></p>
          <Tabela
            vazio="Nenhuma troca de responsável registrada neste lote."
            cab={["Desde", "Orientador", "Encarregado", "Coordenador", "Motivo", "Registrado por"]}
            linhas={[...(L.resp ?? [])].reverse().map((q, i) => ({ key: String(i), cel: [q.ini ? fmtL(q.ini) : "início do sistema", nome(q.fiscal), nome(q.enc), nome(q.coord), q.motivo ?? "", q.por ? `${nome(q.por)} em ${fmtEm(q.em!)}` : ""] }))}
          />
        </Cartao>
      )}
      {x && (
        <Cartao titulo={`${x.mat} · ${x.nome}`}>
          <Tabela
            vazio="Sem períodos nos seus lotes."
            cab={["Período", "Lote", "Orientador", "Encarregado", "Coordenador", ""]}
            linhas={ps.map((p, i) => ({ key: String(i), cel: [periodo(p.ini, p.fim), rotLote(p.lote), nome(p.fiscal), nome(p.enc), nome(p.coord), vale(p) ? <Etiqueta key="v" tom="ok">Em {fmtL(data)}</Etiqueta> : ""] }))}
          />
        </Cartao>
      )}
      <p className="pequeno muted">O histórico começa quando esta função entrou no ar. Trocas anteriores não são reconstruídas: aparecem como “início do sistema”.</p>
    </>
  );
}

function Movimentacoes({ t, ids }: { t: Tela; ids: Set<string> }) {
  const { st, hoje, rota } = t;
  const [q, setQ] = useState("");
  const [de, setDe] = useState("");
  const [ate, setAte] = useState("");
  const todos = useMemo(() => movimentos(st).filter((m) => m.lotes.some((l) => ids.has(l))), [st]);
  const f = rota.p;
  const lista = todos.filter((m) => (!f.lote || m.lotes.includes(f.lote)) && (!f.tipo || m.tipo === f.tipo) && (!f.resp || m.pessoas.includes(f.resp)) && (!de || m.ini >= de) && (!ate || m.ini <= ate) && (!q || (!!m.mat && buscaCasa(m.mat, m.nome, q))));
  const resp = st.usuarios.filter((x) => todos.some((m) => m.pessoas.includes(x.mat)));
  const cab = ["Vale desde", "Tipo", "Colaborador", "Lote", "De", "Para", "Motivo", "Registrado por", "Em"];
  const linhas = lista.map((m) => [fmtL(m.ini), m.tipo, m.mat ? `${m.mat} ${m.nome}` : "", m.lotes.filter(Boolean).join(" → "), m.de, m.para, m.motivo, nomeU(st, m.por), m.em ? fmtEm(m.em) : ""]);
  async function exportar(modo: "Excel" | "PDF") {
    if (modo === "Excel") baixar(`historico_lotes_${hoje}.xlsx`, await planilha([{ nome: "Movimentações", cab, linhas }]));
    else baixar(`historico_lotes_${hoje}.pdf`, await pdfTabela("Histórico de lotes · movimentações", `${lista.length} registro(s)`, t.u, cab, linhas));
    void agir({ tipo: "auditar", acao: `Exportou histórico de lotes (${modo})`, ent: f.lote ? `Lote ${f.lote}` : "Todos os lotes", depois: `${lista.length} registro(s)` }, true);
  }
  return (
    <>
      <Filtros>
        <Texto rotulo="Colaborador" dica="Matrícula ou nome" valor={q} onChange={setQ} icone={Search} />
        <Escolha rotulo="Lote" vazio="Todos os lotes" valor={f.lote ?? ""} opcoes={opcoesLote(st.lotes.filter((l) => ids.has(l.id)))} onChange={(v) => mudar(rota, { lote: v })} />
        <Escolha rotulo="Tipo" vazio="Todos" valor={f.tipo ?? ""} opcoes={["Mudança de lote", "Troca de responsável"].map((x) => ({ id: x, rotulo: x }))} onChange={(v) => mudar(rota, { tipo: v })} />
        <Escolha rotulo="Responsável" vazio="Todos" valor={f.resp ?? ""} opcoes={opcoesUsuarios(resp)} onChange={(v) => mudar(rota, { resp: v })} />
        <Data rotulo="De" valor={de} onChange={setDe} />
        <Data rotulo="Até" valor={ate} onChange={setAte} />
      </Filtros>
      <Cartao titulo={`${lista.length} movimentação(ões)`} acao={<div className="flex gap-2"><Button size="sm" variant="secondary" isDisabled={!lista.length} onPress={() => exportar("Excel")}>Baixar Excel</Button><Button size="sm" variant="secondary" isDisabled={!lista.length} onPress={() => exportar("PDF")}>Baixar PDF</Button></div>}>
        <Tabela key={JSON.stringify([f, q, de, ate])} busca={false} vazio="Nenhuma movimentação registrada." cab={cab} linhas={lista.map((m, i) => ({ key: m.key, cel: linhas[i]! }))} />
      </Cartao>
    </>
  );
}

/* ---------- direcionar ao Coordenador ---------- */
export function Direcionar(t: Tela) {
  const { st, hoje, rota, ordem } = t;
  const [sel, setSel] = useState<string[]>([]);
  const [q, setQ] = useState("");
  const aba = rota.p.aba || "sem";
  const dir = new Map(st.lotes.filter((l) => l.dir).map((l) => [l.id, l]));
  const pessoas = st.colab.filter((c) => direcionavel(st, c)).sort(cmpPessoa(ordem));
  const com = pessoas.filter((c) => dir.has(c.lote));
  const sem = pessoas.filter((c) => !dir.has(c.lote));
  const lista = (aba === "com" ? com : sem).filter((c) => buscaCasa(c.mat, c.nome, q));
  const marcados = sel.filter((m) => lista.some((c) => c.mat === m));
  const coords = st.usuarios.filter((x) => x.perfil === "SUPERVISOR" && x.ativo);
  const limpar = async (p: ReturnType<typeof agir>) => { const r = await p; if (!r.erro) setSel([]); return r; };
  const direcionar = () =>
    abrirJanela({
      titulo: aba === "com" ? "Trocar o Coordenador" : "Direcionar ao Coordenador",
      corpo: <p>{marcados.length} colaborador(es). O Coordenador preenche a estatística deles e envia direto ao RH.</p>,
      campos: [
        { k: "coord", tipo: "escolha", rotulo: "Coordenador", opcoes: opcoesUsuarios(coords) },
        { k: "inicio", tipo: "data", rotulo: "A partir de", inicial: hoje, max: hoje },
        campoMotivo("Justificativa"),
      ],
      ok: "Direcionar",
      aoConfirmar: (v) => limpar(agir({ tipo: "colab.direcionar", mats: marcados, coord: v.coord!, inicio: v.inicio!, motivo: v.motivo! })),
    });
  const retirar = () =>
    abrirJanela({
      titulo: "Retirar do direcionamento",
      corpo: <p>{marcados.length} colaborador(es) voltam a ficar sem lote. Os lançamentos já feitos continuam guardados.</p>,
      campos: [campoMotivo("Justificativa")],
      ok: "Retirar",
      perigo: true,
      aoConfirmar: (v) => limpar(agir({ tipo: "colab.retirar", mats: marcados, motivo: v.motivo! })),
    });
  return (
    <>
      <Titulo sub="Para quem está ativo e sem orientador nem encarregado. O Coordenador escolhido preenche e envia; o RH finaliza.">Direcionar ao Coordenador</Titulo>
      <Abas atual={aba} onChange={(v) => { setSel([]); mudar(rota, { aba: v }); }} itens={[{ id: "sem", rotulo: `Sem responsável (${sem.length})` }, { id: "com", rotulo: `Direcionados (${com.length})` }]} />
      <Filtros><Texto dica="Matrícula ou nome" valor={q} onChange={setQ} icone={Search} /></Filtros>
      <Cartao>
        <div className="mb-3 flex flex-wrap items-center gap-3">
          <Marca rotulo="Selecionar todos" marcado={!!lista.length && marcados.length === lista.length} onChange={(v) => setSel(v ? lista.map((c) => c.mat) : [])}><span className="text-sm">Todos ({lista.length})</span></Marca>
          <Button size="sm" isDisabled={!marcados.length} onPress={direcionar}>{aba === "com" ? "Trocar Coordenador" : "Direcionar"} ({marcados.length})</Button>
          {aba === "com" && <Button size="sm" variant="danger-soft" isDisabled={!marcados.length} onPress={retirar}>Retirar</Button>}
        </div>
        <Tabela
          key={`${aba}|${q}`}
          busca={false}
          vazio={aba === "com" ? "Ninguém direcionado." : "Todos têm orientador ou encarregado."}
          cab={["", "Matrícula", "Nome", "Cargo", aba === "com" ? "Coordenador" : "Lote", "Desde"]}
          linhas={lista.map((c) => ({ key: c.mat, cel: [<Marca key="m" rotulo={`Selecionar ${c.nome}`} marcado={marcados.includes(c.mat)} onChange={(v) => setSel(v ? [...marcados, c.mat] : marcados.filter((m) => m !== c.mat))} />, c.mat, c.nome, c.cargo, aba === "com" ? nomeU(st, dir.get(c.lote)!.coord) : c.lote || "sem lote", c.vinc?.at(-1)?.ini ? fmtL(c.vinc.at(-1)!.ini) : "—"] }))}
        />
      </Cartao>
    </>
  );
}

/* ---------- exclusão definitiva ---------- */
export function ExcluirColaboradores(t: Tela) {
  const { st } = t;
  const [mat, setMat] = useState("");
  const [texto, setTexto] = useState("");
  const [prev, setPrev] = useState<LinhaExclusao[] | null>(null);
  const analisar = (tx: string) => {
    const l = lerMatriculas(tx);
    if (!l.length) return avisar("Nenhuma matrícula encontrada.", "bad");
    setPrev(analisarExclusao(st, l));
  };
  const erros = prev?.filter((l) => l.erro).length ?? 0;
  const confirmar = () =>
    abrirJanela({
      titulo: `Excluir ${prev!.length} colaborador(es)?`,
      corpo: <p>O cadastro, as férias, os atestados e os afastamentos são apagados e <b>não voltam</b>. O registro da exclusão fica na auditoria.</p>,
      campos: [campoMotivo("Justificativa")],
      ok: "Excluir definitivamente",
      perigo: true,
      aoConfirmar: async (v) => {
        const r = await agir({ tipo: "colab.excluir", mats: prev!.map((l) => l.mat), motivo: v.motivo! });
        if (!r.erro) { setPrev(null); setTexto(""); setMat(""); }
        return r;
      },
    });
  const tom = (l: LinhaExclusao): Tom => (l.erro ? "bad" : "ok");
  return (
    <>
      <Titulo sub="Só para cadastro feito por engano. Quem já tem lançamento, acompanhamento, reembolso ou cartão de ponto não pode ser excluído." acao={<Button variant="secondary" onPress={() => ir("r-colab")}>Voltar aos colaboradores</Button>}>Excluir colaboradores</Titulo>
      <Cartao titulo="Escolher">
        <div className="grid gap-3 md:grid-cols-2">
          <BuscaPessoa rotulo="Um colaborador" pessoas={st.colab} valor={mat} onChange={(m) => { setMat(m); setPrev(m ? analisarExclusao(st, [{ ref: "Escolhido", mat: m, nome: "" }]) : null); }} />
          <Area rotulo="Ou cole uma lista (Matrícula; Nome opcional)" valor={texto} onChange={(v) => { setTexto(v); setPrev(null); }} linhas={4} />
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button variant="secondary" isDisabled={!texto.trim()} onPress={() => analisar(texto)}>Conferir lista</Button>
          <Arquivo rotulo="Abrir arquivo Excel" aceita=".xlsx,.csv" onArquivo={async (f) => {
            try {
              const c = /\.csv$/i.test(f.name) ? await f.text() : await planilhaParaTexto(await f.arrayBuffer());
              setTexto(c);
              analisar(c);
            } catch {
              avisar("Não foi possível ler o arquivo.", "bad");
            }
          }} />
        </div>
      </Cartao>
      {prev && (
        <Cartao titulo={`Conferência: ${prev.length} linha(s)`}>
          {erros > 0 && <Aviso tom="bad">{erros} linha(s) com erro. Enquanto houver erro, nada é excluído.</Aviso>}
          <Tabela cab={["Origem", "Matrícula", "Nome", "O que sai junto", "Situação"]} linhas={prev.map((l, i) => ({ key: String(i), cel: [l.ref, l.mat, l.nome, l.sai || "só o cadastro", <div key="s"><Etiqueta tom={tom(l)}>{l.erro ? "Bloqueado" : "Pode excluir"}</Etiqueta><p className="pequeno">{l.erro || l.aviso}</p></div>] }))} />
          <Button className="mt-3" variant="danger" isDisabled={erros > 0} onPress={confirmar}>Excluir {prev.length}</Button>
        </Cartao>
      )}
    </>
  );
}

/* ---------- consulta de colaboradores (Coordenador e Gerência) ---------- */
export function ConsultaColaboradores(t: Tela) {
  const { st, hoje, rota, ordem } = t;
  const [q, setQ] = useState("");
  const f = rota.p;
  const L = new Map(st.lotes.map((l) => [l.id, l]));
  const sit = f.sit || "ativos";
  const lista = st.colab.filter((c) => (!f.lote || (f.lote === "sem" ? !c.lote : c.lote === f.lote)) && (sit === "todos" || c.ativo === (sit === "ativos")) && buscaCasa(c.mat, c.nome, q)).sort(cmpPessoa(ordem));
  const situacao = (c: (typeof lista)[number]) => (c.desligado ? `Desligado em ${fmtL(c.desligado)}` : c.ativo ? "Ativo" : "Inativo");
  async function exportar() {
    const b = await planilha([{
      nome: "Colaboradores",
      cab: ["Matrícula", "Nome", "Função", "Unidade", "Lote", "Orientador", "Encarregado", "Coordenador", "Escala", "Admissão", "Situação"],
      linhas: lista.map((c) => { const l = L.get(c.lote); return [Number(c.mat), c.nome, c.cargo, l?.unidade ?? c.unidade ?? "", l?.dir ? "Direcionado" : c.lote || "Sem lote", l && !l.dir ? nomeU(st, l.fiscal) : "", l?.enc ? nomeU(st, l.enc) : "", l?.coord ? nomeU(st, l.coord) : "", c.escala ?? "", c.admissao ? fmtL(c.admissao) : "", situacao(c)]; }),
    }]);
    baixar(`colaboradores_${hoje}.xlsx`, b);
    void agir({ tipo: "auditar", acao: "Exportou colaboradores", ent: f.lote ? `Lote ${f.lote}` : "Todos os lotes", depois: `${lista.length} colaborador(es)` }, true);
  }
  return (
    <>
      <Titulo sub="Consulta do cadastro. Só o RH altera." acao={<Button isDisabled={!lista.length} onPress={exportar}>Baixar Excel</Button>}>Colaboradores</Titulo>
      <Filtros>
        <Texto rotulo="Buscar por nome ou matrícula" valor={q} onChange={setQ} icone={Search} />
        <Escolha rotulo="Lote" vazio="Todos os lotes" valor={f.lote ?? ""} opcoes={[{ id: "sem", rotulo: "Sem lote" }, ...opcoesLote(st.lotes)]} onChange={(v) => mudar(rota, { lote: v })} />
        <Escolha rotulo="Cadastro" valor={sit} opcoes={[{ id: "ativos", rotulo: "Ativos" }, { id: "inativos", rotulo: "Inativos" }, { id: "todos", rotulo: "Todos" }]} onChange={(v) => mudar(rota, { sit: v })} />
      </Filtros>
      <Cartao titulo={`${lista.length} colaborador(es)`}>
        <Tabela key={`${q}|${f.lote}|${sit}`} busca={false} cab={["Matrícula", "Nome", "Cargo", "Lote", "Orientador", "Situação"]} linhas={lista.map((c) => { const l = L.get(c.lote); return { key: c.mat, cel: [c.mat, c.nome, c.cargo, l?.dir ? "Direcionado" : c.lote || "sem lote", l ? nomeU(st, l.fiscal) : "—", situacao(c)] }; })} />
      </Cartao>
    </>
  );
}
