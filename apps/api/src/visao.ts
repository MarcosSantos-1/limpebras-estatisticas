import { type Estado, type Usuario, addDias, comPodeAcompanhar, comPodeVer, consultaGer, ehFalta, lotesEnc, lotesFiscal, motivoFinalDe } from "@limpebras/domain";

/** Recorta o estado para o que cada perfil pode ver. É isto que vai para o aparelho. */
export function recortar(st: Estado, u: Usuario, hoje: string): Estado {
  const tudo = u.perfil === "RH" || consultaGer(u);
  const lotes = tudo ? st.lotes : [...new Set([...lotesFiscal(st, u, hoje), ...lotesEnc(st, u, hoje)])];
  const idsLote = new Set(lotes.map((l) => l.id));
  const colab = tudo ? st.colab : st.colab.filter((c) => idsLote.has(c.lote));
  const mats = new Set(colab.map((c) => c.mat));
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
    // Último acesso é informação só do RH.
    usuarios: u.perfil === "RH" ? st.usuarios : st.usuarios.map(({ ultimo: _, ...x }) => x),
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
    com,
    impRH: u.perfil === "RH" ? st.impRH.slice(-20) : [],
    notif: [],
    audit: [],
  };
}
