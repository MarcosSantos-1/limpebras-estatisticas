"use client";

import {
  type Relatorio, type TipoImport, DSEM, IMPORTADORES, ORDEM_IMPORT, analisarPlanilha, codigoFixo, codigoRel, competencias, diaSemana, diasEntre, est, fmt, fmtEm, fmtL, lerCodigoRel, lote as acharLote, nomeU, periodoRelOk, pessoasPeriodo, validarRelatorio, vermelho,
} from "@limpebras/domain";
import { useEffect, useMemo, useRef, useState } from "react";
import { Abas, Area, Aviso, Button, Cartao, Cod, Data, Escolha, Etiqueta, Marca, Tabela, Texto, Titulo, abrirJanela } from "@/components/ui";
import { baixar, gerarExcel, lerExcel, lerMarcaPdf, pdfBranco, planilhaParaTexto } from "@/lib/exportar";
import { agir, avisar } from "@/lib/loja";
import { mostrarCodigo } from "./rh";
import { type Tela, compAtual, mudar, opcoesComp, opcoesLote } from "./comum";

function Arquivo({ rotulo, aceita, onArquivo }: { rotulo: string; aceita: string; onArquivo: (f: File) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <>
      <input ref={ref} type="file" hidden accept={aceita} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) f.size > 15 * 1048576 ? avisar("Arquivo maior que 15 MB.", "bad") : onArquivo(f); }} />
      <Button variant="secondary" onPress={() => ref.current?.click()}>{rotulo}</Button>
    </>
  );
}

export function Importacao(t: Tela) {
  const aba = t.rota.p.aba || "cadastros";
  return (
    <>
      <Titulo sub="Nada é gravado antes da prévia e da sua confirmação. Qualquer erro bloqueia o arquivo inteiro.">Importação</Titulo>
      <Abas atual={aba} onChange={(v) => mudar(t.rota, { aba: v })} itens={[{ id: "cadastros", rotulo: "Cadastros por planilha" }, { id: "papel", rotulo: "Estatística em papel" }]} />
      {aba === "cadastros" ? <Cadastros {...t} /> : <EmPapel {...t} />}
    </>
  );
}

function Cadastros({ st, u, hoje, rota }: Tela) {
  const tipo = (rota.p.tipo as TipoImport) || "atestados";
  const T = IMPORTADORES[tipo] ?? IMPORTADORES.atestados;
  const [texto, setTexto] = useState("");
  const [analisado, setAnalisado] = useState<string | null>(null);
  useEffect(() => { setTexto(""); setAnalisado(null); }, [tipo]);
  const p = useMemo(() => (analisado === null ? null : analisarPlanilha(st, tipo, analisado, { u, hoje })), [analisado, tipo, st, u, hoje]);
  const erros = p?.linhas.filter((x) => x.erro).length ?? 0;
  const muda = p?.linhas.filter((x) => !/^Sem mudança|^Já está/.test(x.acao)).length ?? 0;

  function gravar() {
    abrirJanela({
      titulo: `Gravar ${T.nome.toLowerCase()}?`,
      corpo: <p>{muda} linha(s) com alteração. Tudo é gravado de uma vez e fica na auditoria.</p>,
      ok: "Gravar",
      aoConfirmar: async () => {
        const r = await agir({ tipo: "importar.planilha", planilha: tipo, texto: analisado! });
        if (!r.erro) {
          setTexto("");
          setAnalisado(null);
          if (r.codigos?.length === 1) mostrarCodigo(r.codigos[0]!.nome, r.codigos[0]!.mat, r.codigos[0]!.codigo);
          else if (r.codigos?.length) abrirJanela({ titulo: "Códigos de ativação dos novos usuários", corpo: <ul className="tabular-nums">{r.codigos.map((c) => <li key={c.mat}>{c.mat} {c.nome}: <b>{c.codigo}</b></li>)}</ul> });
          if (r.codigos?.length) return false;
        }
        return r;
      },
    });
  }

  return (
    <>
      <Abas atual={tipo} onChange={(v) => mudar(rota, { tipo: v })} itens={ORDEM_IMPORT.map((k) => ({ id: k, rotulo: IMPORTADORES[k].nome }))} />
      <Cartao titulo={`${T.nome}: planilha`}>
        <p className="mb-3 text-sm text-muted">Colunas: <b>{T.cols.join(" · ")}</b>. {T.dica}</p>
        <Area rotulo="Cole o conteúdo (colunas separadas por ; ou tabulação)" valor={texto} onChange={(v) => { setTexto(v); setAnalisado(null); }} linhas={6} />
        <div className="mt-3 flex flex-wrap gap-2">
          <Button isDisabled={!texto.trim()} onPress={() => setAnalisado(texto)}>Analisar</Button>
          <Arquivo rotulo="Abrir arquivo Excel" aceita=".xlsx,.csv" onArquivo={async (f) => {
            try {
              const c = /\.csv$/i.test(f.name) ? await f.text() : await planilhaParaTexto(await f.arrayBuffer());
              setTexto(c);
              setAnalisado(c);
            } catch {
              avisar("Não foi possível ler o arquivo. Salve como .xlsx e tente de novo.", "bad");
            }
          }} />
          <Button variant="ghost" onPress={() => navigator.clipboard.writeText(T.cols.join("\t")).then(() => avisar("Cabeçalho copiado. Cole na célula A1 do Excel."))}>Copiar cabeçalho</Button>
        </div>
      </Cartao>
      {p && (
        <Cartao titulo="Prévia" acao={<Etiqueta tom={erros ? "bad" : "ok"}>{erros ? `Bloqueada: ${erros} erro(s)` : "Pronta para gravar"}</Etiqueta>}>
          {p.cid && <Aviso tom="alerta">A coluna com informação médica foi ignorada. O sistema guarda só o período.</Aviso>}
          <Tabela
            key={analisado}
            cab={["Linha", ...(T.prev ?? T.cols), "Resultado"]}
            linhas={p.linhas.map((x) => ({ key: String(x.n), cel: [x.n, ...T.mostrar(st, x), x.erro ? <span key="r" className="text-red-700">{x.erro}</span> : <div key="r"><Etiqueta tom={/^Sem|^Já/.test(x.acao) ? "neutro" : "info"}>{x.acao}</Etiqueta>{x.aviso && <p className="text-xs text-amber-700">{x.aviso}</p>}</div>] }))}
          />
          <Button className="mt-3" isDisabled={!!erros || !muda} onPress={gravar}>Confirmar e gravar</Button>
        </Cartao>
      )}
    </>
  );
}

type Pdf = { nome: string; url: string; ini: string; fim: string; lotes: string[] };

function EmPapel(t: Tela) {
  const { st, u, hoje } = t;
  const [lote, setLote] = useState("");
  const [modo, setModo] = useState("completo");
  const [comp, setComp] = useState(compAtual(hoje));
  const [di, setDi] = useState(hoje);
  const [df, setDf] = useState(hoje);
  const [cod, setCod] = useState("");
  const [rel, setRel] = useState<Relatorio | null>(null);
  const [recusa, setRecusa] = useState("");
  const [pdf, setPdf] = useState<Pdf | null>(null);
  const [conferi, setConferi] = useState(false);
  const c = competencias(hoje).find((x) => x.id === comp)!;
  const ini = modo === "data" ? di : c.ini;
  const fim = modo === "data" ? df : c.fim;
  const L = acharLote(st, lote);
  const erroSel = !L ? "Selecione o lote." : periodoRelOk(ini, fim);
  const V = useMemo(() => (rel ? validarRelatorio(st, rel, hoje) : null), [rel, st]);
  const limpar = () => { setRel(null); setRecusa(""); setPdf(null); setConferi(false); };
  useEffect(() => () => { if (pdf) URL.revokeObjectURL(pdf.url); }, [pdf]);

  async function gerar(formato: "pdf" | "xlsx") {
    try {
      const nome = `estatistica_em_branco_lote${L!.id}_${ini}_${fim}.${formato}`;
      baixar(nome, formato === "pdf" ? await pdfBranco(st, u, ini, fim, L!) : (await gerarExcel(st, u, "branco", ini, fim, [L!])).blob);
      void agir({ tipo: "auditar", acao: `Exportou ${formato === "pdf" ? "PDF" : "Excel"} em branco`, ent: `Lote ${L!.id} · ${fmtL(ini)} a ${fmtL(fim)}`, depois: codigoRel(L!.id, ini, fim) }, true);
    } catch (e) {
      avisar(e instanceof Error ? e.message : "Não foi possível gerar.", "bad");
    }
  }
  async function abrirExcel(f: File) {
    limpar();
    try {
      const r = await lerExcel(st, await f.arrayBuffer(), f.name);
      if ("recusa" in r) setRecusa(r.recusa);
      else setRel(r);
    } catch {
      setRecusa("Não foi possível ler o arquivo.");
    }
  }
  async function abrirPdf(f: File) {
    limpar();
    const by = new Uint8Array(await f.arrayBuffer());
    if (String.fromCharCode(...by.subarray(0, 4)) !== "%PDF") return setRecusa("O arquivo não é um PDF válido.");
    let id = lerMarcaPdf(st, by);
    const digitado = cod.trim() ? lerCodigoRel(st, cod) : null;
    if (cod.trim() && !digitado) return setRecusa("O código digitado é inválido (formato ou dígito verificador). Confira o topo da folha.");
    if (id && digitado && (digitado.ini !== id.ini || digitado.fim !== id.fim || !id.lotes.includes(digitado.lotes[0]!))) return setRecusa("O código digitado não corresponde a este PDF. Nada foi gravado.");
    id ??= digitado;
    if (!id) return setRecusa("Este PDF não tem a identificação do sistema (papel digitalizado). Digite o código impresso no topo da folha e selecione o PDF de novo.");
    setPdf({ nome: f.name, url: URL.createObjectURL(new Blob([by], { type: "application/pdf" })), ...id });
  }

  return (
    <>
      <Cartao titulo="1. Gerar relatório em branco">
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
          <Escolha rotulo="Lote" valor={lote} opcoes={opcoesLote(st.lotes)} onChange={setLote} />
          <Escolha rotulo="Período" valor={modo} onChange={setModo} opcoes={[{ id: "completo", rotulo: "Competência completa" }, { id: "data", rotulo: "Datas específicas" }]} />
          {modo === "data" ? (
            <>
              <Data rotulo="Data inicial" valor={di} onChange={(v) => { setDi(v); if (df < v || di === df) setDf(v); }} />
              <Data rotulo="Data final" valor={df} min={di} onChange={setDf} />
            </>
          ) : (
            <Escolha rotulo="Competência" valor={comp} opcoes={opcoesComp(hoje)} onChange={setComp} />
          )}
        </div>
        {erroSel ? (
          <p className="mt-3 text-sm text-muted">{erroSel}</p>
        ) : (
          <div className="mt-3 flex flex-col gap-2">
            <p className="text-sm">Lote {L!.id} · {pessoasPeriodo(st, L!.id, diasEntre(ini, fim), undefined, false).length} colaboradores · código <b>{codigoRel(L!.id, ini, fim)}</b></p>
            <div className="flex flex-wrap gap-2">
              <Button onPress={() => gerar("pdf")}>PDF em branco</Button>
              <Button variant="secondary" onPress={() => gerar("xlsx")}>Excel em branco</Button>
            </div>
          </div>
        )}
      </Cartao>

      <Cartao titulo="2. Importar relatório preenchido">
        <p className="mb-3 text-sm text-muted">O lote e o período vêm do próprio arquivo. Dias completos seguem para o Encarregado e depois ao RH.</p>
        <div className="flex flex-col gap-3 md:flex-row md:items-end">
          <Arquivo rotulo="Excel preenchido" aceita=".xlsx" onArquivo={abrirExcel} />
          <Texto rotulo="Código do relatório (papel digitalizado)" valor={cod} onChange={setCod} dica="EST-101-AAAAMMDD-AAAAMMDD-00" />
          <Arquivo rotulo="PDF preenchido" aceita=".pdf" onArquivo={abrirPdf} />
        </div>
        {recusa && <div className="mt-3"><Aviso tom="bad">{recusa}</Aviso></div>}
      </Cartao>

      {pdf && !rel && <GradePdf t={t} pdf={pdf} aoGerar={setRel} aoDescartar={limpar} />}

      {rel && V && (
        <Cartao titulo="Prévia da importação">
          <p className="mb-2 text-sm">Lote {rel.lotes.join(", ")} · {fmtL(rel.ini)} a {fmtL(rel.fim)} · {rel.formato}: {rel.arquivo}</p>
          {V.erros.length ? (
            <>
              <Aviso tom="bad">Importação bloqueada: {V.erros.length} erro(s). Nada foi gravado.</Aviso>
              <Tabela cab={["Página / linha", "Matrícula", "Colaborador", "Campo", "Erro"]} linhas={V.erros.map((e, i) => ({ key: String(i), cel: [e.ref, e.mat, e.nome, e.campo, e.erro] }))} />
            </>
          ) : (
            <>
              <Aviso tom="ok">Sem erros: {V.lancs.length} lançamento(s) novo(s){V.ignorados ? `, ${V.ignorados} já lançado(s) ignorado(s)` : ""}. Nada foi gravado ainda.</Aviso>
              <Tabela cab={["Lote", "Dia", "Novos", "Depois de confirmar"]} linhas={V.dias.map((d) => ({ key: d.lote + d.data, cel: [d.lote, fmtL(d.data), d.n, d.destino] }))} />
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <Marca rotulo="Conferi os dados" marcado={conferi} onChange={setConferi}><span className="text-sm">Conferi os dados com o relatório preenchido.</span></Marca>
                <Button isDisabled={!conferi} onPress={async () => { const r = await agir({ tipo: "importar.relatorio", relatorio: rel }); if (!r.erro) limpar(); }}>Confirmar importação</Button>
              </div>
            </>
          )}
          <Button variant="tertiary" className="mt-3" onPress={limpar}>Descartar</Button>
        </Cartao>
      )}

      <Cartao titulo="Últimas importações manuais">
        <Tabela vazio="Nenhuma importação manual." cab={["Importação", "Quando", "Por", "Arquivo", "Lançamentos", "Ao encarregado", "Rascunho"]} linhas={[...st.impRH].reverse().slice(0, 8).map((m) => ({ key: m.id, cel: [m.id, fmtEm(m.em), nomeU(st, m.por), `${m.formato}: ${m.arquivo}`, m.n, m.enviados.length, m.rascunho.length] }))} />
      </Cartao>
    </>
  );
}

/** PDF ao lado de uma grade para o RH transcrever o que está no papel. */
function GradePdf({ t, pdf, aoGerar, aoDescartar }: { t: Tela; pdf: Pdf; aoGerar: (r: Relatorio) => void; aoDescartar: () => void }) {
  const { st, hoje, ordem } = t;
  const [idLote, setIdLote] = useState(pdf.lotes[0]!);
  const [cel, setCel] = useState<Record<string, string>>({});
  const [obs, setObs] = useState(() => Array.from({ length: 6 }, () => ({ mat: "", data: "", hora: "", texto: "" })));
  const L = acharLote(st, idLote)!;
  const dias = diasEntre(pdf.ini, pdf.fim);
  const cols = pessoasPeriodo(st, L.id, dias, ordem, false);
  const campo = "w-full rounded-md bg-surface-secondary px-1 py-1 text-xs outline-accent";

  const gerar = () =>
    aoGerar({
      formato: "PDF conferido pelo RH",
      arquivo: pdf.nome,
      ini: pdf.ini,
      fim: pdf.fim,
      lotes: [L.id],
      dias,
      linhas: cols.map((c, i) => ({ ref: `Linha ${i + 1}`, lote: L.id, mat: c.mat, nome: c.nome, cods: dias.map((d) => (cel[`${c.mat}|${d}`] ?? "").trim().toUpperCase()) })),
      obs: obs.map((o, i) => ({ ref: `Observações, linha ${i + 1}`, ...o })).filter((o) => o.mat || o.data || o.hora || o.texto),
    });

  return (
    <Cartao titulo={`Conferência do PDF · Lote ${L.id} · ${fmtL(pdf.ini)} a ${fmtL(pdf.fim)}`} acao={<a href={pdf.url} target="_blank" rel="noopener" className="text-sm underline">Abrir o PDF em outra aba</a>}>
      {pdf.lotes.length > 1 && <Escolha rotulo="Lote do PDF" valor={idLote} opcoes={pdf.lotes.map((x) => ({ id: x, rotulo: x }))} onChange={setIdLote} />}
      <object data={pdf.url} type="application/pdf" className="mb-3 h-96 w-full rounded-2xl bg-surface-secondary">
        <p className="p-4 text-sm">Este navegador não mostra o PDF aqui. Use o link acima.</p>
      </object>
      <div className="max-h-[60vh] overflow-auto">
        <table className="text-xs">
          <thead>
            <tr>
              <th className="sticky left-0 bg-surface text-left">Colaborador</th>
              {dias.map((d) => <th key={d} className={`px-0.5 ${vermelho(st, d) ? "text-red-600" : ""}`}>{d.slice(8)}<br /><span className="font-normal">{DSEM[diaSemana(d)]![0]}</span></th>)}
            </tr>
          </thead>
          <tbody>
            {cols.map((c) => (
              <tr key={c.mat}>
                <td className="sticky left-0 max-w-48 truncate bg-surface pr-2">{c.mat} {c.nome}</td>
                {dias.map((d) => {
                  const feito = est(st, L.id, d)?.itens[c.mat]?.c;
                  const k = `${c.mat}|${d}`;
                  return (
                    <td key={d} className="p-0.5 text-center">
                      {feito ? <Cod st={st} cod={feito} /> : d > hoje ? "·" : <input aria-label={`${c.nome} em ${fmt(d)}`} maxLength={3} className={`${campo} w-10 text-center uppercase`} placeholder={codigoFixo(st, c, d)?.cod ?? ""} value={cel[k] ?? ""} onChange={(e) => setCel((a) => ({ ...a, [k]: e.target.value }))} />}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h3 className="mt-4 mb-2 text-sm font-semibold">Observações do papel (horário e justificativa)</h3>
      <div className="flex flex-col gap-1">
        {obs.map((o, i) => (
          <div key={i} className="grid grid-cols-[6rem_5rem_5rem_1fr] gap-1">
            {(["mat", "data", "hora", "texto"] as const).map((k) => (
              <input key={k} aria-label={`Observação ${i + 1}: ${k}`} placeholder={{ mat: "Matrícula", data: "dd/mm", hora: "hh:mm", texto: "Justificativa / motivo" }[k]} className={campo} value={o[k]} onChange={(e) => setObs((l) => l.map((x, j) => (j === i ? { ...x, [k]: e.target.value } : x)))} />
            ))}
          </div>
        ))}
        <Button size="sm" variant="ghost" className="self-start" onPress={() => setObs((l) => [...l, { mat: "", data: "", hora: "", texto: "" }])}>Mais uma linha</Button>
      </div>
      <div className="mt-3 flex gap-2">
        <Button onPress={gerar}>Conferir e gerar prévia</Button>
        <Button variant="tertiary" onPress={aoDescartar}>Descartar</Button>
      </div>
    </Cartao>
  );
}
