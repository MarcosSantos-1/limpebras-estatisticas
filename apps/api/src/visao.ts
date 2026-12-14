import { type Estado, type Usuario, addDias, comPodeAcompanhar, consultaGer, ehFalta, lotesEnc, lotesFiscal } from "@limpebras/domain";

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
    .filter((c) => u.perfil === "RH" || c.rem === u.mat || c.dest.some((d) => d.mat === u.mat))
    .map((c) => (comPodeAcompanhar(u, c) ? c : { ...c, dest: c.dest.filter((d) => d.mat === u.mat) }));

  return {
    ...st,
    // Último acesso é informação só do RH.
    usuarios: u.perfil === "RH" ? st.usuarios : st.usuarios.map(({ ultimo: _, ...x }) => x),
    lotes,
    colab,
    ferias: meu(st.ferias),
    atestados: meu(st.atestados),
    afastamentos: meu(st.afastamentos),
    est,
    reemb: tudo ? st.reemb : st.reemb.filter((r) => r.enc === u.mat),
    acomp: tudo ? st.acomp : Object.fromEntries(Object.entries(st.acomp).filter(([k]) => mats.has(k.split("|")[0]!))),
    avisados: {},
    com,
    impRH: u.perfil === "RH" ? st.impRH.slice(-20) : [],
    notif: [],
    audit: [],
  };
}
