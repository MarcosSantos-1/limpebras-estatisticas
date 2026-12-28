"use client";

import { type Afastamento, addDias, buscaCasa, cmpPessoa, codigo, fmtL, situacaoFolha } from "@limpebras/domain";
import { Search } from "lucide-react";
import { useMemo, useState } from "react";
import { Abas, Aviso, BuscaPessoa, Button, Cartao, Cod, Data, Escolha, Etiqueta, Filtros, Tabela, Texto, Titulo, abrirJanela, campoMotivo } from "@/components/ui";
import { agir } from "@/lib/loja";
import { ir } from "@/lib/rota";
import { type Tela, mudar } from "./comum";

const TIPOS = [{ id: "AF", rotulo: "AF · Afastado" }, { id: "SC", rotulo: "SC · Suspensão contratual" }, { id: "LIC", rotulo: "LIC · Licença" }];

/** O RH informa o período; os dias do período são preenchidos sozinhos e o orientador não altera. */
export function Afastamentos({ st, hoje, ordem, rota }: Tela) {
  const [mat, setMat] = useState("");
  const [cod, setCod] = useState("AF");
  const [inicio, setInicio] = useState("");
  const [retorno, setRetorno] = useState("");
  const [situacao, setSituacao] = useState("");
  const [q, setQ] = useState("");
  const aba = rota.p.aba || "abertos";
  const nomes = useMemo(() => new Map(st.colab.map((c) => [c.mat, c])), [st]);
  const aberto = (a: Afastamento) => a.ativo && (!a.retorno || a.retorno > hoje);
  const semPeriodo = st.colab.filter((c) => c.ativo && situacaoFolha(st, c));
  const lista = st.afastamentos
    .filter((a) => (aba === "abertos" ? aberto(a) : !aberto(a)) && buscaCasa(a.mat, nomes.get(a.mat)?.nome ?? "", q))
    .sort((a, b) => cmpPessoa(ordem)({ mat: a.mat, nome: nomes.get(a.mat)?.nome ?? "" }, { mat: b.mat, nome: nomes.get(b.mat)?.nome ?? "" }) || b.ini.localeCompare(a.ini));

  const registrarRetorno = (a: Afastamento) =>
    abrirJanela({
      titulo: `Retorno de ${nomes.get(a.mat)?.nome ?? a.mat}`,
      corpo: <p>Informe o primeiro dia de volta ao trabalho. Dias já enviados como {a.cod ?? "AF"} a partir dessa data voltam ao orientador.</p>,
      campos: [{ k: "retorno", tipo: "data", rotulo: "Primeiro dia de volta", inicial: a.retorno ?? hoje }],
      ok: "Registrar retorno",
      aoConfirmar: (v) => agir({ tipo: "afast.retorno", id: a.id, retorno: v.retorno! }),
    });
  const cancelar = (a: Afastamento) =>
    abrirJanela({
      titulo: `Cancelar afastamento de ${nomes.get(a.mat)?.nome ?? a.mat}`,
      corpo: <p>Use só para cadastro errado. Para quem voltou ao trabalho, registre o retorno.</p>,
      campos: [campoMotivo()],
      ok: "Cancelar afastamento",
      perigo: true,
      aoConfirmar: (v) => agir({ tipo: "afast.cancelar", id: a.id, motivo: v.motivo! }),
    });
  async function cadastrar() {
    const r = await agir({ tipo: "afast.criar", mat, cod, inicio, retorno, situacao });
    if (r.erro) return;
    setMat("");
    setInicio("");
    setRetorno("");
    setSituacao("");
  }

  return (
    <>
      <Titulo sub="Os dias do período são preenchidos sozinhos na estatística, e o orientador não altera." acao={<Button variant="secondary" onPress={() => ir("r-import", { tipo: "afastamentos" })}>Importar planilha</Button>}>Afastamentos</Titulo>
      {semPeriodo.length > 0 && (
        <Aviso tom="alerta">
          <b>{semPeriodo.length} pessoa(s) com situação na folha, mas sem período cadastrado.</b> Cadastre o início abaixo para o sistema saber quando começa e termina: {semPeriodo.map((c) => `${c.mat} ${c.nome} (${c.situacao})`).join("; ")}.
        </Aviso>
      )}
      <Cartao titulo="Cadastrar afastamento">
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          <BuscaPessoa rotulo="Colaborador" pessoas={st.colab.filter((c) => c.ativo)} valor={mat} onChange={setMat} />
          <Escolha rotulo="Tipo" valor={cod} opcoes={TIPOS} onChange={setCod} />
          <Texto rotulo="Situação na folha (opcional)" valor={situacao} onChange={setSituacao} dica="Sem diagnóstico médico" />
          <Data rotulo="Início" valor={inicio} max={hoje} onChange={setInicio} />
          <Data rotulo="Retorno: primeiro dia de volta (opcional)" valor={retorno} onChange={setRetorno} />
        </div>
        <p className="mt-2 pequeno muted">Se o início for em dias já enviados, eles recebem o código e voltam ao orientador para reenvio.</p>
        <Button className="mt-3" isDisabled={!mat || !inicio} onPress={cadastrar}>Cadastrar afastamento</Button>
      </Cartao>
      <Abas atual={aba} onChange={(v) => mudar(rota, { aba: v })} itens={[{ id: "abertos", rotulo: `Em aberto (${st.afastamentos.filter(aberto).length})` }, { id: "encerrados", rotulo: "Encerrados" }]} />
      <Cartao>
        <Filtros><Texto dica="Matrícula ou nome" valor={q} onChange={setQ} icone={Search} /></Filtros>
        <Tabela
          key={`${aba}|${q}`}
          busca={false}
          vazio="Nenhum afastamento."
          cab={["Colaborador", "Lote", "Tipo", "Início", "Último dia", "Situação", ""]}
          linhas={lista.map((a) => ({
            key: a.id,
            cel: [
              `${a.mat} ${nomes.get(a.mat)?.nome ?? ""}`,
              nomes.get(a.mat)?.lote ?? "",
              <span key="c"><Cod st={st} cod={a.cod ?? "AF"} /> {codigo(st, a.cod ?? "AF")?.nome}</span>,
              fmtL(a.ini),
              a.retorno ? fmtL(addDias(a.retorno, -1)) : "em aberto",
              a.ativo ? a.situacao || "—" : <Etiqueta key="s" tom="neutro">Cancelado</Etiqueta>,
              a.ativo ? <div key="b" className="flex flex-wrap gap-1"><Button size="sm" variant="secondary" onPress={() => registrarRetorno(a)}>{a.retorno ? "Corrigir retorno" : "Registrar retorno"}</Button><Button size="sm" variant="danger-soft" onPress={() => cancelar(a)}>Cancelar</Button></div> : "",
            ],
          }))}
        />
      </Cartao>
    </>
  );
}
