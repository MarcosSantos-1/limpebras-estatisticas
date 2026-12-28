"use client";

import {
  type Feriado, type Perfil, type Usuario, DSEM_L, ROT_PERFIL, addDias, buscaCasa, casosConsecutivos, cmpUsuario, ehAdmin, ehIntocavel, competencias, cmpPessoa, colab, colabsLote, consultaGer, coordResp, diaSemana, fichaDe, fmtEm, fmtL, lotesEnc, lotesFiscal, noPeriodo, nomeU, presencaPorLote, resumoDias, situacaoLote, statusDia, subsVigentes,
} from "@limpebras/domain";
import { Fragment, useMemo, useState } from "react";
import { Ban, Copy, Eye, KeyRound, ListChecks as IcLista, LockOpen, RotateCcw, Search, ShieldCheck, Trash2, Unlock } from "lucide-react";
import { Abas, Aviso, BuscaPessoa, Button, Cartao, Cod, Data, Escolha, Etiqueta, Filtros, Indicadores, Marca, Tabela, Texto, Titulo, abrirJanela, campoMotivo } from "@/components/ui";
import { CartaoAvisos } from "@/components/avisos";
import { type CodigoGerado, CodigosGerados } from "@/components/codigos";
import { agir, atualizar, avisar, pedir } from "@/lib/loja";
import { ir } from "@/lib/rota";
import { ListaDias } from "./campo";
import { CartaoExperiencia } from "./folha";
import { type Tela, compAtual, mudar, opcoesComp, opcoesLote, opcoesUsuarios } from "./comum";

export function PainelRH(t: Tela) {
  const { st, u, hoje } = t;
  const comp = compAtual(hoje);
  const linhas = useMemo(() => st.lotes.map((L) => ({ L, r: resumoDias(st, L, comp, hoje), s: statusDia(st, L.id, hoje, hoje) })).sort((a, b) => a.L.id.localeCompare(b.L.id)), [st]);
  const doLote = linhas.filter((x) => !x.L.dir);
  const enviaram = doLote.filter((x) => ["ENVIADA", "AGUARDANDO_RH", "FINALIZADA"].includes(x.s)).length;
  const aguard = linhas.reduce((n, x) => n + x.r.aguardRH, 0);
  const dev = linhas.reduce((n, x) => n + x.r.dev, 0);
  const abertos = useMemo(() => casosConsecutivos(st).filter((c) => fichaDe(st, c.key).status !== "FINALIZADO").length, [st]);
  const rr = st.reemb.filter((r) => r.status === "AGUARDANDO_RH" || r.status === "EM_ANALISE_RH").length;
  const tentativas = st.audit.filter((a) => a.acao.startsWith("Tentativa de lançamento")).length;
  const semLote = st.colab.filter((c) => c.ativo && !c.lote).length;
  const pres = presencaPorLote(st, comp, hoje);
  const [cAtual, cAnt] = [competencias(hoje).at(-1)!, competencias(hoje).at(-2)];
  const mov = (k: "admissao" | "desligado") => (
    <span key={k}>{noPeriodo(st, k, cAtual.ini, cAtual.fim).length}<span className="block text-xs font-normal text-muted">anterior: {cAnt ? noPeriodo(st, k, cAnt.ini, cAnt.fim).length : "—"}</span></span>
  );
  const notifs = st.notif.filter((n) => n.para === u.mat).slice(-5).reverse();
  return (
    <>
      <Titulo sub={`Competência ${opcoesComp(hoje)[0]!.rotulo} · visão de todos os lotes`} acao={<Button onPress={() => ir("r-aprovar")}>Ir para aprovações</Button>}>Painel do RH</Titulo>
      <Indicadores itens={[["Lotes", doLote.length], ["Colaboradores ativos", st.colab.filter((c) => c.ativo).length], ["Lotes que enviaram hoje", `${enviaram} / ${doLote.length}`], ["Aguardando RH", aguard, aguard > 0], ["Devolvidas", dev], ["Tentativas em férias", tentativas, tentativas > 0], ["Acompanhamentos abertos", abertos, abertos > 0], ["Reembolsos com o RH", rr, rr > 0], ["Admitidos na competência", mov("admissao")], ["Desligados na competência", mov("desligado")]]} />
      <CartaoExperiencia t={t} v="r-exper" />
      {semLote > 0 && (
        <Aviso tom="alerta">{semLote} colaboradores ativos estão sem lote e não entram na estatística. <button className="underline" onClick={() => ir("r-colab", { lote: "sem" })}>Ver e corrigir</button> ou <button className="underline" onClick={() => ir("r-direc")}>direcionar a um Coordenador</button></Aviso>
      )}
      <Cartao titulo="Pendências por lote">
        <Tabela
          cab={["Lote", "Encarregado", "Orientador", "Pendentes", "Com encarregado", "Com o RH", "Devolvidas", "Finalizadas"]}
          linhas={linhas.map(({ L, r }) => ({ key: L.id, cel: [`${L.id} ${L.nome}`, L.enc ? nomeU(st, L.enc) : "—", nomeU(st, L.fiscal), r.pend + r.rasc, r.aguardEnc, r.aguardRH, r.dev, `${r.final}/${r.total}`] }))}
        />
      </Cartao>
      <div className="grid gap-4 lg:grid-cols-2">
        <Cartao titulo="Presença por lote na competência">
          <div className="barras max-h-80 overflow-y-auto">
            {pres.sort((a, b) => a.lote.localeCompare(b.lote)).map((p) => (
              <div key={p.lote} className="barra">
                <span>Lote {p.lote}</span>
                <div className="trilho"><div className="ench" style={{ width: `${p.pct}%` }} /></div>
                <span className="num text-right">{p.pct.toFixed(1)}%</span>
              </div>
            ))}
          </div>
          <p className="mt-2 text-xs text-muted">Presença = (P + LT) ÷ dias lançados, sem férias e folgas. Cálculo a ser validado pelo RH.</p>
        </Cartao>
        <Cartao titulo="Alertas recentes">
          {notifs.length ? <ul className="flex flex-col gap-2 text-sm">{notifs.map((n) => <li key={n.id}>{n.txt}<p className="text-xs text-muted">{fmtEm(n.em)}</p></li>)}</ul> : <p className="text-sm text-muted">Sem alertas.</p>}
        </Cartao>
      </div>
    </>
  );
}

export function AprovacoesRH(t: Tela) {
  const { st, hoje, rota } = t;
  const aba = rota.p.aba || "aguard";
  const comp = compAtual(hoje);
  const todas = Object.values(st.est);
  const lista = todas
    .filter((e) => (aba === "aguard" ? e.status === "AGUARDANDO_RH" : aba === "final" ? e.status === "FINALIZADA" && e.data >= competencias(hoje).at(-1)!.ini : ["ENVIADA", "DEVOLVIDA_FISCAL", "DEVOLVIDA_RH", "REABERTA", "RASCUNHO"].includes(e.status)))
    .sort((a, b) => a.data.localeCompare(b.data) || a.lote.localeCompare(b.lote));
  return (
    <>
      <Titulo sub="Conferência final: aprove e finalize, devolva com motivo ou reabra uma estatística finalizada.">Aprovações do RH</Titulo>
      <Abas atual={aba} onChange={(v) => mudar(rota, { aba: v })} itens={[{ id: "aguard", rotulo: `Aguardando RH (${todas.filter((e) => e.status === "AGUARDANDO_RH").length})` }, { id: "andamento", rotulo: "Em andamento" }, { id: "final", rotulo: "Finalizadas" }]} />
      <Cartao>
        <ListaDias key={`${aba}${comp}`} t={t} lista={lista} conferir="r-conferir" aoFinal={aba === "aguard" ? "finalizar" : undefined} />
      </Cartao>
    </>
  );
}

export function Colaboradores(t: Tela) {
  const { st, rota, ordem } = t;
  const [q, setQ] = useState("");
  const filtro = rota.p.lote ?? "";
  const lista = st.colab.filter((c) => (!filtro || (filtro === "sem" ? !c.lote : c.lote === filtro)) && buscaCasa(c.mat, c.nome, q)).sort(cmpPessoa(ordem));
  const editar = (mat: string) => {
    const c = colab(st, mat)!;
    abrirJanela({
      titulo: `Editar ${c.mat} · ${c.nome}`,
      campos: [
        { k: "cargo", tipo: "texto", rotulo: "Cargo (conforme folha)", inicial: c.cargo },
        { k: "lote", tipo: "escolha", rotulo: "Lote", vazio: "Sem lote", inicial: c.lote, opcoes: opcoesLote(st.lotes.filter((l) => !l.dir || l.id === c.lote)) },
        { k: "inicioLote", tipo: "data", rotulo: "Se mudar de lote: a partir de quando (aceita data futura)", inicial: t.hoje },
        { k: "admissao", tipo: "data", rotulo: "Admissão (o preenchimento começa nesta data)", inicial: c.admissao },
        { k: "sit", tipo: "escolha", rotulo: "Situação", inicial: c.desligado ? "D" : c.ativo ? "1" : "0", opcoes: [{ id: "1", rotulo: "Ativo" }, { id: "D", rotulo: "Desligado (sai do lote quando os dias forem enviados)" }, { id: "0", rotulo: "Inativo (mantém o histórico)" }] },
        { k: "desligado", tipo: "data", rotulo: "Se desligado: último dia (em branco = hoje)", inicial: c.desligado },
        campoMotivo("Motivo da alteração"),
      ],
      ok: "Salvar alteração",
      aoConfirmar: (v) => {
        // Data de desligamento nova vale mesmo se a situação ficou em "Ativo".
        const sai = v.sit === "D" || (!!v.desligado && v.desligado !== (c.desligado ?? ""));
        return agir({ tipo: "colab.editar", mat, cargo: v.cargo!.trim(), lote: v.lote!, ...(v.lote !== c.lote ? { inicioLote: v.inicioLote } : {}), admissao: v.admissao, ativo: sai ? c.ativo : v.sit === "1", desligado: sai ? v.desligado || t.hoje : "", motivo: v.motivo! });
      },
    });
  };
  return (
    <>
      <Titulo sub="Cadastro mestre. Toda alteração pede motivo e fica na auditoria." acao={<div className="flex flex-wrap gap-2"><Button variant="secondary" onPress={() => ir("r-import", { tipo: "colab" })}>Importar planilha</Button><Button variant="danger-soft" onPress={() => ir("r-excluir")}>Excluir cadastros</Button></div>}>Colaboradores</Titulo>
      <Filtros>
        <Texto rotulo="Buscar por nome ou matrícula" valor={q} onChange={setQ} icone={Search} />
        <Escolha rotulo="Lote" vazio="Todos os lotes" valor={filtro} opcoes={[{ id: "sem", rotulo: "Sem lote" }, ...opcoesLote(st.lotes)]} onChange={(v) => mudar(rota, { lote: v })} />
      </Filtros>
      <Cartao titulo={`${lista.length} colaborador(es)`}>
        <Tabela
          key={`${q}|${filtro}`}
          busca={false}
          cab={["Matrícula", "Nome", "Cargo", "Lote", "Situação", ""]}
          linhas={lista.map((c) => ({ key: c.mat, cel: [c.mat, c.nome, c.cargo, c.lote || <Etiqueta key="l" tom="alerta">sem lote</Etiqueta>, <Etiqueta key="s" tom={c.desligado ? "alerta" : c.ativo ? "ok" : "neutro"}>{c.desligado ? `Desligado em ${fmtL(c.desligado)}${c.ativo ? " · faltam dias a enviar" : ""}` : c.ativo ? "Ativo" : "Inativo"}</Etiqueta>, <Button key="b" size="sm" variant="tertiary" onPress={() => editar(c.mat)}>Editar</Button>] }))}
        />
      </Cartao>
    </>
  );
}

export function Lotes(t: Tela) {
  const { st } = t;
  const lotes = st.lotes.filter((l) => !l.dir).sort((a, b) => a.id.localeCompare(b.id));
  const semEnc = lotes.filter((l) => !l.enc);
  const sem = lotes.filter((L) => !coordResp(st, L));
  const coords = st.usuarios.filter((u) => u.perfil === "SUPERVISOR" && u.ativo);
  const coordenador = (id?: string) => {
    const L = lotes.find((x) => x.id === id);
    abrirJanela({
      titulo: L ? `Coordenador responsável do Lote ${L.id}` : "Coordenador responsável de vários lotes",
      corpo: <p className="text-muted">As pendências abertas passam ao novo responsável; aprovações concluídas não mudam.</p>,
      campos: [
        ...(L ? [] : [{ k: "ids", tipo: "lista" as const, rotulo: "Lotes", opcoes: lotes.map((x) => ({ id: x.id, rotulo: `${x.id} · ${coordResp(st, x) ? nomeU(st, x.coord) : "sem responsável"}` })) }]),
        { k: "coord", tipo: "escolha", rotulo: "Coordenador responsável", inicial: L?.coord, opcoes: opcoesUsuarios(coords) },
        campoMotivo("Justificativa"),
      ],
      ok: "Aplicar",
      aoConfirmar: (v) => agir({ tipo: "lote.coord", ids: L ? [L.id] : (v.ids ?? "").split(",").filter(Boolean), coord: v.coord!, motivo: v.motivo! }),
    });
  };
  const responsaveis = (id: string) => {
    const L = lotes.find((x) => x.id === id)!;
    abrirJanela({
      titulo: `Responsáveis do Lote ${L.id}`,
      campos: [
        { k: "fiscal", tipo: "escolha", rotulo: "Orientador", inicial: L.fiscal, opcoes: opcoesUsuarios(st.usuarios.filter((u) => u.perfil === "FISCAL" && u.ativo)) },
        { k: "enc", tipo: "escolha", rotulo: "Encarregado", inicial: L.enc, vazio: "Sem encarregado", opcoes: opcoesUsuarios(st.usuarios.filter((u) => u.perfil === "ENCARREGADO" && u.ativo)) },
        { k: "inicio", tipo: "data", rotulo: "Vale a partir de", inicial: t.hoje, max: t.hoje },
        campoMotivo(),
      ],
      ok: "Salvar",
      aoConfirmar: (v) => agir({ tipo: "lote.responsaveis", id: L.id, fiscal: v.fiscal!, enc: v.enc!, inicio: v.inicio, motivo: v.motivo! }),
    });
  };
  return (
    <>
      <Titulo sub="Estatística: orientador → encarregado → RH (sem encarregado: Coordenador responsável). Reembolso: encarregado → Coordenador → RH." acao={<Button variant="secondary" onPress={() => coordenador()}>Coordenador de vários lotes</Button>}>Lotes e equipes</Titulo>
      {sem.length > 0 && <Aviso tom="alerta">{sem.length} lote(s) sem Coordenador responsável válido ({sem.map((l) => l.id).join(", ")}). O envio fica bloqueado até o RH definir.</Aviso>}
      <Cartao titulo={`Lotes sem encarregado: Coordenador responsável (${semEnc.length})`}>
        <Tabela
          vazio="Todos os lotes têm encarregado."
          cab={["Lote", "Nome", "Orientador", "Coordenador responsável", ""]}
          linhas={semEnc.map((L) => ({ key: L.id, cel: [L.id, L.nome, nomeU(st, L.fiscal), coordResp(st, L) ? nomeU(st, L.coord) : <Etiqueta key="c" tom="bad">não definido</Etiqueta>, <Button key="b" size="sm" variant="secondary" onPress={() => coordenador(L.id)}>Escolher Coordenador</Button>] }))}
        />
      </Cartao>
      <Cartao titulo={`${lotes.length} lotes`}>
        <Tabela
          cab={["Lote", "Nome", "Orientador", "Encarregado", "Coordenador", "Colab.", "Situação", ""]}
          linhas={lotes.map((L) => {
            const [tom, rot, txt] = situacaoLote(st, L);
            return {
              key: L.id,
              cel: [L.id, L.nome, nomeU(st, L.fiscal), L.enc ? nomeU(st, L.enc) : <b key="e">sem encarregado</b>, coordResp(st, L) ? nomeU(st, L.coord) : <span key="c" className="text-red-600">não definido</span>, colabsLote(st, L.id).length, <Etiqueta key="s" tom={tom} titulo={txt}>{rot}</Etiqueta>, <div key="b" className="flex gap-1"><Button size="sm" variant="tertiary" onPress={() => responsaveis(L.id)}>Responsáveis</Button><Button size="sm" variant="ghost" onPress={() => coordenador(L.id)}>Coordenador</Button></div>],
            };
          })}
        />
      </Cartao>
      <Cartao titulo="Histórico do Coordenador responsável">
        <Tabela vazio="Nenhuma troca registrada." cab={["Quando", "Quem", "Lote", "Anterior", "Novo", "Justificativa"]} linhas={st.audit.filter((a) => a.acao === "Trocou o Coordenador responsável").reverse().map((a) => ({ key: a.id, cel: [fmtEm(a.em), nomeU(st, a.por), a.ent, a.antes, a.depois, a.just] }))} />
      </Cartao>
    </>
  );
}

export function mostrarCodigo(nome: string, mat: string, codigo: string, outro?: () => void) {
  abrirJanela({
    titulo: "Código de ativação",
    corpo: (
      <>
        <p><b>{nome}</b> (matrícula {mat})</p>
        <p className="text-2xl font-semibold tracking-widest tabular-nums">{codigo}</p>
        <div className="flex flex-wrap gap-2"><Button size="sm" variant="secondary" icone={Copy} onPress={() => void navigator.clipboard?.writeText(codigo).then(() => avisar("Código copiado.", "ok"))}>Copiar código</Button>{outro && <Button size="sm" variant="ghost" semIcone onPress={outro}>Gerar outro</Button>}{!ehIntocavel({ mat }) && <Button size="sm" variant="danger-soft" icone={Ban} onPress={() => void acaoUsuario({ op: "cancelarCodigo", mat }).then((r) => r.erro || abrirJanela(null))}>Cancelar código</Button>}</div>
        <p className="text-muted">Entregue pessoalmente. Fica disponível em “Ver código” até a pessoa criar a senha e não aparece na auditoria. Se gerou por engano, use “Cancelar código”: ele deixa de valer e a pessoa volta para “Gerar código”.</p>
      </>
    ),
  });
}

async function acaoUsuario(corpo: Record<string, string>) {
  try {
    const { status, dados } = await pedir<{ msg?: string; codigo?: string }>("usuarios", corpo);
    const erro = status === 200 ? undefined : (dados.erro ?? "Não foi possível concluir.");
    avisar(erro ?? dados.msg ?? "", erro ? "bad" : "ok");
    await atualizar();
    return { erro, codigo: dados.codigo };
  } catch {
    avisar("Sem conexão. Esta ação precisa de internet.", "bad");
    return { erro: "sem rede", codigo: undefined };
  }
}

type Acessos = Record<string, { ativado: boolean; tentativas: number; temCodigo?: boolean }>;

export function Usuarios({ st, u: eu, hoje, ordem, acessos, espelhos = [] }: Tela & { acessos?: Acessos; espelhos?: Usuario[] }) {
  const usuarios = [...st.usuarios, ...espelhos];
  const [q, setQ] = useState("");
  const [sit, setSit] = useState("todos");
  const [modo, setModo] = useState(false);
  const [sel, setSel] = useState<string[]>([]);
  const situacao = (x: Usuario) => (!x.ativo ? "bloqueado" : acessos?.[x.mat]?.ativado ? "ativo" : "aguardando");
  const contar = (s: string) => usuarios.filter((x) => s === "todos" || situacao(x) === s).length;
  const novo = () =>
    abrirJanela({
      titulo: "Novo usuário",
      corpo: <p className="text-muted">Ao criar, o sistema gera um código de ativação. A pessoa usa “Primeiro acesso” na tela de login para criar a própria senha.</p>,
      campos: [
        { k: "mat", tipo: "texto", rotulo: "Matrícula" },
        { k: "nome", tipo: "texto", rotulo: "Nome completo" },
        { k: "perfil", tipo: "escolha", rotulo: "Perfil", inicial: "FISCAL", opcoes: (Object.keys(ROT_PERFIL) as Perfil[]).map((id) => ({ id, rotulo: ROT_PERFIL[id] })) },
      ],
      ok: "Criar usuário",
      aoConfirmar: async (v) => {
        const r = await acaoUsuario({ op: "novo", mat: v.mat!.trim(), nome: v.nome!, perfil: v.perfil! });
        if (r.codigo) mostrarCodigo(v.nome!, v.mat!, r.codigo);
        return r;
      },
    });
  const comMotivo = (titulo: string, op: string, mat: string, nome: string, corpo?: string, perigo = false) =>
    abrirJanela({
      titulo,
      corpo: corpo ? <p>{corpo}</p> : undefined,
      campos: [campoMotivo()],
      perigo,
      aoConfirmar: async (v) => {
        const r = await acaoUsuario({ op, mat, motivo: v.motivo! });
        if (r.codigo) mostrarCodigo(nome, mat, r.codigo);
        return r;
      },
    });
  const criarEspelho = (x: Usuario) =>
    abrirJanela({
      titulo: `Criar acesso espelho de ${x.nome}?`,
      corpo: <p>Quem entrar com ele vê as mesmas telas e os mesmos dados reais desta pessoa, mas não consegue gravar nada. Só existe um espelho por vez: elimine-o quando o teste terminar.</p>,
      ok: "Criar espelho",
      aoConfirmar: async () => {
        const r = await acaoUsuario({ op: "espelho", mat: x.mat });
        if (r.codigo) mostrarCodigo(`Espelho de ${x.nome}`, `99${x.mat}`, r.codigo);
        return r;
      },
    });
  const eliminarEspelho = (x: Usuario) =>
    abrirJanela({
      titulo: `Eliminar ${x.nome}?`,
      corpo: <p>O acesso espelho é apagado do sistema e quem estiver usando é desconectado. A pessoa espelhada não é alterada.</p>,
      ok: "Eliminar espelho",
      perigo: true,
      aoConfirmar: () => acaoUsuario({ op: "eliminarEspelho", mat: x.mat }),
    });
  /** O que a pessoa espelhada responde hoje: lotes próprios e substituições em vigor. */
  const alcance = (d: Usuario) => {
    const lotes = consultaGer(d) ? st.lotes.filter((l) => l.coord === d.mat) : d.perfil === "FISCAL" ? lotesFiscal(st, d, hoje) : lotesEnc(st, d, hoje);
    const subs = subsVigentes(st, hoje);
    return (
      <div className="flex max-w-64 flex-col gap-0.5 text-xs">
        {consultaGer(d) && <span>Vê todos os lotes (consulta)</span>}
        <span><b>{consultaGer(d) ? "Coordenador de" : "Lotes"}:</b> {lotes.map((l) => `${l.id} ${l.nome}`).join(", ") || "nenhum"}</span>
        {subs.filter((s) => s.subst === d.mat).map((s) => <span key={s.id}><b>Substitui:</b> {nomeU(st, s.titular)} até {fmtL(s.fim)}</span>)}
        {subs.filter((s) => s.titular === d.mat).map((s) => <span key={s.id}><b>Substituído por:</b> {nomeU(st, s.subst)} até {fmtL(s.fim)}</span>)}
        {!subs.some((s) => s.subst === d.mat || s.titular === d.mat) && <span><b>Substituição:</b> nenhuma em vigor</span>}
      </div>
    );
  };
  /** Primeiro código: gera direto, sem pedir motivo. */
  const gerarCodigo = async (x: Usuario) => {
    const r = await acaoUsuario({ op: "codigo", mat: x.mat });
    if (r.codigo) mostrarCodigo(x.nome, x.mat, r.codigo, () => outroCodigo(x));
  };
  const verCodigo = async (x: Usuario) => {
    const r = await acaoUsuario({ op: "ver", mat: x.mat });
    if (r.codigo) mostrarCodigo(x.nome, x.mat, r.codigo, () => outroCodigo(x));
  };
  const outroCodigo = (x: Usuario) =>
    abrirJanela({
      titulo: `Gerar outro código para ${x.nome}?`,
      corpo: <p>O código atual deixa de valer. Use só se ele foi perdido ou exposto.</p>,
      ok: "Gerar outro código",
      aoConfirmar: async () => {
        const r = await acaoUsuario({ op: "codigo", mat: x.mat });
        if (r.codigo) mostrarCodigo(x.nome, x.mat, r.codigo, () => outroCodigo(x));
        return r;
      },
    });
  /** Quem pode entrar no lote: ainda sem senha, ativo e não administrador. */
  const elegivel = (x: Usuario) => !ehAdmin(x) && situacao(x) === "aguardando";
  const elegiveis = usuarios.filter(elegivel);
  const marcar = (mat: string, v: boolean) => setSel((l) => (v ? [...new Set([...l, mat])] : l.filter((m) => m !== mat)));
  const sair = () => (setModo(false), setSel([]));
  async function gerarLote() {
    try {
      const { status, dados } = await pedir<{ codigos?: CodigoGerado[]; ignorados?: { mat: string; motivo: string }[] }>("usuarios", { op: "lote", mats: sel });
      if (status !== 200 || !dados.codigos) return avisar(dados.erro ?? "Não foi possível gerar os códigos.", "bad");
      await atualizar();
      sair();
      const itens = dados.codigos;
      abrirJanela({ titulo: `${itens.length} código(s) de ativação`, corpo: <CodigosGerados itens={itens} /> });
      if (dados.ignorados?.length) avisar(`${dados.ignorados.length} selecionado(s) foram ignorados (administrador, bloqueado ou já com senha).`, "alerta");
    } catch {
      avisar("Sem conexão. Esta ação precisa de internet.", "bad");
    }
  }
  const lista = usuarios.filter((x) => buscaCasa(x.mat, x.nome, q) && (sit === "todos" || situacao(x) === sit)).sort((a, b) => Number(!!b.espelho) - Number(!!a.espelho) || cmpUsuario(ordem)(a, b));
  return (
    <>
      <Titulo sub="Acesso por matrícula e senha. O primeiro acesso usa um código entregue pelo RH. Administradores aparecem primeiro." acao={<div className="flex flex-wrap gap-2"><Button variant="secondary" icone={IcLista} onPress={() => (modo ? sair() : setModo(true))}>{modo ? "Cancelar seleção" : "Gerar vários códigos"}</Button><Button onPress={novo}>Novo usuário</Button></div>}>Usuários e permissões</Titulo>
      <Abas atual={sit} onChange={setSit} itens={[{ id: "todos", rotulo: `Todos (${contar("todos")})` }, { id: "aguardando", rotulo: `Aguardando 1º acesso (${contar("aguardando")})` }, { id: "ativo", rotulo: `Ativos (${contar("ativo")})` }, { id: "bloqueado", rotulo: `Bloqueados (${contar("bloqueado")})` }]} />
      {modo && (
        <div className="barra-selecao">
          <b>{sel.length} selecionado(s)</b>
          <Button size="sm" variant="secondary" semIcone onPress={() => setSel(elegiveis.map((x) => x.mat))}>Selecionar todos que aguardam ({elegiveis.length})</Button>
          <Button size="sm" variant="ghost" semIcone isDisabled={!sel.length} onPress={() => setSel([])}>Limpar</Button>
          <Button size="sm" icone={KeyRound} isDisabled={!sel.length} onPress={gerarLote}>Gerar códigos</Button>
        </div>
      )}
      <Filtros><Texto rotulo="Buscar" valor={q} onChange={setQ} /></Filtros>
      <Cartao>
        <Tabela
          key={`${q}|${sit}|${modo}`}
          busca={false}
          cab={[...(modo ? [""] : []), "Matrícula", "Nome", "Perfil", "Lotes", "Situação", "Último acesso", ""]}
          linhas={lista.map((x) => {
            const admin = ehAdmin(x);
            const dono = (x.espelho && st.usuarios.find((y) => y.mat === x.espelho)) || x;
            const fixo = ehIntocavel(x);
            const lotes = admin ? "Todos" : consultaGer(x) ? "Todos (consulta)" : (x.perfil === "FISCAL" ? lotesFiscal(st, dono, hoje) : lotesEnc(st, dono, hoje)).map((l) => l.id).join(", ") || "—";
            const a = acessos?.[x.mat];
            const s = situacao(x);
            return {
              key: x.mat,
              fixa: !!x.espelho,
              classe: x.espelho ? "linha-espelho" : undefined,
              cel: [
                ...(modo ? [elegivel(x) ? <Marca key="m" rotulo={`Selecionar ${x.nome}`} marcado={sel.includes(x.mat)} onChange={(v) => marcar(x.mat, v)} /> : <span key="m" className="pequeno muted" title={ehAdmin(x) ? "Administrador" : "Já criou a senha ou está bloqueado"}>—</span>] : []),
                x.mat,
                x.espelho ? <div key="n"><b>{x.nome}</b><small className="pequeno muted block">Vê como a matrícula {x.espelho}</small></div> : x.nome,
                admin ? <span key="p" className="inline-flex items-center gap-1.5"><ShieldCheck size={15} aria-hidden /> Administrador</span> : x.espelho ? `${ROT_PERFIL[dono.perfil]} (só consulta)` : ROT_PERFIL[x.perfil],
                x.espelho ? <Fragment key="l">{alcance(dono)}</Fragment> : <div key="l" className="max-w-48 text-xs">{lotes}</div>,
                x.espelho ? <div key="s" className="tags-sit"><span className="tag espelho">Espelho</span><Etiqueta tom={s === "ativo" ? "ok" : s === "bloqueado" ? "bad" : "alerta"}>{s === "ativo" ? "Ativo" : s === "bloqueado" ? "Bloqueado" : "Aguardando 1º acesso"}</Etiqueta></div> :
                s === "bloqueado" ? <Etiqueta key="s" tom="bad">Bloqueado</Etiqueta> : s === "ativo" ? <Etiqueta key="s" tom="ok">Ativo</Etiqueta> : <Etiqueta key="s" tom="alerta">Aguardando 1º acesso</Etiqueta>,
                x.ultimo ? fmtEm(x.ultimo) : "—",
                <div key="b" className="acoes-usuario">
                  {(a?.tentativas ?? 0) >= st.config.tentativas1 && <Button size="sm" icone={Unlock} onPress={() => comMotivo(`Liberar tentativas de ${x.nome}`, "liberar", x.mat, x.nome)}>Liberar tentativas</Button>}
                  {s === "aguardando" && (a?.temCodigo ? <Button size="sm" variant="secondary" icone={Eye} onPress={() => verCodigo(x)}>Ver código</Button> : <Button size="sm" icone={KeyRound} onPress={() => gerarCodigo(x)}>Gerar código</Button>)}
                  {!admin && x.ativo && !espelhos.length && <Button size="sm" variant="secondary" icone={Eye} onPress={() => criarEspelho(x)}>Criar espelho</Button>}
                  {fixo ? (
                    s !== "aguardando" && <span className="pequeno muted" title="Os administradores dev e implantação não são bloqueados nem têm a senha resetada pela tela.">Protegido</span>
                  ) : (
                    <>
                      {s === "ativo" && <Button size="sm" variant="secondary" icone={RotateCcw} onPress={() => comMotivo(`Resetar a senha de ${x.nome}`, "resetar", x.mat, x.nome, "A senha atual deixa de valer e a pessoa volta para “Aguardando 1º acesso”. Ela recebe um novo código para criar outra senha.")}>Resetar senha</Button>}
                      {x.espelho && <Button size="sm" variant="danger-soft" icone={Trash2} onPress={() => eliminarEspelho(x)}>Eliminar espelho</Button>}
                      {x.mat !== eu.mat && (!x.espelho || !x.ativo) && (x.ativo
                        ? <Button size="sm" variant="danger-soft" icone={Ban} onPress={() => comMotivo(`Bloquear ${x.nome}`, "bloquear", x.mat, x.nome, "A pessoa perde o acesso na hora e é desconectada.", true)}>Bloquear</Button>
                        : <Button size="sm" variant="secondary" icone={LockOpen} onPress={() => comMotivo(`Desbloquear ${x.nome}`, "bloquear", x.mat, x.nome)}>Desbloquear</Button>)}
                    </>
                  )}
                </div>,
              ],
            };
          })}
        />
      </Cartao>
    </>
  );
}

export function Ferias({ st, hoje, ordem }: Tela) {
  const [mat, setMat] = useState("");
  const [ini, setIni] = useState("");
  const [fim, setFim] = useState("");
  const [q, setQ] = useState("");
  const nomes = useMemo(() => new Map(st.colab.map((c) => [c.mat, c])), [st]);
  const lista = st.ferias
    .map((f) => ({ f, c: nomes.get(f.mat) }))
    .filter((x) => buscaCasa(x.f.mat, x.c?.nome ?? "", q))
    .sort((a, b) => cmpPessoa(ordem)({ mat: a.f.mat, nome: a.c?.nome ?? "" }, { mat: b.f.mat, nome: b.c?.nome ?? "" }) || a.f.ini.localeCompare(b.f.ini));
  return (
    <>
      <Titulo sub="Durante as férias o colaborador fica bloqueado na estatística (FE automática).">Férias</Titulo>
      <Cartao titulo="Cadastrar férias">
        <div className="grid gap-3 md:grid-cols-3">
          <BuscaPessoa rotulo="Colaborador" pessoas={st.colab.filter((c) => c.ativo)} valor={mat} onChange={setMat} />
          <Data rotulo="Início" valor={ini} onChange={setIni} />
          <Data rotulo="Término (último dia)" valor={fim} onChange={setFim} />
        </div>
        <Button className="mt-3" isDisabled={!mat || !ini || !fim} onPress={async () => { const r = await agir({ tipo: "ferias.criar", mat, ini, fim }); if (!r.erro) { setMat(""); setIni(""); setFim(""); } }}>Cadastrar férias</Button>
      </Cartao>
      <Cartao titulo={`Férias cadastradas (${lista.length})`}>
        <Filtros><Texto dica="Matrícula ou nome" valor={q} onChange={setQ} /></Filtros>
        <Tabela
          key={q}
          cab={["Colaborador", "Lote", "Início", "Término", "Situação", "Cadastrado por", ""]}
          linhas={lista.map(({ f, c }) => ({
            key: f.id,
            cel: [
              `${f.mat} ${c?.nome ?? ""}`,
              c?.lote ?? "",
              fmtL(f.ini),
              fmtL(f.fim),
              <Etiqueta key="s" tom={!f.ativo ? "neutro" : hoje < f.ini ? "info" : hoje > f.fim ? "neutro" : "ok"}>{!f.ativo ? "Cancelada" : hoje < f.ini ? "Agendada" : hoje > f.fim ? "Concluída" : "Em férias"}</Etiqueta>,
              f.por ? nomeU(st, f.por) : "",
              f.ativo ? <Button key="b" size="sm" variant="danger-soft" onPress={() => abrirJanela({ titulo: `Cancelar férias de ${c?.nome}`, campos: [campoMotivo()], ok: "Cancelar férias", perigo: true, aoConfirmar: (v) => agir({ tipo: "ferias.cancelar", id: f.id, motivo: v.motivo! }) })}>Cancelar</Button> : "",
            ],
          }))}
        />
      </Cartao>
    </>
  );
}

type Sugestao = { ano: number; origem: string; itens: (Feriado & { existe: boolean })[] };

export function Feriados({ st, hoje }: Tela) {
  const [buscando, setBuscando] = useState(false);
  const anoAtual = Number(hoje.slice(0, 4));
  const [ano, setAno] = useState(String(anoAtual));
  async function buscar() {
    setBuscando(true);
    try {
      const { status, dados } = await pedir<Sugestao>(`feriados/sugestao?ano=${ano}`);
      if (status !== 200) return avisar(dados.erro ?? "Não foi possível consultar os feriados agora.", "bad");
      const novos = dados.itens.filter((f) => !f.existe);
      if (!novos.length) return avisar(`Os ${dados.itens.length} feriados de ${ano} já estão cadastrados.`, "ok");
      abrirJanela({
        titulo: `Feriados de ${ano} em São Paulo`,
        corpo: <p className="text-muted">Fonte: {dados.origem}. {dados.itens.length - novos.length} já cadastrado(s). Desmarque o que não vale para a operação.</p>,
        campos: [{ k: "sel", tipo: "lista", rotulo: `Novos (${novos.length})`, opcoes: novos.map((f) => ({ id: f.data, rotulo: `${fmtL(f.data)} · ${DSEM_L[diaSemana(f.data)]!.slice(0, 3)} · ${f.nome} (${f.abr})` })), inicial: novos.map((f) => f.data).join(",") }],
        ok: "Cadastrar selecionados",
        aoConfirmar: (v) => {
          const marcados = new Set((v.sel ?? "").split(",").filter(Boolean));
          const itens = novos.filter((f) => marcados.has(f.data)).map(({ existe: _, ...f }) => f);
          if (!itens.length) return { erro: "Marque ao menos um feriado." };
          return agir({ tipo: "feriado.importar", itens, origem: dados.origem });
        },
      });
    } catch {
      avisar("Sem conexão. Esta consulta precisa de internet.", "bad");
    } finally {
      setBuscando(false);
    }
  }
  const [data, setData] = useState("");
  const [nome, setNome] = useState("");
  const [abr, setAbr] = useState("Nacional");
  return (
    <>
      <Titulo sub="Aparecem em vermelho na estatística, junto com os domingos.">Feriados e dias especiais</Titulo>
      <Cartao titulo="Feriados de São Paulo (automático)">
        <p className="text-sm text-muted">O sistema cadastra sozinho os feriados nacionais, estaduais e municipais da cidade de São Paulo do ano atual e do próximo (fonte: BrasilAPI e regras da cidade). Anos já sincronizados: <b>{(st.config.feriadosAuto ?? []).join(", ") || "nenhum ainda"}</b>. Você pode remover ou incluir dias à mão; o que for removido não volta sozinho.</p>
        <div className="mt-3 grid items-end gap-3 sm:grid-cols-[200px_auto]">
          <Escolha rotulo="Ano" valor={ano} onChange={setAno} opcoes={[anoAtual - 1, anoAtual, anoAtual + 1, anoAtual + 2].filter((a) => a >= 2026).map((a) => ({ id: String(a), rotulo: String(a) }))} />
          <div><Button variant="secondary" isDisabled={buscando} onPress={() => void buscar()}>{buscando ? "Consultando…" : "Conferir feriados do ano"}</Button></div>
        </div>
      </Cartao>
      <Cartao titulo="Cadastrar feriado">
        <div className="grid gap-3 md:grid-cols-3">
          <Data rotulo="Data" valor={data} onChange={setData} />
          <Texto rotulo="Nome" valor={nome} onChange={setNome} dica="Aniversário da cidade" />
          <Escolha rotulo="Abrangência" valor={abr} onChange={setAbr} opcoes={["Nacional", "Estadual", "Municipal", "Operação"].map((x) => ({ id: x, rotulo: x }))} />
        </div>
        <Button className="mt-3" isDisabled={!data || !nome.trim()} onPress={async () => { const r = await agir({ tipo: "feriado.criar", data, nome, abr }); if (!r.erro) { setData(""); setNome(""); } }}>Cadastrar</Button>
      </Cartao>
      <Cartao>
        <Tabela
          cab={["Data", "Dia", "Nome", "Abrangência", ""]}
          linhas={[...st.feriados].sort((a, b) => a.data.localeCompare(b.data)).map((f) => ({ key: f.data, cel: [fmtL(f.data), DSEM_L[diaSemana(f.data)], f.nome, f.abr, <Button key="b" size="sm" variant="danger-soft" onPress={() => abrirJanela({ titulo: `Remover feriado ${fmtL(f.data)}?`, campos: [campoMotivo()], ok: "Remover", perigo: true, aoConfirmar: (v) => agir({ tipo: "feriado.remover", data: f.data, motivo: v.motivo! }) })}>Remover</Button>] }))}
        />
      </Cartao>
    </>
  );
}

export function Substitutos({ st, hoje }: Tela) {
  const [f, setF] = useState({ titular: "", subst: "", ini: hoje, fim: addDias(hoje, 7), motivo: "" });
  const por = (k: keyof typeof f) => (v: string) => setF((a) => ({ ...a, [k]: v }));
  const gente = st.usuarios.filter((u) => u.perfil !== "RH").sort(cmpPessoa("nome"));
  return (
    <>
      <Titulo sub="O substituto recebe somente os lotes do titular, e só durante o período.">Substitutos</Titulo>
      <Cartao titulo="Nova substituição">
        <div className="grid gap-3 md:grid-cols-2">
          <Escolha rotulo="Titular" valor={f.titular} onChange={por("titular")} opcoes={opcoesUsuarios(gente.filter((u) => u.ativo))} />
          <Escolha rotulo="Substituto" valor={f.subst} onChange={por("subst")} opcoes={opcoesUsuarios(gente)} />
          <Data rotulo="Início" valor={f.ini} onChange={por("ini")} />
          <Data rotulo="Fim" valor={f.fim} onChange={por("fim")} />
          <div className="md:col-span-2"><Texto rotulo="Motivo" valor={f.motivo} onChange={por("motivo")} dica="Férias do titular" /></div>
        </div>
        <Button className="mt-3" isDisabled={!f.titular || !f.subst} onPress={async () => { const r = await agir({ tipo: "sub.criar", ...f }); if (!r.erro) setF((a) => ({ ...a, titular: "", subst: "", motivo: "" })); }}>Cadastrar</Button>
      </Cartao>
      <Cartao>
        <Tabela
          vazio="Nenhuma substituição cadastrada."
          cab={["Titular", "Substituto", "Período", "Situação", "Motivo", ""]}
          linhas={st.subs.map((s) => ({
            key: s.id,
            cel: [
              nomeU(st, s.titular),
              nomeU(st, s.subst),
              `${fmtL(s.ini)} a ${fmtL(s.fim)}`,
              <Etiqueta key="s" tom={!s.ativo ? "neutro" : hoje < s.ini ? "info" : hoje > s.fim ? "neutro" : "ok"}>{!s.ativo ? "Encerrada" : hoje < s.ini ? "Agendada" : hoje > s.fim ? "Expirada" : "Vigente"}</Etiqueta>,
              s.motivo,
              s.ativo ? <Button key="b" size="sm" variant="danger-soft" onPress={() => abrirJanela({ titulo: "Encerrar substituição?", campos: [campoMotivo()], ok: "Encerrar", perigo: true, aoConfirmar: (v) => agir({ tipo: "sub.encerrar", id: s.id, motivo: v.motivo! }) })}>Encerrar</Button> : "",
            ],
          }))}
        />
      </Cartao>
    </>
  );
}

export function Ocorrencias({ st }: Tela) {
  const obs: Record<string, string> = { SU: "Motivo uma vez por sequência de dias", FE: "Automático pelo cadastro de férias", AT: "Sem nenhuma informação médica", OU: "Uso acompanhado pelo RH", LT: "Horário e justificativa obrigatórios", FJ: "Motivo obrigatório" };
  return (
    <>
      <Titulo sub="As exigências valem na hora para o preenchimento, inclusive no lançamento em massa.">Tipos de situação e ocorrência</Titulo>
      <Cartao>
        <Tabela
          cab={["Código", "Nome", "Exige motivo", "Exige horário", "Ativo", "Observação"]}
          linhas={st.codigos.map((c) => {
            const flag = (campo: "motivo" | "horario" | "ativo", travado: boolean) => <Marca key={campo} rotulo={`${c.nome}: ${campo}`} marcado={!!c[campo]} desativado={travado} onChange={(valor) => void agir({ tipo: "codigo.flag", cod: c.cod, campo, valor })} />;
            return { key: c.cod, cel: [<Cod key="c" st={st} cod={c.cod} />, c.nome, flag("motivo", ["FJ", "LT", "SU", "OU"].includes(c.cod)), flag("horario", c.cod === "LT"), flag("ativo", !!c.automatico || c.cod === "P"), <span key="o" className="text-xs text-muted">{obs[c.cod] ?? ""}</span>] };
          })}
        />
      </Cartao>
    </>
  );
}

export function Auditoria({ st }: Tela) {
  const [q, setQ] = useState("");
  const alvo = q.toLowerCase();
  const lista = [...st.audit].reverse().filter((a) => !q || `${a.acao} ${a.ent} ${nomeU(st, a.por)} ${a.just} ${a.antes} ${a.depois}`.toLowerCase().includes(alvo));
  return (
    <>
      <Titulo sub="Acessos, lançamentos, aprovações, cadastros e exportações (500 registros mais recentes). Senhas nunca aparecem.">Auditoria</Titulo>
      <Filtros><Texto rotulo="Filtrar" valor={q} onChange={setQ} dica="férias, devolveu, 80104" /></Filtros>
      <Cartao>
        <Tabela key={q} cab={["Quando", "Usuário", "Ação", "Registro", "Antes", "Depois", "Justificativa"]} linhas={lista.map((a) => ({ key: a.id, cel: [fmtEm(a.em), nomeU(st, a.por), a.acao, a.ent, a.antes, a.depois, a.just] }))} />
      </Cartao>
    </>
  );
}

export function Configuracao({ st }: Tela) {
  const c = st.config;
  return (
    <>
      <Titulo sub="Regras do fluxo. Alterações ficam na auditoria.">Configuração</Titulo>
      <Cartao>
        <Escolha rotulo="Quando o RH devolve, a estatística vai por padrão para" valor={c.devolucaoRH} onChange={(v) => void agir({ tipo: "config.alterar", devolucaoRH: v as "FISCAL" })} opcoes={[{ id: "FISCAL", rotulo: "O orientador (corrige e reenvia)" }, { id: "ENCARREGADO", rotulo: "O encarregado (decide se devolve ao orientador)" }]} />
        <div className="mt-4">
          <Marca rotulo="Etapa especial de aprovação" marcado={c.etapaEspecial} onChange={(v) => void agir({ tipo: "config.alterar", etapaEspecial: v })}>
            <span className="text-sm">Etapa especial de aprovação (reservada para decisão futura; não altera o fluxo)</span>
          </Marca>
        </div>
      </Cartao>
      <Aviso>Bloqueio temporário após {c.tentativas1} e {c.tentativas2} tentativas de senha. Senhas guardadas com hash e permissões conferidas no servidor.</Aviso>
    </>
  );
}

export function Notificacoes(t: Tela) {
  const { st, u } = t;
  const l = st.notif.filter((n) => n.para === u.mat).reverse();
  const abrir = (id: string, key: string) => {
    void agir({ tipo: "notif.ler", id }, true);
    if (key.startsWith("com:")) return ir("com-ver", { id: key.slice(4) });
    if (key.startsWith("EXP|")) return ir("r-exper");
    const e = st.est[key];
    if (!e) return;
    if (u.perfil === "RH") return ir("r-conferir", { k: key });
    if (consultaGer(u)) return ir("s-conferir", { k: key });
    const fiscal = lotesFiscal(st, u, t.hoje).some((x) => x.id === e.lote);
    const enc = lotesEnc(st, u, t.hoje).some((x) => x.id === e.lote);
    if (fiscal && (["RASCUNHO", "DEVOLVIDA_FISCAL", "REABERTA"].includes(e.status) || !enc)) return ir("f-preencher", { lote: e.lote, d: e.data });
    if (enc) return ir("e-conferir", { k: key });
    avisar("Você não tem mais acesso a este lote.", "bad");
  };
  return (
    <>
      <Titulo acao={l.some((n) => !n.lida) && <Button variant="secondary" onPress={() => void agir({ tipo: "notif.ler" }, true)}>Marcar todas como lidas</Button>}>Notificações</Titulo>
      <CartaoAvisos />
      <Cartao>
        {l.length ? (
          <ul className="flex flex-col gap-1">
            {l.map((n) => (
              <li key={n.id} className={`flex items-center justify-between gap-3 rounded-2xl p-3 text-sm ${n.lida ? "" : "bg-[var(--info-bg)]"}`}>
                <div><p className={n.lida ? "" : "font-medium"}>{n.txt}</p><p className="text-xs text-muted">{fmtEm(n.em)}</p></div>
                {n.key && <Button size="sm" variant="tertiary" className="shrink-0" onPress={() => abrir(n.id, n.key!)}>Abrir</Button>}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted">Sem notificações.</p>
        )}
      </Cartao>
    </>
  );
}
