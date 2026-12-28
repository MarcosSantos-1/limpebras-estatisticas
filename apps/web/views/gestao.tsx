"use client";

import {
  type Reembolso, type StatusReemb, DSEM, OPC_CONTATO, ROT_ALERTA, ST_REEMB, TEXTO_CONSEC_RH, alertasDia, casosConsecutivos, colab, colabsLote, compDe, coordResp, diaSemana, fichaDe, fmt, fmtEm, fmtL, lote as acharLote, type Lote, lotesCoordResp, lotesEnc, lotesFiscal, motivoFinalDe, nomeU,
} from "@limpebras/domain";
import { useMemo, useState } from "react";
import { Abas, Aviso, BuscaPessoa, Button, Cartao, Data, Escolha, Etiqueta, Filtros, Indicadores, Tabela, Texto, Titulo, abrirJanela, campoMotivo } from "@/components/ui";
import { agir } from "@/lib/loja";
import { ir } from "@/lib/rota";
import { CartaoExperiencia } from "./folha";
import { fila } from "./campo";
import { Status, type Tela, compAtual, mudar, opcoesComp, opcoesLote, opcoesUsuarios, resumoAlertas } from "./comum";

/* ---------- coordenador e gerência ---------- */
function diasComAlerta({ st, hoje }: Tela, comp: string, lote?: string) {
  return Object.values(st.est)
    .filter((e) => e.status !== "RASCUNHO" && e.status !== "REABERTA" && compDe(e.data, hoje)?.id === comp && (!lote || e.lote === lote))
    .map((e) => ({ e, a: alertasDia(st, e.lote, e.data, e.itens) }))
    .filter((x) => x.a.length)
    .sort((x, y) => y.e.data.localeCompare(x.e.data) || x.e.lote.localeCompare(y.e.lote));
}
const filtrosAlerta = (t: Tela) => (
  <Filtros>
    <Escolha rotulo="Competência" valor={t.rota.p.comp || compAtual(t.hoje)} opcoes={opcoesComp(t.hoje)} onChange={(v) => mudar(t.rota, { comp: v })} />
    <Escolha rotulo="Lote" vazio="Todos os lotes" valor={t.rota.p.lote ?? ""} opcoes={opcoesLote(t.st.lotes)} onChange={(v) => mudar(t.rota, { lote: v })} />
  </Filtros>
);

export function PainelGerencial(t: Tela) {
  const { st, u, hoje, rota } = t;
  const lista = diasComAlerta(t, rota.p.comp || compAtual(hoje), rota.p.lote);
  const por: Record<string, number> = {};
  for (const x of lista) for (const a of x.a) por[a.tipo] = (por[a.tipo] ?? 0) + 1;
  const ger = u.perfil === "GERENCIA";
  const pend = st.reemb.filter((r) => r.status === "ENVIADA" && (ger || coordResp(st, acharLote(st, r.lote)) === u.mat)).length;
  const sem = lotesCoordResp(st, u).filter((l) => !l.dir);
  const meus = lotesFiscal(st, u, hoje).filter((l) => l.dir && colabsLote(st, l.id).length);
  const filaSem = sem.length ? fila(t, {}) : [];
  return (
    <>
      <Titulo sub={ger ? "Gerência · consulta de todos os lotes, análise dos alertas e acompanhamento dos reembolsos (sem aprovar)" : "Coordenador · consulta e análise de todos os lotes; aprova os reembolsos dos lotes em que é o responsável"}>Olá, {u.nome.split(" ")[0]}</Titulo>
      {filtrosAlerta(t)}
      <Indicadores itens={[...(["FALTA", "CONSEC", "FOLGA", "FERIADO"] as const).map((k) => [ROT_ALERTA[k], por[k] ?? 0, !!por[k]] as [string, number, boolean]), [ger ? "Reembolsos com o Coordenador" : "Reembolsos para aprovar", pend, pend > 0]]} />
      <div className="flex flex-wrap gap-2">
        <Button onPress={() => ir("s-analise", rota.p)}>Analisar dias com alertas ({lista.length})</Button>
        <Button variant="secondary" onPress={() => ir("s-reemb")}>Reembolsos ({pend})</Button>
      </div>
      <CartaoExperiencia t={t} v="s-exper" />
      {meus.length > 0 && (
        <Cartao titulo="Colaboradores direcionados a você" acao={<Button size="sm" onPress={() => ir("f-preencher")}>Preencher</Button>}>
          <p className="text-sm text-muted">{meus.reduce((n, l) => n + colabsLote(st, l.id).length, 0)} colaborador(es) sem orientador e sem encarregado. Você preenche a estatística e envia direto ao RH.</p>
        </Cartao>
      )}
      {sem.length > 0 && (
        <Cartao titulo={`Lotes sem encarregado · aguardando você (${filaSem.length})`} acao={<Button size="sm" onPress={() => ir("s-aprovar")}>Abrir</Button>}>
          <p className="text-sm text-muted">Você é o Coordenador responsável: a estatística destes lotes chega a você e segue ao RH.</p>
        </Cartao>
      )}
    </>
  );
}

export function Analise(t: Tela) {
  const { rota, hoje } = t;
  const lista = diasComAlerta(t, rota.p.comp || compAtual(hoje), rota.p.lote);
  return (
    <>
      <Titulo sub="Dias enviados com alertas de lançamento. Consulta e análise.">Acompanhamento das estatísticas</Titulo>
      {filtrosAlerta(t)}
      <Cartao>
        <Tabela
          vazio="Nenhum dia com alerta nesta competência."
          cab={["Dia", "Lote", "Situação", "Alertas", ""]}
          linhas={lista.map((x) => ({ key: `${x.e.lote}|${x.e.data}`, cel: [`${DSEM[diaSemana(x.e.data)]} ${fmt(x.e.data)}`, x.e.lote, <Status key="s" s={x.e.status} />, resumoAlertas(x.a).join(" · "), <Button key="b" size="sm" variant="tertiary" onPress={() => ir("s-conferir", { k: `${x.e.lote}|${x.e.data}`, volta: "s-analise" })}>Analisar</Button>] }))}
        />
      </Cartao>
    </>
  );
}

/* ---------- acompanhamento de ausências ---------- */
export function Acompanhamentos(t: Tela) {
  const { st, u } = t;
  const rh = u.perfil === "RH";
  const { p } = t.rota;
  const base = useMemo(() => casosConsecutivos(st), [st]);
  const todos = base.filter((c) => {
    const L = acharLote(st, c.lote);
    return (!p.lote || c.lote === p.lote) && (!p.fiscal || L?.fiscal === p.fiscal) && (!p.enc || L?.enc === p.enc);
  });
  const com = (k: "fiscal" | "enc") => opcoesUsuarios(st.usuarios.filter((x) => st.lotes.some((l) => l[k] === x.mat)));
  const final = (key: string) => fichaDe(st, key).status === "FINALIZADO";
  const aba = p.aba === "final" ? "final" : "andamento";
  const nFinal = todos.filter((c) => final(c.key)).length;
  const casos = todos.filter((c) => final(c.key) === (aba === "final"));
  return (
    <>
      <Titulo sub="Aberto automaticamente na 3ª falta injustificada seguida. A ficha nunca desliga nem classifica: a decisão é do RH.">Acompanhamento de ausências{rh ? "" : " (consulta)"}</Titulo>
      <Aviso tom="alerta"><b>{TEXTO_CONSEC_RH[0]}</b><p className="mt-1 whitespace-pre-line">{TEXTO_CONSEC_RH[1]}</p></Aviso>
      <Filtros>
        <Escolha rotulo="Lote" vazio="Todos os lotes" valor={p.lote ?? ""} opcoes={opcoesLote(st.lotes)} onChange={(v) => mudar(t.rota, { lote: v })} />
        <Escolha rotulo="Orientador" vazio="Todos os orientadores" valor={p.fiscal ?? ""} opcoes={com("fiscal")} onChange={(v) => mudar(t.rota, { fiscal: v })} />
        <Escolha rotulo="Encarregado" vazio="Todos os encarregados" valor={p.enc ?? ""} opcoes={com("enc")} onChange={(v) => mudar(t.rota, { enc: v })} />
      </Filtros>
      <Abas atual={aba} onChange={(v) => mudar(t.rota, { aba: v })} itens={[{ id: "andamento", rotulo: `Em andamento (${todos.length - nFinal})` }, { id: "final", rotulo: `Finalizado (${nFinal})` }]} />
      <Cartao>
        <Tabela
          key={aba}
          vazio={aba === "final" ? "Nenhum acompanhamento finalizado." : "Nenhum acompanhamento em andamento."}
          cab={["Colaborador", "Lote", "Faltas", "Situação", ...(aba === "final" ? ["Motivo da finalização"] : []), ...(rh ? ["Último registro", ""] : [])]}
          linhas={casos.map((c) => {
            const f = fichaDe(st, c.key);
            const ult = f.eventos.at(-1);
            const contato = () =>
              abrirJanela({
                titulo: `Registrar contato · ${c.mat} ${c.nome}`,
                campos: [
                  { k: "meio", tipo: "escolha", rotulo: "Meio", inicial: "Telefone", opcoes: ["Telefone", "WhatsApp / mensagem", "E-mail", "Visita / contato pessoal", "Carta / telegrama", "Outro"].map((x) => ({ id: x, rotulo: x })) },
                  { k: "consg", tipo: "escolha", rotulo: "Conseguiu falar?", inicial: "nao", opcoes: OPC_CONTATO.map(([id, rotulo]) => ({ id, rotulo })) },
                  campoMotivo("O que foi tratado"),
                ],
                ok: "Registrar",
                aoConfirmar: (v) => agir({ tipo: "acomp.contato", key: c.key, meio: v.meio!, conseguiu: v.consg!, motivo: v.motivo! }),
              });
            const finalizar = () =>
              abrirJanela({
                titulo: `Finalizar acompanhamento · ${c.mat}`,
                campos: [
                  { k: "enc", tipo: "escolha", rotulo: "Motivo do encerramento", inicial: "Colaborador retornou ao trabalho", opcoes: ["Colaborador retornou ao trabalho", "Ausência justificada (documento recebido)", "Lançamentos corrigidos (não eram faltas)", "Encaminhado para as medidas cabíveis (fora do sistema)", "Aplicado abandono", "Outro motivo"].map((x) => ({ id: x, rotulo: x })) },
                  campoMotivo("Detalhes"),
                ],
                ok: "Finalizar",
                aoConfirmar: (v) => agir({ tipo: "acomp.finalizar", key: c.key, encerramento: v.enc!, motivo: v.motivo! }),
              });
            const registros = () =>
              abrirJanela({
                titulo: `Registros · ${c.mat} ${c.nome}`,
                corpo: (
                  <ul className="tempo pequeno">
                    {[...f.eventos].reverse().map((e, i) => <li key={i}><b>{e.tipo}</b><span className="muted">{fmtEm(e.em)} · {nomeU(st, e.por)}</span><p>{e.texto}</p></li>)}
                  </ul>
                ),
              });
            return {
              key: c.key,
              cel: [
                `${c.mat} ${c.nome}`,
                c.lote,
                c.datas.map(fmt).join(", "),
                <Etiqueta key="s" tom={f.status === "FINALIZADO" ? "ok" : f.status === "EM_ACOMPANHAMENTO" ? "info" : "alerta"}>{f.status === "FINALIZADO" ? "Finalizado" : f.status === "EM_ACOMPANHAMENTO" ? "Em acompanhamento" : "Aberto"}</Etiqueta>,
                ...(aba === "final" ? [motivoFinalDe(f) || "—"] : []),
                ...(rh ? [
                ult ? <div key="u" className="max-w-xs text-xs">{ult.tipo}: {ult.texto}<p className="text-muted">{fmtEm(ult.em)} · {nomeU(st, ult.por)}</p></div> : "—",
                <div key="a" className="flex flex-wrap gap-1">
                  {f.status !== "FINALIZADO" && <><Button size="sm" variant="secondary" onPress={contato}>Contato</Button><Button size="sm" variant="tertiary" onPress={finalizar}>Finalizar</Button></>}
                  {f.eventos.length > 0 && <Button size="sm" variant="ghost" onPress={registros}>Registros</Button>}
                </div>,
                ] : []),
              ],
            };
          })}
        />
      </Cartao>
    </>
  );
}

/* ---------- reembolsos ---------- */
const reais = (v?: number | null) => (v ? v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }) : "—");
const StatusR = ({ s }: { s: StatusReemb }) => <Etiqueta tom={ST_REEMB[s].c}>{ST_REEMB[s].t}</Etiqueta>;

function TabelaReemb({ t, lista, botoes, vazio }: { t: Tela; lista: Reembolso[]; botoes: (r: Reembolso) => React.ReactNode; vazio: string }) {
  const { st } = t;
  const historico = (r: Reembolso) =>
    abrirJanela({
      titulo: `Reembolso #${r.num} · ${r.mat} ${colab(st, r.mat)?.nome ?? ""}`,
      corpo: (
        <>
          <p><StatusR s={r.status} /> · referência {fmtL(r.data)} · lote {r.lote} · solicitado por {nomeU(st, r.enc)}</p>
          <p><b>Motivo:</b> {r.motivo}</p>
          <p>{r.valor ? <><b>Valor calculado pelo RH:</b> {reais(r.valor)} · por {nomeU(st, r.calcPor)} em {fmtEm(r.calcEm)}</> : "Valor ainda não calculado pelo RH."}</p>
          <ul className="flex flex-col gap-2">
            {[...r.hist].reverse().map((h, i) => (
              <li key={i}><b>{h.acao}</b><p className="text-xs text-muted">{fmtEm(h.em)} · {nomeU(st, h.por)}</p>{h.motivo && <p className="text-xs">{h.motivo}</p>}</li>
            ))}
          </ul>
        </>
      ),
    });
  return (
    <Tabela
      vazio={vazio}
      cab={["Nº", "Colaborador", "Lote", "Data", "Motivo", "Solicitante", "Situação", "Valor", ""]}
      linhas={lista.map((r) => ({ key: r.id, cel: [`#${r.num}`, `${r.mat} ${colab(st, r.mat)?.nome ?? ""}`, r.lote, fmtL(r.data), <div key="m" className="max-w-56 text-xs">{r.motivo}</div>, nomeU(st, r.enc), <StatusR key="s" s={r.status} />, reais(r.valor), <div key="b" className="flex flex-wrap gap-1">{botoes(r)}<Button size="sm" variant="ghost" onPress={() => historico(r)}>Histórico</Button></div>] }))}
    />
  );
}

const devolverR = (r: Reembolso) =>
  abrirJanela({ titulo: `Devolver reembolso #${r.num} para correção`, campos: [campoMotivo("O que precisa ser corrigido ou informado")], ok: "Devolver", perigo: true, aoConfirmar: (v) => agir({ tipo: "reemb.devolver", id: r.id, motivo: v.motivo! }) });

const corrigirR = (r: Reembolso, hoje: string) =>
  abrirJanela({
    titulo: `Corrigir reembolso #${r.num}`,
    corpo: <Aviso tom="alerta">Devolvido: {r.hist.filter((h) => h.motivo).at(-1)?.motivo}</Aviso>,
    campos: [{ k: "data", tipo: "data", rotulo: "Data de referência", inicial: r.data, max: hoje }, { k: "motivo", tipo: "area", rotulo: "Motivo", inicial: r.motivo }],
    ok: "Reenviar",
    aoConfirmar: (v) => agir({ tipo: "reemb.corrigir", id: r.id, data: v.data!, motivo: v.motivo! }),
  });

/** Formulário de quem solicita: o encarregado ou, no lote sem encarregado, o Coordenador responsável. */
function NovaSolicitacao({ t, lotes, titulo, enviar, aviso }: { t: Tela; lotes: Lote[]; titulo: string; enviar: string; aviso?: string }) {
  const { st, hoje, ordem } = t;
  const [mat, setMat] = useState("");
  const [data, setData] = useState(hoje);
  const [motivo, setMotivo] = useState("");
  const pessoas = lotes.flatMap((L) => colabsLote(st, L.id, ordem)).map((c) => ({ mat: c.mat, nome: c.nome, extra: `lote ${c.lote}` }));
  return (
      <Cartao titulo={titulo}>
        {aviso && <p className="mb-3 text-sm text-muted">{aviso}</p>}
        <div className="grid gap-3 md:grid-cols-2">
          <BuscaPessoa rotulo="Colaborador" pessoas={pessoas} valor={mat} onChange={setMat} />
          <Data rotulo="Data de referência" valor={data} max={hoje} onChange={setData} />
          <div className="md:col-span-2"><Texto rotulo="Motivo" valor={motivo} onChange={setMotivo} dica="O que foi pago e por quê" /></div>
        </div>
        <Button className="mt-3" isDisabled={!mat || !motivo.trim()} onPress={async () => { const r = await agir({ tipo: "reemb.criar", mat, data, motivo }); if (!r.erro) { setMat(""); setMotivo(""); } }}>{enviar}</Button>
      </Cartao>
  );
}

export function ReembolsoEncarregado(t: Tela) {
  const { st, u, hoje } = t;
  const meus = st.reemb.filter((r) => r.enc === u.mat).sort((a, b) => b.num - a.num);
  return (
    <>
      <Titulo sub="Você solicita; o coordenador aprova e o RH calcula o valor e finaliza.">Reembolsos</Titulo>
      <NovaSolicitacao t={t} lotes={lotesEnc(st, u, hoje)} titulo="Nova solicitação" enviar="Enviar ao coordenador" />
      <Cartao titulo="Minhas solicitações">
        <TabelaReemb t={t} lista={meus} vazio="Nenhuma solicitação." botoes={(r) => r.status === "DEVOLVIDA" && <Button size="sm" onPress={() => corrigirR(r, hoje)}>Corrigir</Button>} />
      </Cartao>
    </>
  );
}

export function ReembolsoGerencial(t: Tela) {
  const { st, u, hoje, rota } = t;
  const ger = u.perfil === "GERENCIA";
  const semEnc = lotesCoordResp(st, u);
  const aba = rota.p.aba || "aguard";
  const meu = (r: Reembolso) => coordResp(st, acharLote(st, r.lote)) === u.mat && r.enc !== u.mat;
  const temMinhas = semEnc.length > 0 || st.reemb.some((r) => r.enc === u.mat);
  const lista = st.reemb.filter((r) => (aba === "aguard" ? r.status === "ENVIADA" && (ger || meu(r)) : aba === "aprov" ? ["AGUARDANDO_RH", "EM_ANALISE_RH", "FINALIZADA"].includes(r.status) : aba === "minhas" ? r.enc === u.mat : true)).sort((a, b) => a.num - b.num);
  const aprovar = (r: Reembolso) =>
    abrirJanela({ titulo: `Aprovar reembolso #${r.num}?`, corpo: <><p>Ao aprovar, segue automaticamente para o RH.</p><p><b>Motivo:</b> {r.motivo}</p></>, ok: "Aprovar", aoConfirmar: () => agir({ tipo: "reemb.aprovar", id: r.id }) });
  const observar = (r: Reembolso) =>
    abrirJanela({ titulo: `Observação de análise · #${r.num}`, campos: [{ k: "texto", tipo: "area", rotulo: "Observação" }], ok: "Registrar", aoConfirmar: (v) => agir({ tipo: "reemb.observar", id: r.id, texto: v.texto! }) });
  return (
    <>
      <Titulo sub={ger ? "A aprovação é do Coordenador e o cálculo é do RH. Você acompanha e registra observações." : "Você aprova só os reembolsos dos lotes em que é o Coordenador responsável."}>Reembolsos</Titulo>
      {semEnc.length > 0 && <NovaSolicitacao t={t} lotes={semEnc} titulo="Solicitar reembolso · lotes sem encarregado" enviar="Enviar ao RH" aviso={`Lote(s) ${semEnc.map((l) => l.id).join(", ")}. Como você também é quem aprova, a solicitação segue direto ao RH.`} />}
      <Abas atual={aba} onChange={(v) => mudar(rota, { aba: v })} itens={[{ id: "aguard", rotulo: ger ? "Com o Coordenador" : "Aguardando você" }, { id: "aprov", rotulo: "Aprovadas" }, ...(temMinhas ? [{ id: "minhas", rotulo: "Minhas solicitações" }] : []), { id: "todas", rotulo: "Todas" }]} />
      <Cartao>
        <TabelaReemb
          t={t}
          lista={lista}
          vazio="Nada nesta aba."
          botoes={(r) => (ger ? <Button size="sm" variant="secondary" onPress={() => observar(r)}>Observação</Button> : r.status === "DEVOLVIDA" && r.enc === u.mat ? <Button size="sm" onPress={() => corrigirR(r, hoje)}>Corrigir</Button> : r.status === "ENVIADA" && meu(r) && <><Button size="sm" onPress={() => aprovar(r)}>Aprovar</Button><Button size="sm" variant="danger-soft" onPress={() => devolverR(r)}>Devolver</Button></>)}
        />
      </Cartao>
    </>
  );
}

const reabrirR = (r: Reembolso) =>
  abrirJanela({ titulo: `Reabrir reembolso #${r.num}?`, corpo: <p>Volta para “Em análise pelo RH” com o valor de <b>{reais(r.valor)}</b> e o histórico mantidos. Quem solicitou é avisado.</p>, campos: [campoMotivo("Motivo da reabertura")], ok: "Reabrir", aoConfirmar: (v) => agir({ tipo: "reemb.reabrir", id: r.id, motivo: v.motivo! }) });

export function ReembolsoRH(t: Tela) {
  const { st, u, rota } = t;
  const aba = rota.p.aba || "aguard";
  const comRH = (r: Reembolso) => r.status === "AGUARDANDO_RH" || r.status === "EM_ANALISE_RH";
  const lista = st.reemb.filter((r) => (aba === "aguard" ? comRH(r) : aba === "final" ? r.status === "FINALIZADA" : true)).sort((a, b) => a.num - b.num);
  const valor = (r: Reembolso) =>
    abrirJanela({ titulo: `Valor do reembolso #${r.num}`, corpo: <p><b>Motivo:</b> {r.motivo}</p>, campos: [{ k: "valor", tipo: "texto", rotulo: "Valor calculado (R$)", dica: "125,40", inicial: r.valor?.toFixed(2).replace(".", ",") }], ok: "Registrar valor", aoConfirmar: (v) => agir({ tipo: "reemb.valor", id: r.id, valor: v.valor! }) });
  const finalizar = (r: Reembolso) =>
    abrirJanela({ titulo: `Finalizar reembolso #${r.num}?`, corpo: <p>Valor: <b>{reais(r.valor)}</b>. Depois de finalizada, só muda se o RH reabrir, com motivo.</p>, campos: [{ k: "res", tipo: "texto", rotulo: "Resultado (opcional)", dica: "Incluído na folha de dezembro" }], ok: "Finalizar", aoConfirmar: (v) => agir({ tipo: "reemb.finalizar", id: r.id, resultado: v.res }) });
  return (
    <>
      <Titulo sub="Chegam depois da aprovação do coordenador. O RH calcula, finaliza ou pede correção.">Reembolsos — etapa do RH</Titulo>
      <Abas atual={aba} onChange={(v) => mudar(rota, { aba: v })} itens={[{ id: "aguard", rotulo: "Aguardando o RH" }, { id: "final", rotulo: "Finalizadas" }, { id: "todas", rotulo: "Todas" }]} />
      <Cartao>
        <TabelaReemb
          t={t}
          lista={lista}
          vazio="Nada nesta aba."
          botoes={(r) => r.status === "FINALIZADA" ? r.enc !== u.mat && <Button size="sm" variant="secondary" onPress={() => reabrirR(r)}>Reabrir</Button> : comRH(r) && <><Button size="sm" onPress={() => valor(r)}>{r.valor ? "Alterar valor" : "Registrar valor"}</Button>{!!r.valor && <Button size="sm" variant="secondary" onPress={() => finalizar(r)}>Finalizar</Button>}<Button size="sm" variant="danger-soft" onPress={() => devolverR(r)}>Pedir correção</Button></>}
        />
      </Cartao>
    </>
  );
}
