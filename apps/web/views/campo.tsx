"use client";

import {
  type Itens, type Lote, TXT_FJ, lancavel, pessoasPeriodo, DSEM, DSEM_L, EDITAVEL, STATUS, afastadoDe, alertasColab, alertasDia, atestadoDe, bloqueioEnvio, codigo, codigoFixo, colabsDia, colabsLote, compDe, consultaGer, coordResp, diaSemana, diasComp, emAbandono, encarregadosDe, est, feriado, feriasDe, fmt, fmtEm, fmtL, folgaPrevista, inicioSuspensao, lote as acharLote, lotesCoordResp, lotesEnc, lotesFiscal, nomeU, podeEncDecidir, podeFiscalEditar, problemas, resumoDias, statusDia, txtFolga, vermelho,
} from "@limpebras/domain";
import { useEffect, useMemo, useRef, useState } from "react";
import { CalendarDays as IcCal, CheckCircle2, PartyPopper as IcFesta, Search, Sun } from "lucide-react";
import { Aviso, Button, Cartao, Cod, Data, Escolha, EscolhaFolha, Etiqueta, Filtros, Hora, Indicadores, Marca, Tabela, Texto, Titulo, abrirJanela, campoMotivo } from "@/components/ui";
import { agir, avisar } from "@/lib/loja";
import { ir } from "@/lib/rota";
import { CartaoExperiencia } from "./folha";
import { MarcaAlerta, CartaoAlertas, HistoricoDia, FiltroResponsaveis, SemAcesso, SemLote, SeletorLote, respondeu, Status, type Tela, TiraDias, compAtual, loteDaRota, mudar, opcoesComp, opcoesLote, opcoesUsuarios, orientadorDe, resumoAlertas } from "./comum";

const primeiro = (nome: string) => nome.split(" ")[0];
const saudacao = () => {
  const h = new Date().getHours();
  return h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite";
};

export function PainelOrientador(t: Tela) {
  const { st, u, hoje, rota } = t;
  const lotes = lotesFiscal(st, u, hoje);
  if (!lotes.length) return <SemLote />;
  const L = loteDaRota(rota, lotes)!;
  const comp = compAtual(hoje);
  const c = opcoesComp(hoje)[0]!;
  const r = resumoDias(st, L, comp, hoje);
  const dias = diasComp(comp, hoje).filter((d) => d <= hoje);
  const pend = dias.filter((d) => ["PENDENTE", "RASCUNHO", "DEVOLVIDA_FISCAL", "REABERTA"].includes(statusDia(st, L.id, d, hoje)));
  const abrir = (d: string) => ir("f-preencher", { lote: L.id, d });
  return (
    <>
      <Titulo sub={`Competência ${c.rotulo}`} acao={lotes.length > 1 ? <div className="w-60"><SeletorLote t={t} lotes={lotes} atual={L.id} /></div> : <Etiqueta tom="info">Lote {L.id} · {L.nome}</Etiqueta>}>
        {saudacao()}, {primeiro(u.nome)}
      </Titulo>
      <Indicadores itens={[["Colaboradores", colabsLote(st, L.id).length], ["Dias enviados", `${r.enviados} / ${r.total}`], ["Pendentes", r.pend + r.rasc, r.pend + r.rasc > 0], ["Devolvidas", r.dev, r.dev > 0]]} />
      <section className="card cartao-hero">
        <div className="hero-linha">
          <div>
            <p className="rotulo" style={{ color: "rgba(255,255,255,.8)" }}>Hoje · {fmtL(hoje)}</p>
            <p className="mt-1 text-lg font-bold">{statusDia(st, L.id, hoje, hoje) === "PENDENTE" ? "A estatística de hoje ainda não foi enviada" : "Situação de hoje"}</p>
          </div>
          <Status s={statusDia(st, L.id, hoje, hoje)} />
        </div>
        <div className="mt-4">
          <div className="hero-linha mb-2 pequeno">
            <span>Dias enviados na competência</span>
            <b className="num">{r.enviados} de {r.total}</b>
          </div>
          <div className="progresso" role="progressbar" aria-valuenow={r.enviados} aria-valuemax={r.total}><i style={{ width: `${r.total ? Math.round((r.enviados / r.total) * 100) : 0}%` }} /></div>
        </div>
        <Button size="lg" variant="secondary" className="mt-4 w-full sm:w-auto" icone={Sun} onPress={() => abrir(hoje)}>Preencher estatística de hoje</Button>
      </section>
      <CartaoExperiencia t={t} v="f-exper" />
      <Cartao titulo="Pendências">
        <Tabela
          vazio="Nenhuma pendência até hoje."
          cab={["Dia", "Situação", ""]}
          linhas={pend.map((d) => {
            const motivo = est(st, L.id, d)?.hist.filter((h) => h.motivo).at(-1)?.motivo;
            const s = statusDia(st, L.id, d, hoje);
            return { key: d, cel: [`${DSEM[diaSemana(d)]} ${fmt(d)}`, <div key="s"><Status s={s} />{motivo && s !== "RASCUNHO" && <p className="text-xs">Motivo: {motivo}</p>}</div>, <Button key="b" size="sm" variant="tertiary" onPress={() => abrir(d)}>Abrir</Button>] };
          })}
        />
      </Cartao>
    </>
  );
}

export function Preencher(t: Tela) {
  const { st, u, hoje, rota } = t;
  const lotes = lotesFiscal(st, u, hoje);
  if (!lotes.length) return <SemLote />;
  const L = loteDaRota(rota, lotes)!;
  const d = rota.p.d && rota.p.d <= hoje ? rota.p.d : hoje;
  return <FormDia key={`${L.id}|${d}`} {...t} L={L} d={d} lotes={lotes} />;
}

function FormDia({ st, u, hoje, rota, ordem, L, d, lotes }: Tela & { L: Lote; d: string; lotes: Lote[] }) {
  const t = { st, u, hoje, rota, ordem };
  const e = est(st, L.id, d);
  const pode = podeFiscalEditar(st, u, L, d, hoje);
  const s = statusDia(st, L.id, d, hoje);
  const fer = feriado(st, d);
  const cols = colabsDia(st, L.id, d, ordem);
  const comp = compDe(d, hoje)?.id ?? compAtual(hoje);
  const [itens, setItens] = useState<Itens>(() => structuredClone(e?.itens ?? {}));
  const [erros, setErros] = useState<Record<string, string>>({});
  const [massaCod, setMassaCod] = useState("P");
  const [q, setQ] = useState("");
  const sujo = useRef(false);
  const atual = useRef(itens);
  atual.current = itens;

  // Atualização vinda do servidor não apaga o que está sendo digitado.
  const remoto = JSON.stringify(e?.itens ?? {});
  useEffect(() => {
    if (!sujo.current) setItens(JSON.parse(remoto));
  }, [remoto]);

  async function salvar(silencioso: boolean) {
    if (!pode || !sujo.current) return;
    sujo.current = false;
    await agir({ tipo: "estatistica.salvar", lote: L.id, data: d, itens: atual.current }, silencioso);
  }
  // Salva sozinho um instante depois da última mudança, e ao sair da tela.
  useEffect(() => {
    if (!sujo.current) return;
    const id = setTimeout(() => void salvar(true), 900);
    return () => clearTimeout(id);
  }, [itens]);
  useEffect(() => () => void salvar(true), []);

  function por(mat: string, p: Partial<Itens[string]>) {
    sujo.current = true;
    setErros(({ [mat]: _, ...r }) => r);
    setItens((a) => ({ ...a, [mat]: { ...(a[mat] ?? { c: "", h: "", j: "" }), ...p } }));
  }

  async function enviar() {
    const pend = problemas(st, L, d, itens);
    setErros(pend);
    const n = Object.keys(pend).length;
    if (n) return avisar(`Faltam ${n} item(ns) antes de enviar.`, "bad");
    const aoRH = encarregadosDe(st, L, hoje).includes(u.mat);
    const bloqueio = bloqueioEnvio(st, L);
    if (bloqueio) return abrirJanela({ titulo: "Envio bloqueado", corpo: <Aviso tom="bad">{bloqueio}</Aviso> });
    abrirJanela({
      titulo: aoRH ? "Enviar ao RH?" : L.enc ? "Enviar ao encarregado?" : "Enviar ao Coordenador responsável?",
      corpo: <p>A estatística do Lote {L.id} de {fmtL(d)} ({cols.length} colaboradores) vai para {aoRH ? "o RH, porque você é o encarregado deste lote" : encarregadosDe(st, L, hoje).map((m) => nomeU(st, m)).join(" / ")}. Depois do envio ela fica bloqueada para alteração.</p>,
      ok: "Enviar",
      aoConfirmar: () => {
        sujo.current = false;
        return agir({ tipo: "estatistica.enviar", lote: L.id, data: d, itens });
      },
    });
  }

  function massa() {
    const cd = codigo(st, massaCod)!;
    const fora = cols.filter((c) => codigoFixo(st, c, d, itens[c.mat]) || atestadoDe(st, c.mat, d));
    const alvo = cols.length - fora.length;
    const comAlerta = cols.filter((c) => !fora.includes(c) && alertasColab(st, c.mat, d, massaCod).length);
    abrirJanela({
      titulo: `Aplicar “${cd.nome}” a todos?`,
      corpo: (
        <>
          <p>Será aplicada a <b>{alvo}</b> colaborador(es) em {fmtL(d)}. Lançamentos já feitos neste dia serão substituídos.</p>
          {fora.length > 0 && <Aviso>{fora.length} ignorado(s) por férias, afastamento ou atestado: {fora.map((c) => c.nome).join(", ")}</Aviso>}
          {comAlerta.length > 0 && <Aviso tom="alerta">{comAlerta.length} colaborador(es) vão gerar alerta: {comAlerta.map((c) => c.nome).join(", ")}</Aviso>}
          {(cd.motivo || cd.horario) && <Aviso tom="alerta">“{cd.nome}” exige {cd.horario ? "horário e " : ""}motivo individual: complete cada pessoa antes de enviar.{cd.cod === "FJ" && <><br /><b>{TXT_FJ}</b></>}</Aviso>}
          <p className="text-muted">Nada é enviado. Você revisa e altera quem for exceção.</p>
        </>
      ),
      ok: `Aplicar a ${alvo}`,
      aoConfirmar: async () => {
        sujo.current = false;
        const r = await agir({ tipo: "estatistica.massa", lote: L.id, data: d, cod: massaCod });
        if (!r.erro) setItens(Object.fromEntries(cols.map((c) => [c.mat, fora.includes(c) ? (atual.current[c.mat] ?? { c: "" }) : { c: massaCod }])));
        setErros({});
        return r;
      },
    });
  }

  const ultDev = e?.hist.filter((h) => h.motivo).at(-1);
  const nFolga = cols.filter((c) => folgaPrevista(c, d) && !codigoFixo(st, c, d, itens[c.mat])).length;
  const feitos = cols.filter((c) => itens[c.mat]?.c || codigoFixo(st, c, d)).length;
  const visiveis = q ? cols.filter((c) => `${c.mat} ${c.nome}`.toLowerCase().includes(q.toLowerCase())) : cols;

  return (
    <>
      <Titulo sub={`Lote ${L.id} · ${L.nome} · ${cols.length} colaboradores`}>Preencher estatística</Titulo>
      <Filtros>
        {lotes.length > 1 && <SeletorLote t={t} lotes={lotes} atual={L.id} />}
        <Data rotulo="Dia da tratativa" valor={d} max={hoje} min="2026-10-21" onChange={(v) => v <= hoje && mudar(rota, { d: v })} />
      </Filtros>
      <p className="pequeno muted">Pode escolher hoje ({fmt(hoje)}) ou dias anteriores. Dias futuros não abrem: o novo dia libera sozinho à meia-noite (horário de São Paulo).</p>
      <section className="card">
        <div className="rotulo mb-1.5">Dias da competência {comp.split("-").reverse().join("/")} · domingos e feriados em vermelho</div>
        <TiraDias st={st} L={L} comp={comp} sel={d} hoje={hoje} aoEscolher={(x) => mudar(rota, { d: x })} />
        <h2>
          {DSEM_L[diaSemana(d)]}, {fmtL(d)}
          {fer ? <span className="pill bad ml-2">Feriado: {fer.nome}</span> : diaSemana(d) === 0 && <span className="pill bad ml-2">Domingo</span>}
        </h2>
        <div className="mt-1.5"><Status s={s} /></div>
      </section>
      {(s === "DEVOLVIDA_FISCAL" || s === "REABERTA") && ultDev && (
        <Aviso tom="alerta"><b>{s === "REABERTA" ? "Reaberta" : "Devolvida"} por {nomeU(st, ultDev.por)} em {fmtEm(ultDev.em)}.</b><br />Motivo: {ultDev.motivo}<br />Corrija e envie de novo. As aprovações recomeçam.</Aviso>
      )}
      {Object.keys(erros).length > 0 && <Aviso tom="bad">Faltam {Object.keys(erros).length} item(ns) antes de enviar. Os destacados abaixo mostram o que corrigir.</Aviso>}
      {pode && nFolga > 0 && <Aviso>{nFolga} colaborador(es) com folga prevista na escala. Nada é lançado sozinho: escolha a situação de cada um (FO se folgou).</Aviso>}
      <CartaoAlertas lista={alertasDia(st, L.id, d, itens)} semContagem />

      {pode && (
        <div className="barra-massa">
          <EscolhaFolha titulo="Aplicar a todos" subtitulo="Escolha a situação para toda a equipe" rotulo="Aplicar situação para todos" valor={massaCod} onChange={setMassaCod} chip={(id) => <Cod st={st} cod={id} />} opcoes={st.codigos.filter(lancavel).map((c) => ({ id: c.cod, nome: c.nome, rotulo: `${c.cod} · ${c.nome}` }))} />
          <Button onPress={massa}>Aplicar a todos</Button>
          <p className="pequeno muted basis-full">Depois de aplicar, altere quem for exceção. Nada é enviado automaticamente.</p>
        </div>
      )}
      <section className="card">
        {cols.length > 10 && <Texto className="mb-2" dica="Filtrar por nome ou matrícula" valor={q} onChange={setQ} />}
        <div className="linhas">
          {visiveis.map((c) => {
            const it = itens[c.mat] ?? { c: "", h: "", j: "" };
            // Vem do cadastro do RH e não se altera aqui. Dia já enviado mostra o que foi lançado.
            const f = pode ? codigoFixo(st, c, d, it) : null;
            const at = f ? undefined : atestadoDe(st, c.mat, d);
            const cd = codigo(st, f ? f.cod : it.c);
            const fp = !f && folgaPrevista(c, d);
            const herd = cd?.seq ? inicioSuspensao(st, c.mat, d, itens) : null;
            return (
              <div key={c.mat} className={`linha ${erros[c.mat] ? "erro" : ""}`}>
                <div className="id flex flex-col">
                  <span className="num">{c.mat}</span>
                  <b>{c.nome}</b>
                  <span className="pequeno muted">{c.cargo}{c.escala && ` · Escala ${c.escala}`}</span>
                  {(f || at || fp || it.o === "IMPORT_RH") && (
                    <span className="tags-sit">
                      {f && <span className="tag ferias">{f.texto}</span>}
                      {at && <span className="tag ferias">Atestado {fmt(at.ini)} a {fmt(at.fim)}</span>}
                      {fp && <span className="tag folga" title={`Folga: ${txtFolga(c)}`}>Folga prevista (escala)</span>}
                      {it.o === "IMPORT_RH" && <span className="tag imp-rh">Importação manual do RH</span>}
                    </span>
                  )}
                </div>
                <div>
                  {pode && !f ? (
                    <EscolhaFolha titulo={c.nome} subtitulo={`${c.mat} · ${c.cargo}`} valor={it.c} onChange={(v) => por(c.mat, { c: v, h: "", j: "" })} chip={(id) => <Cod st={st} cod={id} />} opcoes={st.codigos.filter(lancavel).map((x) => ({ id: x.cod, nome: x.nome, rotulo: `${x.cod} · ${x.nome}` }))} />
                  ) : (
                    <p className="flex items-center gap-2"><Cod st={st} cod={f ? f.cod : it.c} /> {cd?.nome}</p>
                  )}
                </div>
                <div className="extra">
                  {pode && !f && cd && (cd.horario || (cd.motivo && !herd)) && (
                    <div className={cd.horario && cd.motivo && !herd ? "duo" : ""}>
                      {cd.horario && <Hora rotulo="Chegada" valor={it.h ?? ""} onChange={(v) => por(c.mat, { h: v })} />}
                      {cd.motivo && !herd && <Texto rotulo={it.c === "LT" ? "Justificativa do atraso" : it.c === "SU" ? "Motivo (1 vez por sequência)" : "Motivo"} valor={it.j ?? ""} onChange={(v) => por(c.mat, { j: v })} />}
                    </div>
                  )}
                  {!pode && (it.h || it.j) && <p className="pequeno">{it.h && <b>Chegada {it.h}. </b>}{it.j}</p>}
                  {herd && <p className="pequeno muted">Motivo herdado da suspensão iniciada em {fmt(herd)}.</p>}
                  {!f && it.c === "FJ" && <p className="pequeno muted">{TXT_FJ}</p>}
                  {it.c === "AT" && <p className="pequeno muted">Não informe diagnóstico nem informação médica.</p>}
                  {!f && alertasColab(st, c.mat, d, it.c).map((a) => <MarcaAlerta key={a.tipo} a={a} />)}
                  {erros[c.mat] && <p className="msg-erro">{erros[c.mat]}</p>}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {pode ? (
        <div className="rodape-fixo">
          <span className="num pequeno"><b>{feitos}</b> de {cols.length}</span>
          <div className="acoes">
            <Button variant="secondary" onPress={() => { sujo.current = true; void salvar(false); }}>Salvar</Button>
            <Button onPress={enviar}>Enviar</Button>
          </div>
        </div>
      ) : (
        <Aviso tom="neutro">
          {{ ENVIADA: "Enviada ao encarregado. Para alterar, peça a devolução.", AGUARDANDO_RH: "Aprovada e aguardando o RH. Não é possível alterar.", FINALIZADA: "Finalizada pelo RH. Alterações só com reabertura formal.", DEVOLVIDA_RH: "Devolvida pelo RH ao encarregado, que decide se devolve a você." }[s] ?? "Dia fechado para alteração."}
        </Aviso>
      )}
      <HistoricoDia st={st} e={e} />
    </>
  );
}

/** Grade do mês: a mesma para todos os perfis; muda o que o toque no dia abre. */
export function Mes(t: Tela) {
  const { st, u, hoje, rota, ordem } = t;
  const orientador = rota.v === "f-grade";
  const tudo = !orientador && (u.perfil === "RH" || consultaGer(u));
  const base = orientador ? lotesFiscal(st, u, hoje) : tudo ? st.lotes : lotesEnc(st, u, hoje);
  if (!base.length) return <SemLote />;
  const comp = rota.p.comp || compAtual(hoje);
  const dias = diasComp(comp, hoje);
  const lotes = tudo ? base.filter((l) => respondeu(l, dias, rota.p)) : base;
  const L = loteDaRota(rota, [...lotes].sort((a, b) => a.id.localeCompare(b.id))) ?? base[0]!;
  const conf = u.perfil === "RH" ? "r-conferir" : consultaGer(u) ? "s-conferir" : "e-conferir";
  const abrir = (d: string) => {
    if (d > hoje) return null;
    if (orientador) return () => ir("f-preencher", { lote: L.id, d });
    const e = est(st, L.id, d);
    return e && !EDITAVEL.includes(e.status) ? () => ir(conf, { k: `${L.id}|${d}`, volta: rota.v }) : null;
  };
  return (
    <>
      <Titulo sub={orientador ? "Toque no dia para abrir o preenchimento." : "Toque no dia para abrir a estatística enviada (consulta)."}>Estatística do mês</Titulo>
      <Filtros>
        {tudo && <FiltroResponsaveis t={t} />}
        <SeletorLote t={t} lotes={lotes} atual={L.id} />
        <Escolha rotulo="Competência" valor={comp} opcoes={opcoesComp(hoje)} onChange={(v) => mudar(rota, { comp: v })} />
      </Filtros>
      <MesCelular st={st} L={L} comp={comp} hoje={hoje} ordem={ordem} abrir={abrir} />
      <GradeMes st={st} L={L} dias={dias} hoje={hoje} ordem={ordem} abrir={abrir} />
    </>
  );
}

/** Computador: grade com busca de colaborador, totais por pessoa e o dia de hoje em destaque. */
function GradeMes({ st, L, dias, hoje, ordem, abrir }: { st: Tela["st"]; L: Lote; dias: string[]; hoje: string; ordem: Tela["ordem"]; abrir: (d: string) => (() => void) | null }) {
  const [q, setQ] = useState("");
  const todos = pessoasPeriodo(st, L.id, dias.filter((d) => d <= hoje), ordem);
  const t = q.trim().toLowerCase();
  const gente = t ? todos.filter((c) => c.nome.toLowerCase().includes(t) || c.mat.includes(t)) : todos;
  const contar = (mat: string) => {
    let p = 0, f = 0;
    for (const d of dias) {
      const cod = est(st, L.id, d)?.itens[mat]?.c;
      if (cod === "P") p++;
      else if (cod === "FI" || cod === "FJ") f++;
    }
    return { p, f };
  };
  return (
    <Cartao className="so-desktop" titulo={`Lote ${L.id} · ${todos.length} colaboradores`} icone={IcCal}>
      <div className="grade-cab">
        <div className="campo-icone">
          <Search size={17} aria-hidden />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar colaborador por nome ou matrícula…" aria-label="Buscar colaborador" />
        </div>
        <span className="pequeno muted">{gente.length === todos.length ? `${todos.length} pessoas` : `${gente.length} de ${todos.length}`} · toque no dia para abrir</span>
      </div>
      <div className="rol max-h-[65vh]">
        <table className="grade">
          <thead>
            <tr>
              <th className="nome">Colaborador</th>
              {dias.map((d) => {
                const a = abrir(d);
                const s = statusDia(st, L.id, d, hoje);
                return (
                  <th key={d} className={`${vermelho(st, d) ? "verm" : ""} ${d === hoje ? "hoje" : ""}`}>
                    <button disabled={!a} onClick={a ?? undefined} title={`${fmtL(d)} · ${STATUS[s]!.t}`}>
                      <span className="num">{d.slice(8)}</span>
                      <span className="font-normal">{DSEM[diaSemana(d)]![0]}</span>
                      <span className={`st ${{ ok: "ok", info: "info", alerta: "alerta", bad: "pend", neutro: "neutro" }[STATUS[s]!.c]}`}>●</span>
                    </button>
                  </th>
                );
              })}
              <th className="tot" title="Presenças">Pres.</th>
              <th className="tot" title="Faltas (justificadas e injustificadas)">Faltas</th>
            </tr>
          </thead>
          <tbody>
            {gente.map((c) => {
              const n = contar(c.mat);
              return (
                <tr key={c.mat}>
                  <td className="nome"><b title={c.nome}>{c.nome}</b><span className="num">mat. {c.mat}</span></td>
                  {dias.map((d) => {
                    const cod = est(st, L.id, d)?.itens[c.mat]?.c;
                    return <td key={d} className={vermelho(st, d) ? "verm" : cod ? "" : "vazio-d"}>{cod ? <Cod st={st} cod={cod} /> : d <= hoje && !vermelho(st, d) ? "·" : ""}</td>;
                  })}
                  <td className="tot">{n.p}</td>
                  <td className={`tot ${n.f ? "f" : ""}`}>{n.f}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {!gente.length && <p className="vazio">Nenhum colaborador encontrado.</p>}
      </div>
      <div className="legenda mt-4">
        {st.codigos.filter((c) => c.ativo).map((c) => <span key={c.cod}><Cod st={st} cod={c.cod} /> {c.nome}</span>)}
      </div>
      <p className="mt-3 pequeno muted">Ponto do dia (cabeçalho): vermelho pendente · cinza rascunho · azul em aprovação · amarelo devolvida · verde finalizada. “·” = ainda sem lançamento.</p>
    </Cartao>
  );
}

/** Celular: em vez da grade larga, escolhe-se o dia e vê-se a equipe daquele dia numa lista, sem rolagem lateral. */
function MesCelular({ st, L, comp, hoje, ordem, abrir }: { st: Tela["st"]; L: Lote; comp: string; hoje: string; ordem: Tela["ordem"]; abrir: (d: string) => (() => void) | null }) {
  const dias = diasComp(comp, hoje);
  const [dia, setDia] = useState(() => (dias.includes(hoje) ? hoje : dias.filter((d) => d <= hoje).at(-1) ?? dias[0]!));
  const sel = dias.includes(dia) ? dia : dias[0]!;
  const e = est(st, L.id, sel);
  const s = statusDia(st, L.id, sel, hoje);
  const ir_ = abrir(sel);
  const gente = pessoasPeriodo(st, L.id, [sel], ordem);
  return (
    <div className="so-celular pilha">
      <Cartao titulo="Escolha o dia" icone={IcCal}>
        <TiraDias st={st} L={L} comp={comp} sel={sel} hoje={hoje} aoEscolher={setDia} />
      </Cartao>
      <Cartao titulo={`${DSEM_L[diaSemana(sel)]}, ${fmtL(sel)}`} icone={vermelho(st, sel) ? IcFesta : CheckCircle2} acao={<Status s={s} />}>
        {ir_ && <Button className="mb-3 w-full" variant="secondary" onPress={ir_}>Abrir este dia</Button>}
        <div className="flex flex-col gap-2">
          {gente.map((c) => {
            const cod = e?.itens[c.mat]?.c;
            return (
              <div key={c.mat} className="pessoa-dia">
                <div className="min-w-0">
                  <b className="truncate">{c.nome}</b>
                  <span className="num pequeno muted">mat. {c.mat}</span>
                </div>
                {cod ? <Cod st={st} cod={cod} /> : <span className="pequeno muted">sem lançamento</span>}
              </div>
            );
          })}
        </div>
      </Cartao>
      <Cartao titulo="Legenda" icone={IcCal}>
        <p className="flex flex-wrap gap-x-3 gap-y-2 pequeno muted">
          {st.codigos.filter((c) => c.ativo).map((c) => <span key={c.cod} className="flex items-center gap-1"><Cod st={st} cod={c.cod} /> {c.nome}</span>)}
        </p>
      </Cartao>
    </div>
  );
}

export function Equipe(t: Tela) {
  const { st, u, hoje, rota, ordem } = t;
  const doEnc = rota.v === "e-equipe";
  const lotes = doEnc ? lotesEnc(st, u, hoje) : lotesFiscal(st, u, hoje);
  const abandono = useMemo(() => new Map(st.colab.filter((c) => lotes.some((l) => l.id === c.lote)).map((c) => [c.mat, emAbandono(st, c.mat)])), [st]);
  if (!lotes.length) return <SemLote />;
  const L = loteDaRota(rota, lotes)!;
  const e = est(st, L.id, hoje);
  return (
    <>
      <Titulo sub={`Lote ${L.id} · ${L.nome} · orientador ${nomeU(st, L.fiscal)} · ${L.enc ? `encarregado ${nomeU(st, L.enc)}` : `sem encarregado, Coordenador ${coordResp(st, L) ? nomeU(st, coordResp(st, L)) : "não definido"}`}`}>
        {doEnc ? "Equipe" : "Minha equipe"}
      </Titulo>
      {lotes.length > 1 && <Filtros><SeletorLote t={t} lotes={lotes} atual={L.id} /></Filtros>}
      <Cartao>
        <Tabela
          cab={["Matrícula", "Nome", "Cargo", "Hoje", "Férias"]}
          linhas={colabsLote(st, L.id, ordem).map((c) => {
            const f = st.ferias.filter((x) => x.ativo && x.mat === c.mat && x.fim >= hoje).sort((a, b) => a.ini.localeCompare(b.ini))[0];
            const af = afastadoDe(st, c.mat, hoje);
            const ab = abandono.get(c.mat);
            const it = e?.itens[c.mat];
            const fx = codigoFixo(st, c, hoje);
            return {
              key: c.mat,
              cel: [
                c.mat,
                <div key="n">{c.nome}<div className="flex flex-wrap gap-1">{ab && <Etiqueta tom="bad" titulo={`Faltas em ${ab.datas.map(fmt).join(", ")}`}>Em análise de abandono</Etiqueta>}{af && <Etiqueta tom="alerta" titulo={af.situacao}>Afastado desde {fmtL(af.ini)}</Etiqueta>}{c.desligado && <Etiqueta tom="alerta" titulo="Sai do lote quando todos os dias até a data forem enviados.">Desligado em {fmtL(c.desligado)}</Etiqueta>}</div></div>,
                c.cargo,
                it || fx ? <Cod key="h" st={st} cod={it?.c ?? fx!.cod} /> : <span key="h" className="text-muted">pendente</span>,
                f ? `${fmtL(f.ini)} a ${fmtL(f.fim)}` : "—",
              ],
            };
          })}
        />
        <p className="mt-2 text-xs text-muted">O cadastro é mantido pelo RH. Se algo estiver errado, avise o RH.</p>
      </Cartao>
    </>
  );
}

export function HistoricoOrientador({ st, u, hoje }: Tela) {
  const ids = new Set(lotesFiscal(st, u, hoje).map((l) => l.id));
  const ev = Object.values(st.est).filter((e) => ids.has(e.lote)).flatMap((e) => e.hist.map((h) => ({ h, e }))).sort((a, b) => b.h.em.localeCompare(a.h.em)).slice(0, 60);
  return (
    <>
      <Titulo sub="Envios, devoluções e aprovações dos seus lotes (últimos 60).">Histórico</Titulo>
      <Cartao>
        <Tabela cab={["Quando", "Lote / dia", "Ação", "Por", "Detalhe"]} linhas={ev.map((x, i) => ({ key: String(i), cel: [fmtEm(x.h.em), `${x.e.lote} · ${fmtL(x.e.data)}`, x.h.acao, nomeU(st, x.h.por), x.h.motivo || x.h.det || ""] }))} />
      </Cartao>
    </>
  );
}

/* ---------- encarregado, coordenador responsável e RH ---------- */
export function fila(t: Tela, f: { lote?: string; fiscal?: string; comp?: string }) {
  const { st, u, hoje } = t;
  const ids = new Set(lotesEnc(st, u, hoje).map((l) => l.id));
  return Object.values(st.est)
    .filter((e) => ids.has(e.lote) && ["ENVIADA", "DEVOLVIDA_RH"].includes(e.status) && (!f.lote || e.lote === f.lote) && (!f.fiscal || acharLote(st, e.lote)?.fiscal === f.fiscal) && (!f.comp || compDe(e.data, hoje)?.id === f.comp))
    .sort((a, b) => a.data.localeCompare(b.data) || a.lote.localeCompare(b.lote));
}

export function ListaDias({ t, lista, conferir, aoFinal }: { t: Tela; lista: ReturnType<typeof fila>; conferir: string; aoFinal?: "aprovar" | "finalizar" }) {
  const { st, rota } = t;
  const [sel, setSel] = useState<string[]>([]);
  const marcadas = sel.filter((k) => lista.some((e) => `${e.lote}|${e.data}` === k));
  function emLote() {
    abrirJanela({
      titulo: aoFinal === "finalizar" ? "Finalizar selecionadas?" : "Aprovar selecionadas?",
      corpo: <p>{marcadas.length} estatística(s) serão {aoFinal === "finalizar" ? "aprovadas e finalizadas" : "aprovadas e encaminhadas ao RH"}.</p>,
      campos: [{ k: "conf", tipo: "marca", rotulo: "Conferi todas as estatísticas selecionadas." }],
      ok: `Confirmar ${marcadas.length}`,
      aoConfirmar: (v) => {
        if (!v.conf) {
          avisar("Marque que você conferiu as estatísticas.", "bad");
          return false;
        }
        return agir({ tipo: aoFinal === "finalizar" ? "estatistica.finalizar" : "estatistica.aprovar", keys: marcadas });
      },
    });
  }
  return (
    <>
      {aoFinal && lista.length > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-3">
          <Marca rotulo="Selecionar todas" marcado={marcadas.length === lista.length} onChange={(v) => setSel(v ? lista.map((e) => `${e.lote}|${e.data}`) : [])}><span className="text-sm">Todas</span></Marca>
          <Button size="sm" isDisabled={!marcadas.length} onPress={emLote}>{aoFinal === "finalizar" ? "Aprovar e finalizar selecionadas" : "Aprovar selecionadas"}</Button>
        </div>
      )}
      <Tabela
        vazio="Nada aguardando no momento."
        cab={[...(aoFinal ? [""] : []), "Dia", "Lote", "Orientador", "Situação", "Resumo", ""]}
        linhas={lista.map((e) => {
          const k = `${e.lote}|${e.data}`;
          const cont: Record<string, number> = {};
          for (const i of Object.values(e.itens)) cont[i.c] = (cont[i.c] ?? 0) + 1;
          const na = alertasDia(st, e.lote, e.data, e.itens).length;
          return {
            key: k,
            cel: [
              ...(aoFinal ? [<Marca key="m" marcado={marcadas.includes(k)} onChange={(v) => setSel(v ? [...marcadas, k] : marcadas.filter((x) => x !== k))} />] : []),
              `${DSEM[diaSemana(e.data)]} ${fmt(e.data)}`,
              e.lote,
              orientadorDe(st, e),
              <Status key="s" s={e.status} />,
              <div key="r" className="flex flex-wrap gap-1">{Object.entries(cont).map(([c, n]) => <span key={c} className="flex items-center gap-1"><Cod st={st} cod={c} />{n}</span>)}{na > 0 && <Etiqueta tom="alerta">{na} alerta(s)</Etiqueta>}</div>,
              <Button key="b" size="sm" variant="tertiary" onPress={() => ir(conferir, { k, volta: rota.v })}>Conferir</Button>,
            ],
          };
        })}
      />
    </>
  );
}

export function PainelEncarregado(t: Tela) {
  const { st, u, hoje, rota } = t;
  const todos = lotesEnc(st, u, hoje);
  const f = { comp: rota.p.comp || compAtual(hoje), lote: rota.p.lote, fiscal: rota.p.fiscal };
  const lotes = todos.filter((l) => (!f.lote || l.id === f.lote) && (!f.fiscal || l.fiscal === f.fiscal));
  const itens = fila(t, f);
  const tot = lotes.map((L) => resumoDias(st, L, f.comp, hoje)).reduce((a, r) => ({ pend: a.pend + r.pend + r.rasc, dev: a.dev + r.dev, rh: a.rh + r.aguardRH }), { pend: 0, dev: 0, rh: 0 });
  const fiscais = st.usuarios.filter((x) => todos.some((l) => l.fiscal === x.mat));
  return (
    <>
      <Titulo sub={`${u.nome} · ${todos.length} lote(s) sob sua responsabilidade`}>Painel do encarregado</Titulo>
      <Filtros>
        <Escolha rotulo="Competência" valor={f.comp} opcoes={opcoesComp(hoje)} onChange={(v) => mudar(rota, { comp: v })} />
        <Escolha rotulo="Lote" vazio="Todos os lotes" valor={f.lote ?? ""} opcoes={opcoesLote(todos)} onChange={(v) => mudar(rota, { lote: v })} />
        <Escolha rotulo="Orientador" vazio="Todos os orientadores" valor={f.fiscal ?? ""} opcoes={opcoesUsuarios(fiscais)} onChange={(v) => mudar(rota, { fiscal: v })} />
      </Filtros>
      <Indicadores itens={[["Aguardando sua aprovação", itens.length, itens.length > 0], ["Dias pendentes", tot.pend], ["Devolvidas", tot.dev], ["Com o RH", tot.rh]]} />
      {u.perfil === "ENCARREGADO" && <CartaoExperiencia t={t} v={lotesFiscal(st, u, hoje).length ? "f-exper" : "e-exper"} />}
      <Cartao titulo="Aguardando sua aprovação" acao={<Button size="sm" variant="secondary" onPress={() => ir("e-aprovar")}>Abrir aprovações</Button>}>
        <ListaDias t={t} lista={itens} conferir="e-conferir" />
      </Cartao>
      <Cartao titulo="Lotes e orientadores">
        <Tabela
          cab={["Lote", "Orientador", "Colab.", "Hoje", "Enviados", "Pendentes", "Com você", "Devolvidas"]}
          linhas={lotes.map((L) => {
            const r = resumoDias(st, L, f.comp, hoje);
            return { key: L.id, cel: [`${L.id} ${L.nome}`, nomeU(st, L.fiscal), colabsLote(st, L.id).length, <Status key="s" s={statusDia(st, L.id, hoje, hoje)} />, `${r.enviados}/${r.total}`, r.pend + r.rasc, r.aguardEnc, r.dev] };
          })}
        />
      </Cartao>
    </>
  );
}

export function Aprovacoes(t: Tela) {
  const { st, u, hoje, rota } = t;
  const semEnc = rota.v === "s-aprovar";
  const lotes = semEnc ? lotesCoordResp(st, u) : lotesEnc(st, u, hoje);
  const itens = fila(t, { lote: rota.p.lote, comp: rota.p.comp });
  return (
    <>
      <Titulo sub={semEnc ? "Lotes sem encarregado em que você é o Coordenador responsável. Aprove e encaminhe ao RH ou devolva ao orientador." : "Confira cada dia antes de aprovar. Ao aprovar, segue para a conferência do RH."}>
        {semEnc ? "Lotes sem encarregado" : "Aprovações"}
      </Titulo>
      <Filtros>
        <Escolha rotulo="Competência" vazio="Todas" valor={rota.p.comp ?? ""} opcoes={opcoesComp(hoje)} onChange={(v) => mudar(rota, { comp: v })} />
        <Escolha rotulo="Lote" vazio="Todos os lotes" valor={rota.p.lote ?? ""} opcoes={opcoesLote(lotes)} onChange={(v) => mudar(rota, { lote: v })} />
      </Filtros>
      <Cartao titulo={`Aguardando sua decisão (${itens.length})`}>
        <ListaDias t={t} lista={itens} conferir={semEnc ? "s-conferir" : "e-conferir"} aoFinal="aprovar" />
      </Cartao>
    </>
  );
}

export function Conferir(t: Tela) {
  const { st, u, hoje, rota, ordem } = t;
  const k = rota.p.k ?? "";
  const e = st.est[k];
  const L = e && acharLote(st, e.lote);
  const [conferi, setConferi] = useState(false);
  if (!e || !L || !(u.perfil === "RH" || consultaGer(u) || lotesEnc(st, u, hoje).some((l) => l.id === L.id))) return <SemAcesso />;
  const volta = rota.p.volta || (u.perfil === "RH" ? "r-aprovar" : consultaGer(u) ? "s-analise" : "e-aprovar");
  const cont: Record<string, number> = {};
  for (const i of Object.values(e.itens)) cont[i.c] = (cont[i.c] ?? 0) + 1;
  const decide = podeEncDecidir(st, u, e, hoje);
  const motivos = e.hist.filter((h) => h.motivo);
  const depois = (r: { erro?: string }) => (!r.erro && ir(volta), r);

  const devolver = () =>
    abrirJanela({
      titulo: "Devolver estatística",
      campos: [
        ...(u.perfil === "RH" ? [{ k: "destino", tipo: "escolha" as const, rotulo: "Devolver para", inicial: st.config.devolucaoRH, opcoes: [{ id: "FISCAL", rotulo: `Orientador (${nomeU(st, L.fiscal)})` }, { id: "ENCARREGADO", rotulo: `Encarregado (${L.enc ? nomeU(st, L.enc) : "coordenador"})` }] }] : []),
        campoMotivo("Motivo da devolução: diga o que corrigir"),
      ],
      ok: "Devolver",
      perigo: true,
      aoConfirmar: async (v) => depois(await agir({ tipo: "estatistica.devolver", key: k, motivo: v.motivo!, destino: v.destino as "FISCAL" | undefined })),
    });

  return (
    <>
      <Titulo
        sub={`${L.nome} · ${DSEM_L[diaSemana(e.data)]}${vermelho(st, e.data) ? ` · ${feriado(st, e.data)?.nome ?? "domingo"}` : ""} · orientador ${orientadorDe(st, e)} · ${L.enc ? `encarregado ${nomeU(st, L.enc)}` : "sem encarregado"}`}
        acao={<Status s={e.status} />}
      >
        Conferência · Lote {L.id} · {fmtL(e.data)}
      </Titulo>
      <Button variant="tertiary" className="self-start" onPress={() => ir(volta)}>Voltar</Button>
      <CartaoAlertas lista={alertasDia(st, L.id, e.data, e.itens)} rh={u.perfil === "RH"} />
      <Cartao>
        <div className="mb-3 flex flex-wrap gap-2">
          {Object.entries(cont).map(([c, n]) => <Etiqueta key={c}><Cod st={st} cod={c} /> {codigo(st, c)?.nome ?? c}: {n}</Etiqueta>)}
        </div>
        <Tabela
          pagina={200}
          cab={["Matrícula", "Nome", "Cargo", "Situação", "Horário", "Justificativa / motivo"]}
          linhas={pessoasPeriodo(st, L.id, [e.data], ordem).map((c) => {
            const it = e.itens[c.mat];
            const her = inicioSuspensao(st, c.mat, e.data, e.itens);
            return { key: c.mat, cel: [c.mat, <div key="n">{c.nome}{it?.o === "IMPORT_RH" && <Etiqueta tom="alerta">Importação do RH</Etiqueta>}</div>, c.cargo, <Cod key="c" st={st} cod={it?.c} />, it?.h ?? "", it?.j || (her ? `Suspensão iniciada em ${fmt(her)}` : "")] };
          })}
        />
      </Cartao>

      {consultaGer(u) && !decide ? (
        <Aviso tom="neutro"><b>Consulta e análise.</b> A aprovação é do encarregado e a conferência final é do RH. Etapa atual: {STATUS[e.status]!.t}.</Aviso>
      ) : u.perfil !== "RH" && ["ENVIADA", "DEVOLVIDA_RH"].includes(e.status) ? (
        !decide ? (
          <Aviso tom="alerta">Você enviou esta estatística como orientador substituto. Outra pessoa precisa aprovar.</Aviso>
        ) : (
          <Cartao titulo="Sua decisão">
            {e.status === "DEVOLVIDA_RH" && <Aviso tom="alerta">O RH devolveu para você: {motivos.at(-1)?.motivo}</Aviso>}
            <div className="my-3"><Marca rotulo="Conferi os lançamentos" marcado={conferi} onChange={setConferi}><span className="text-sm">Conferi os lançamentos desta estatística.</span></Marca></div>
            <div className="flex flex-wrap gap-2">
              <Button isDisabled={!conferi} onPress={async () => depois(await agir({ tipo: "estatistica.aprovar", keys: [k] }))}>Aprovar e encaminhar ao RH</Button>
              <Button variant="danger-soft" onPress={devolver}>Devolver ao orientador</Button>
            </div>
          </Cartao>
        )
      ) : null}

      {u.perfil === "RH" &&
        (e.status === "AGUARDANDO_RH" ? (
          <Cartao titulo="Conferência final do RH">
            <div className="flex flex-wrap gap-2">
              <Button onPress={() => abrirJanela({ titulo: "Aprovar e finalizar?", corpo: <p>A estatística fica finalizada. Alterações depois só com reabertura justificada.</p>, ok: "Finalizar", aoConfirmar: async () => depois(await agir({ tipo: "estatistica.finalizar", keys: [k] })) })}>Aprovar e finalizar</Button>
              <Button variant="danger-soft" onPress={devolver}>Devolver</Button>
            </div>
          </Cartao>
        ) : e.status === "FINALIZADA" ? (
          <Cartao titulo="Estatística finalizada">
            <p className="mb-3 text-sm text-muted">Para corrigir, reabra com justificativa. O histórico é mantido.</p>
            <Button variant="danger-soft" onPress={() => abrirJanela({ titulo: "Reabrir estatística finalizada", campos: [campoMotivo("Motivo da reabertura")], ok: "Reabrir", perigo: true, aoConfirmar: (v) => agir({ tipo: "estatistica.reabrir", key: k, motivo: v.motivo! }) })}>Reabrir para ajuste</Button>
          </Cartao>
        ) : (
          <Aviso tom="neutro">Etapa atual: {STATUS[e.status]!.t}. O RH age depois da aprovação do encarregado.</Aviso>
        ))}
      <HistoricoDia st={st} e={e} />
    </>
  );
}
export { resumoAlertas };
