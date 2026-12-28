"use client";

import { type Anexo, type Comunicado, type Perfil, COM_HIER, COM_LIM, COM_ROT, comCod, comDest, comDestinatarios, comNaoLidos, comPodeAcompanhar, comPodeApagar, comPodeVer, comValidarEnvio, difDias, fmt, fmtEm, nomeU, normBusca } from "@limpebras/domain";
import { BellRing, Inbox, MailOpen, Paperclip, Search, SendHorizontal, TriangleAlert } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Abas, Area, Aviso, Button, Cartao, Etiqueta, Indicadores, Marca, Tabela, Texto, Titulo, abrirJanela } from "@/components/ui";
import { baixar, pdfComunicado } from "@/lib/exportar";
import { agir, avisar, pedir } from "@/lib/loja";
import { ir } from "@/lib/rota";
import { SemAcesso, type Tela, mudar } from "./comum";

const tamanho = (n: number) => (n < 1048576 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1048576).toFixed(1).replace(".", ",")} MB`);

function Cabecalho({ t }: { t: Tela }) {
  const n = comNaoLidos(t.st, t.u);
  const envia = COM_HIER[t.u.perfil].length > 0;
  return (
    <Abas
      atual={t.rota.v}
      onChange={(v) => ir(v)}
      itens={[{ id: "com", rotulo: `Recebidos${n ? ` (${n})` : ""}` }, ...(envia ? [{ id: "com-novo", rotulo: "Enviar comunicado" }] : []), ...(envia || t.u.perfil === "RH" ? [{ id: "com-env", rotulo: "Enviados e leitura" }] : [])]}
    />
  );
}

const iniciais = (nome: string) => nome.split(/\s+/).filter((p) => /^\p{L}/u.test(p)).slice(0, 2).map((p) => p[0]!.toUpperCase()).join("");
/** Hora no dia de hoje; data e hora nos outros. */
const quando = (em: string, hoje: string) => (em.slice(0, 10) === hoje ? em.slice(11) : `${fmt(em.slice(0, 10))} ${em.slice(11)}`);
const grupoDe = (em: string, hoje: string) => {
  const d = difDias(em.slice(0, 10), hoje);
  return d <= 0 ? "Hoje" : d === 1 ? "Ontem" : d < 7 ? "Esta semana" : "Anteriores";
};
const resumo = (texto: string) => texto.replace(/\s+/g, " ").trim();

const VAZIO: Record<string, [string, string]> = {
  todos: ["Nenhum comunicado por aqui", "Quando alguém enviar um comunicado para você, ele aparece nesta lista."],
  nao: ["Tudo lido", "Você não tem comunicados pendentes de leitura."],
  lidos: ["Nenhum comunicado lido ainda", "Os comunicados que você abrir ficam guardados aqui."],
};

export function Recebidos(t: Tela) {
  const { st, u, rota, hoje } = t;
  const f = rota.p.f || "todos";
  const [q, setQ] = useState("");
  const todos = useMemo(() => st.com.filter((c) => comDest(c, u.mat)).sort((a, b) => b.num - a.num), [st.com, u.mat]);
  const naoLidos = todos.filter((c) => !comDest(c, u.mat)!.lido).length;
  const lista = todos.filter((c) => (f === "todos" || (f === "nao") === !comDest(c, u.mat)!.lido) && (!q.trim() || normBusca(`${c.titulo} ${c.remNome} ${c.texto} ${comCod(c)}`).includes(normBusca(q))));
  const grupos = ["Hoje", "Ontem", "Esta semana", "Anteriores"].map((g) => [g, lista.filter((c) => grupoDe(c.em, hoje) === g)] as const).filter(([, l]) => l.length);
  const [tituloVazio, dicaVazio] = q.trim() ? ["Nada encontrado", "Tente outras palavras do título, do remetente ou do texto."] : VAZIO[f]!;
  return (
    <>
      <Titulo sub={naoLidos ? `Você tem ${naoLidos} comunicado(s) para ler. A leitura é registrada ao abrir.` : "Mais recentes primeiro. A leitura é registrada ao abrir."}>Comunicados</Titulo>
      <Cabecalho t={t} />
      <div className="com-barra">
        <div className="com-busca"><Texto rotulo="Buscar" valor={q} onChange={setQ} icone={Search} dica="Título, remetente ou texto" /></div>
        <Abas atual={f} onChange={(v) => mudar(rota, { f: v })} itens={[{ id: "todos", rotulo: `Todos (${todos.length})` }, { id: "nao", rotulo: `Não lidos${naoLidos ? ` (${naoLidos})` : ""}` }, { id: "lidos", rotulo: "Lidos" }]} />
      </div>
      {lista.length ? (
        grupos.map(([g, itens]) => (
          <section key={g} className="com-grupo" aria-label={g}>
            <h3 className="rotulo">{g}</h3>
            <ul className="flex flex-col gap-2">
              {itens.map((c) => {
                const lido = !!comDest(c, u.mat)!.lido;
                return (
                  <li key={c.id}>
                    <button onClick={() => ir("com-ver", { id: c.id })} className={`com-item ${lido ? "" : "nao-lido"} ${c.importante ? "importante" : ""}`}>
                      <span className="com-avatar" aria-hidden>{iniciais(c.remNome)}</span>
                      <span className="com-corpo">
                        <span className="com-linha1">
                          <b className="com-titulo">{c.titulo}</b>
                          <span className="com-hora">{quando(c.em, hoje)}</span>
                        </span>
                        <span className="com-previa">{resumo(c.texto) || "Comunicado somente com arquivo."}</span>
                        <span className="com-meta">
                          <span>{c.remNome} · {COM_ROT[c.remPerfil]}</span>
                          {c.anexos.length > 0 && <span className="inline-flex items-center gap-1"><Paperclip size={13} aria-hidden />{c.anexos.length}</span>}
                          {c.importante && <span className="pill alerta"><TriangleAlert size={12} aria-hidden />Importante</span>}
                          {!lido && <span className="pill turq">Novo</span>}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        ))
      ) : (
        <Cartao>
          <div className="vazio">
            <span className="ic-vazio">{f === "nao" && !q.trim() ? <MailOpen size={26} aria-hidden /> : <Inbox size={26} aria-hidden />}</span>
            <b>{tituloVazio}</b>
            <p className="pequeno">{dicaVazio}</p>
            {q.trim() && <Button size="sm" variant="secondary" semIcone onPress={() => setQ("")}>Limpar busca</Button>}
          </div>
        </Cartao>
      )}
    </>
  );
}

async function baixarAnexo(c: Comunicado, a: Anexo) {
  const r = await fetch(`/api/anexos/${c.id}/${a.id}`).catch(() => null);
  if (!r?.ok) return avisar("Não foi possível baixar o arquivo agora.", "bad");
  baixar(a.nome, await r.blob());
}

export function VerComunicado(t: Tela) {
  const { st, u, rota } = t;
  const c = st.com.find((x) => x.id === rota.p.id);
  const d = c && comDest(c, u.mat);
  useEffect(() => {
    if (c && d && !d.lido) void agir({ tipo: "comunicado.ler", id: c.id }, true);
  }, [c?.id]);
  if (!c || !comPodeVer(u, c)) return <SemAcesso />;
  return (
    <>
      <Titulo sub={d ? (d.lido ? `Lido em ${fmtEm(d.lido)}` : "Não lido") : undefined}>Comunicado</Titulo>
      <div className="flex flex-wrap gap-2">
        <Button variant="tertiary" onPress={() => history.back()}>Voltar</Button>
        <Button onPress={async () => baixar(`${comCod(c)}.pdf`, await pdfComunicado(c, u))}>Baixar em PDF</Button>
        {comPodeAcompanhar(u, c) && <Button variant="secondary" onPress={() => ir("com-acomp", { id: c.id })}>Acompanhar leitura</Button>}
      </div>
      {c.importante && <Aviso tom="alerta"><b>Comunicado importante</b></Aviso>}
      <Cartao>
        <p className="text-xs text-muted">{comCod(c)}</p>
        <h2>{c.titulo}</h2>
        <p className="pequeno muted">{c.remNome} · {COM_ROT[c.remPerfil]} · {fmtEm(c.em)}</p>
        <p className="com-texto mt-4">{c.texto || "Comunicado somente com arquivo."}</p>
        {c.anexos.length > 0 && (
          <ul className="mt-4 flex flex-col gap-2">
            {c.anexos.map((a) => (
              <li key={a.id} className="flex items-center justify-between gap-2 rounded-2xl bg-surface-secondary px-3 py-2 text-sm">
                <span>{a.nome} <span className="text-muted">{a.tipo} · {tamanho(a.tam)}</span></span>
                <Button size="sm" variant="ghost" onPress={() => baixarAnexo(c, a)}>Baixar</Button>
              </li>
            ))}
          </ul>
        )}
      </Cartao>
    </>
  );
}

const paraBase64 = (f: File) =>
  new Promise<string>((ok, falha) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result).split(",")[1] ?? "");
    r.onerror = falha;
    r.readAsDataURL(f);
  });

export function NovoComunicado(t: Tela) {
  const { st, u } = t;
  const [titulo, setTitulo] = useState("");
  const [texto, setTexto] = useState("");
  const [perfis, setPerfis] = useState<Perfil[]>([]);
  const [usuarios, setUsuarios] = useState<string[]>([]);
  const [anexos, setAnexos] = useState<Anexo[]>([]);
  const [enviando, setEnviando] = useState(false);
  const [importante, setImportante] = useState(false);
  const arquivo = useRef<HTMLInputElement>(null);
  const permitidos = COM_HIER[u.perfil];
  if (!permitidos.length) return <SemAcesso />;
  const d = comDestinatarios(st, u, perfis, usuarios);
  const n = "lista" in d ? d.lista.length : 0;

  async function anexar(lista: FileList | null) {
    setEnviando(true);
    let total = anexos.reduce((s, a) => s + a.tam, 0);
    let qtd = anexos.length;
    for (const f of Array.from(lista ?? [])) {
      if (qtd >= COM_LIM.anexos) { avisar(`Máximo de ${COM_LIM.anexos} anexos.`, "bad"); break; }
      if (f.size > COM_LIM.mbArq * 1048576 || total + f.size > COM_LIM.mbTotal * 1048576) { avisar(`“${f.name}” passa do limite de tamanho.`, "bad"); continue; }
      try {
        const r = await pedir<Anexo>("anexos", { nome: f.name, base64: await paraBase64(f) });
        if (r.status !== 200) { avisar(r.dados.erro ?? "Arquivo recusado.", "bad"); continue; }
        setAnexos((a) => [...a, r.dados]);
        total += f.size;
        qtd++;
      } catch {
        avisar("Sem conexão para enviar o arquivo.", "bad");
      }
    }
    setEnviando(false);
    if (arquivo.current) arquivo.current.value = "";
  }

  function enviar() {
    const envio = { titulo, texto, perfis, usuarios, importante };
    const v = comValidarEnvio(st, u, envio, anexos.length);
    if ("erro" in v) return avisar(v.erro, "bad");
    abrirJanela({
      titulo: "Enviar comunicado?",
      corpo: (
        <>
          <p>Enviar “<b>{v.titulo}</b>” para <b>{v.lista.length}</b> destinatário(s):</p>
          <p className="max-h-32 overflow-y-auto text-xs">{v.lista.map((x) => x.nome).join(", ")}</p>
          {importante && <p className="text-sm"><b>Marcado como importante:</b> os destinatários recebem o aviso com destaque.</p>}
          <p className="text-sm">Cada destinatário recebe uma notificação no app e, se tiver ativado, no aparelho.</p>
          <p className="text-muted">Depois de enviado, não pode ser alterado nem excluído.</p>
        </>
      ),
      ok: "Enviar",
      aoConfirmar: async () => {
        const r = await agir({ tipo: "comunicado.enviar", envio, anexos });
        if (!r.erro) ir("com-env");
        return r;
      },
    });
  }

  return (
    <>
      <Titulo sub={`Você envia para: ${permitidos.map((p) => COM_ROT[p]).join(", ")}.`}>Enviar comunicado</Titulo>
      <Cabecalho t={t} />
      <Cartao>
        <div className="flex flex-col gap-3">
          <Texto rotulo="Título" valor={titulo} onChange={setTitulo} />
          <Area rotulo="Conteúdo" valor={texto} onChange={setTexto} linhas={7} />
          <p className="pequeno muted -mt-2 text-right">{texto.length} / {COM_LIM.texto}</p>
          <Marca rotulo="Marcar como importante" marcado={importante} onChange={setImportante}>
            <span className="text-sm"><b>Marcar como importante</b> (aparece com destaque e a notificação avisa que é importante)</span>
          </Marca>
          <input ref={arquivo} type="file" multiple hidden accept=".pdf,.xls,.xlsx,.jpg,.jpeg,.png" onChange={(e) => void anexar(e.target.files)} />
          <Button variant="secondary" className="self-start" isDisabled={enviando} onPress={() => arquivo.current?.click()}>{enviando ? "Enviando arquivo…" : "Anexar arquivo"}</Button>
          <p className="text-xs text-muted">PDF, Excel ou imagem. Até {COM_LIM.anexos} arquivos, {COM_LIM.mbArq} MB cada e {COM_LIM.mbTotal} MB no total.</p>
          {anexos.map((a) => (
            <div key={a.id} className="flex items-center justify-between rounded-2xl bg-surface-secondary px-3 py-2 text-sm">
              <span>{a.nome} · {tamanho(a.tam)}</span>
              <Button size="sm" variant="ghost" onPress={() => setAnexos((l) => l.filter((x) => x.id !== a.id))}>Remover</Button>
            </div>
          ))}
        </div>
      </Cartao>
      <Cartao titulo={`Destinatários (${n})`}>
        <div className="flex flex-col gap-4">
          {permitidos.map((p) => {
            const gente = st.usuarios.filter((x) => x.ativo && x.perfil === p && x.mat !== u.mat);
            const todos = perfis.includes(p);
            return (
              <div key={p}>
                <Marca rotulo={`Todos: ${COM_ROT[p]}`} marcado={todos} onChange={(v) => { setPerfis((l) => (v ? [...l, p] : l.filter((x) => x !== p))); setUsuarios((l) => l.filter((m) => !gente.some((g) => g.mat === m))); }}>
                  <b className="text-sm">{COM_ROT[p]} — todos ({gente.length})</b>
                </Marca>
                {!todos && (
                  <details className="mt-1">
                    <summary className="cursor-pointer text-xs text-muted">Escolher pessoas</summary>
                    <div className="mt-2 grid gap-2 sm:grid-cols-2">
                      {gente.map((x) => (
                        <Marca key={x.mat} rotulo={x.nome} marcado={usuarios.includes(x.mat)} onChange={(v) => setUsuarios((l) => (v ? [...l, x.mat] : l.filter((m) => m !== x.mat)))}>
                          <span className="text-sm">{x.mat} {x.nome}</span>
                        </Marca>
                      ))}
                    </div>
                  </details>
                )}
              </div>
            );
          })}
        </div>
      </Cartao>
      <Button className="self-end" icone={SendHorizontal} isDisabled={!n || !titulo.trim() || enviando} onPress={enviar}>Revisar e enviar</Button>
    </>
  );
}

function Leram({ c }: { c: Comunicado }) {
  const lidos = c.dest.filter((d) => d.lido).length;
  const pct = c.dest.length ? Math.round((lidos / c.dest.length) * 100) : 0;
  return (
    <span className="com-leram" title={`${pct}% leram`}>
      <span className="num">{lidos} de {c.dest.length}</span>
      <span className="trilho"><span className="ench" style={{ width: `${pct}%` }} /></span>
    </span>
  );
}

const apagar = (c: Comunicado) =>
  abrirJanela({
    titulo: "Apagar comunicado?",
    corpo: <p>“{c.titulo}” some para os {c.dest.length} destinatário(s). Só é possível enquanto ninguém leu, e a exclusão fica na auditoria.</p>,
    ok: "Apagar comunicado",
    perigo: true,
    aoConfirmar: async () => {
      const r = await agir({ tipo: "comunicado.apagar", id: c.id });
      if (!r.erro) ir("com-env");
      return r;
    },
  });

export function Enviados(t: Tela) {
  const { st, u, rota } = t;
  if (!COM_HIER[u.perfil].length && u.perfil !== "RH") return <SemAcesso />;
  const todos = u.perfil === "RH" && rota.p.q === "todos";
  const lista = st.com.filter((c) => c.rem === u.mat || todos).sort((a, b) => b.num - a.num);
  return (
    <>
      <Titulo sub="Comunicados enviados e quantos já leram.">Enviados e leitura</Titulo>
      <Cabecalho t={t} />
      {u.perfil === "RH" && <Abas atual={todos ? "todos" : "meus"} onChange={(v) => mudar(rota, { q: v })} itens={[{ id: "meus", rotulo: "Enviados por mim" }, { id: "todos", rotulo: "Todos (consulta)" }]} />}
      <Cartao>
        <Tabela
          vazio="Nenhum comunicado enviado."
          cab={["Código", "Título", "Remetente", "Enviado em", "Leram", ""]}
          linhas={lista.map((c) => ({ key: c.id, cel: [comCod(c), <span key="t">{c.titulo}{c.importante && <> <span className="pill alerta">Importante</span></>}</span>, c.remNome, fmtEm(c.em), <Leram key="l" c={c} />, <div key="b" className="flex gap-1"><Button size="sm" variant="ghost" onPress={() => ir("com-ver", { id: c.id })}>Abrir</Button><Button size="sm" variant="tertiary" onPress={() => ir("com-acomp", { id: c.id })}>Leitura</Button></div>] }))}
        />
      </Cartao>
    </>
  );
}

export function Leitura(t: Tela) {
  const { st, u, rota } = t;
  const c = st.com.find((x) => x.id === rota.p.id);
  if (!c || !comPodeAcompanhar(u, c)) return <SemAcesso />;
  const f = rota.p.f || "todos";
  const lidos = c.dest.filter((d) => d.lido).length;
  return (
    <>
      <Titulo sub={`${comCod(c)} · “${c.titulo}” · enviado em ${fmtEm(c.em)} por ${c.remNome}`}>Acompanhamento de leitura</Titulo>
      <div className="flex flex-wrap gap-2">
        <Button variant="tertiary" onPress={() => ir("com-env")}>Voltar</Button>
        {lidos < c.dest.length && (
          <Button variant="secondary" icone={BellRing} onPress={() => abrirJanela({ titulo: "Lembrar quem não leu?", corpo: <p>{c.dest.length - lidos} pessoa(s) vão receber uma nova notificação com o título do comunicado.</p>, ok: "Enviar lembrete", aoConfirmar: () => agir({ tipo: "comunicado.lembrar", id: c.id }) })}>Lembrar quem não leu</Button>
        )}
        {comPodeApagar(u, c) && <Button variant="danger-soft" onPress={() => apagar(c)}>Apagar comunicado</Button>}
      </div>
      <Indicadores itens={[["Destinatários", c.dest.length], ["Leram", lidos], ["Não leram", c.dest.length - lidos, c.dest.length > lidos]]} />
      <Abas atual={f} onChange={(v) => mudar(rota, { f: v })} itens={[{ id: "todos", rotulo: "Todos" }, { id: "lidos", rotulo: "Leram" }, { id: "nao", rotulo: "Não leram" }]} />
      <Cartao>
        <Tabela
          cab={["Matrícula", "Nome", "Perfil", "Situação", "Lido em"]}
          linhas={c.dest.filter((d) => f === "todos" || (f === "lidos") === !!d.lido).map((d) => ({ key: d.mat, cel: [d.mat, nomeU(st, d.mat), COM_ROT[d.perfil], <Etiqueta key="s" tom={d.lido ? "ok" : "alerta"}>{d.lido ? "Lido" : "Não lido"}</Etiqueta>, d.lido ? fmtEm(d.lido) : "—"] }))}
        />
      </Cartao>
      {!c.dest.length && <Aviso>Sem destinatários.</Aviso>}
    </>
  );
}
