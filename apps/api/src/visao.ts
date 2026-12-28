import { type Colaborador, type Estado, type Usuario, addDias, comPodeAcompanhar, comPodeVer, compsCartao, consultaGer, efetivarLotes, ehFalta, lotesEnc, lotesFiscal, motivoFinalDe } from "@limpebras/domain";

/** Recorta o estado para o que cada perfil pode ver. É isto que vai para o aparelho. */
export function recortar(st: Estado, u: Usuario, hoje: string): Estado {
  efetivarLotes(st, hoje);
  const tudo = u.perfil === "RH" || consultaGer(u);
  const todosLotes = tudo ? st.lotes : [...new Set([...lotesFiscal(st, u, hoje), ...lotesEnc(st, u, hoje)])];
  const idsLote = new Set(todosLotes.map((l) => l.id));
  const enc = u.perfil === "ENCARREGADO";
  // Orientador não recebe o histórico de responsáveis.
  const lotes = tudo || enc ? todosLotes : todosLotes.map(({ resp: _, ...l }) => l);
  // Quem saiu do lote continua visível nos dias em que esteve nele; dados pessoais, só enquanto a saída é recente.
  const limite = addDias(hoje, -100);
  const passou = (c: Colaborador, desde: string) => c.vinc?.some((v, i) => idsLote.has(v.lote) && (c.vinc![i + 1]?.ini ?? "9") >= desde);
  const colab = tudo
    ? st.colab
    : st.colab
        .filter((c) => idsLote.has(c.lote) || passou(c, enc ? "" : limite))
        .map((c) => (c.vinc && !enc ? { ...c, vinc: c.vinc.map(({ lote, ini }) => ({ lote, ini })) } : c));
  const mats = new Set(colab.filter((c) => idsLote.has(c.lote) || passou(c, limite)).map((c) => c.mat));
  const meu = <T extends { mat: string }>(l: T[]) => (tudo ? l : l.filter((x) => mats.has(x.mat)));

  // Dias antigos vão só com as faltas, que é o que os alertas precisam.
  const recente = addDias(hoje, -100);
  const est: Estado["est"] = {};
  for (const [k, e] of Object.entries(st.est)) {
    if (!idsLote.has(e.lote)) continue;
    if (e.data >= recente) est[k] = e;
    else {
      const faltas = Object.fromEntries(Object.entries(e.itens).filter(([, i]) => ehFalta(i.c) || i.c === "FO"));
      if (Object.keys(faltas).length) est[k] = { ...e, itens: faltas, hist: [] };
    }
  }

  const com = st.com
    .filter((c) => comPodeVer(u, c))
    .map((c) => (comPodeAcompanhar(u, c) ? c : { ...c, dest: c.dest.filter((d) => d.mat === u.mat) }));

  return {
    ...st,
    // Último acesso é informação só do RH. Acessos espelho não entram: não podem ser escolhidos em lotes, comunicados etc.
    usuarios: u.perfil === "RH" ? st.usuarios.filter((x) => !x.espelho) : st.usuarios.filter((x) => !x.espelho).map(({ ultimo: _, ...x }) => x),
    lotes,
    colab,
    ferias: meu(st.ferias),
    atestados: meu(st.atestados),
    // A descrição do afastamento pode indicar condição de saúde: só o RH recebe.
    afastamentos: u.perfil === "RH" ? st.afastamentos : meu(st.afastamentos).map(({ situacao: _, ...a }) => a),
    est,
    reemb: tudo ? st.reemb : st.reemb.filter((r) => r.enc === u.mat),
    // Só o RH recebe os contatos; os outros veem a situação e o motivo da finalização.
    acomp:
      u.perfil === "RH"
        ? st.acomp
        : Object.fromEntries(
            Object.entries(st.acomp)
              .filter(([k]) => tudo || mats.has(k.split("|")[0]!))
              .map(([k, f]) => [k, { status: f.status, eventos: [], ...(f.status === "FINALIZADO" ? { motivoFinal: motivoFinalDe(f) } : {}) }]),
          ),
    avisados: {},
    // Cartões dos últimos meses; fora do RH e da consulta geral, só os dos próprios lotes e sem o histórico.
    cartoes: Object.fromEntries(
      Object.entries(st.cartoes)
        .filter(([, k]) => compsCartao(hoje).includes(k.comp) && (tudo || idsLote.has(k.lote)))
        .map(([id, k]) => [id, tudo ? k : { ...k, hist: [] }]),
    ),
    com,
    impRH: u.perfil === "RH" ? st.impRH.slice(-20) : [],
    notif: [],
    audit: [],
  };
}
