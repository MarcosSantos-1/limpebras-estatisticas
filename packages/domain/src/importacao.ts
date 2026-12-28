import type { Contexto } from "./acoes.ts";
import { addDias, difDias, diasEntre, fmt, fmtL, hojeSP } from "./datas.ts";
import { criarAfastamento, desligar, registrarRetorno } from "./efeitos.ts";
import { EDITAVEL, ROT_PERFIL, STATUS, TXT_FJ, aplicarAusenciasCadastradas, codigo, codigoFixo, colab, est, feriasDe, impedimentoPerfil, lancavel, lote, loteEm, noQuadro, nomeU, problemas, usuario, validarAfastamento } from "./regras.ts";
import { dataMudanca, impedimentoLote, mudarLote, trocarResponsaveis } from "./vinculos.ts";
import type { Estado, Itens, Perfil, Usuario } from "./tipos.ts";

/* ---------- planilhas de cadastro (bloqueio total) ---------- */
export type TipoImport = "usuarios" | "lotes" | "colab" | "vinculos" | "ferias" | "afastamentos" | "atestados";
export type Linha = { n: number; erro: string | null; acao: string; aviso?: string; [k: string]: unknown };

export function pdata(v?: string) {
  const t = String(v ?? "").trim();
  const m = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/);
  if (m) return `${m[3]!.length === 2 ? `20${m[3]}` : m[3]}-${m[2]!.padStart(2, "0")}-${m[1]!.padStart(2, "0")}`;
  return /^\d{4}-\d{2}-\d{2}$/.test(t) ? t : null;
}
const sn = (v?: string) => {
  const t = String(v ?? "").trim().toUpperCase();
  if (!t) return null;
  if (/^(S|SIM|X|1)$/.test(t)) return true;
  if (/^(N|NAO|NÃO|0)$/.test(t)) return false;
  return "erro" as const;
};
const PERFIS: Record<string, Perfil> = { ORIENTADOR: "FISCAL", ENCARREGADO: "ENCARREGADO", COORDENADOR: "SUPERVISOR", GERENCIA: "GERENCIA", GERENTE: "GERENCIA", RH: "RH" };
const s = (v: unknown) => String(v ?? "");

type Importador = {
  nome: string;
  cols: string[];
  prev?: string[];
  dica: string;
  validar: (st: Estado, p: string[], x: Linha, quem: Quem) => string | void;
  mostrar: (st: Estado, x: Linha) => string[];
  aplicar: (c: Contexto, x: Linha, novosUsuarios: string[]) => void;
};

/** Quem está importando: há travas que dependem disso (não mudar o próprio perfil, por exemplo). */
export type Quem = { u: Usuario; hoje: string };

export const IMPORTADORES: Record<TipoImport, Importador> = {
  usuarios: {
    nome: "Usuários",
    cols: ["Matrícula", "Nome", "Perfil", "Ativo"],
    dica: "Perfil: Orientador, Encarregado, Coordenador, Gerência ou RH. Ativo: S ou N (vazio mantém). Usuário novo recebe um código de ativação, mostrado uma única vez. Não troca o perfil de quem responde por lote ou está em substituição.",
    validar(st, p, x, quem) {
      x.mat = p[0];
      x.nome = p[1];
      x.perfil = PERFIS[s(p[2]).trim().toUpperCase().replace("Ó", "O").replace("Ê", "E")];
      x.ativo = sn(p[3]);
      if (!/^\d{1,10}$/.test(s(x.mat))) return "Matrícula inválida.";
      if (s(x.nome).length < 3) return "Nome em branco.";
      if (!x.perfil) return `Perfil “${p[2] ?? ""}” inválido: use Orientador, Encarregado, Coordenador, Gerência ou RH.`;
      if (x.ativo === "erro") return "Ativo: use S ou N.";
      const u = usuario(st, s(x.mat));
      if (!u) {
        x.acao = "Incluir (gera código de ativação)";
        return;
      }
      const trava = u.perfil !== x.perfil ? impedimentoPerfil(st, quem.u, u, quem.hoje) : "";
      if (trava) return `Perfil não pode mudar de ${ROT_PERFIL[u.perfil]} para ${ROT_PERFIL[x.perfil as Perfil]}: ${trava}`;
      if (x.ativo === false && u.mat === quem.u.mat) return "Você não pode bloquear o próprio acesso.";
      const m: string[] = [];
      if (u.nome !== x.nome) m.push("nome");
      if (u.perfil !== x.perfil) m.push("perfil");
      if (x.ativo !== null && u.ativo !== x.ativo) m.push(x.ativo ? "reativar" : "desativar");
      x.acao = m.length ? `Atualizar: ${m.join(", ")}` : "Sem mudança";
    },
    mostrar: (_st, x) => [s(x.mat), s(x.nome), ROT_PERFIL[x.perfil as Perfil] ?? "", x.ativo === true ? "S" : x.ativo === false ? "N" : ""],
    aplicar(c, x, novos) {
      const u = usuario(c.st, s(x.mat));
      if (u) {
        const a = `${u.nome} / ${u.perfil} / ${u.ativo ? "ativo" : "inativo"}`;
        u.nome = s(x.nome);
        u.perfil = x.perfil as Perfil;
        if (x.ativo !== null) u.ativo = x.ativo as boolean;
        c.aud("Importação: atualizou usuário", `Usuário ${x.mat}`, a, `${x.nome} / ${x.perfil}`, "Importação de planilha");
      } else {
        c.st.usuarios.push({ mat: s(x.mat), nome: s(x.nome), perfil: x.perfil as Perfil, ativo: x.ativo !== false });
        novos.push(s(x.mat));
        c.aud("Importação: incluiu usuário", `Usuário ${x.mat}`, "", `${x.nome} / ${x.perfil}`, "Importação de planilha");
      }
    },
  },
  lotes: {
    nome: "Lotes e equipes",
    cols: ["Lote", "Nome do lote", "Orientador", "Encarregado"],
    dica: "Lote novo é criado; lote existente é atualizado. Orientador e encarregado são matrículas de usuários ativos. Célula vazia mantém o valor atual.",
    validar(st, p, x) {
      x.id = s(p[0]).trim().toUpperCase();
      x.mat = x.id;
      x.nome = s(p[1]).trim();
      x.fis = s(p[2]).trim();
      x.enc = s(p[3]).trim();
      if (!/^[A-Z0-9-]{1,10}$/.test(s(x.id))) return "Lote inválido.";
      const L = lote(st, s(x.id));
      if (L?.dir || s(x.id).startsWith("DIR-")) return "Grupo direcionado ao Coordenador: use a tela “Direcionar ao Coordenador”.";
      if (!L && !x.nome) return "Lote novo precisa de nome.";
      if (x.fis) {
        const f = usuario(st, s(x.fis));
        if (!f?.ativo) return `Orientador ${x.fis} não é usuário ativo.`;
        if (f.perfil !== "FISCAL") return `Usuário ${x.fis} não tem perfil de orientador.`;
      }
      if (x.enc) {
        const e = usuario(st, s(x.enc));
        if (!e?.ativo) return `Encarregado ${x.enc} não é usuário ativo.`;
        if (e.perfil !== "ENCARREGADO") return `Usuário ${x.enc} não tem perfil de encarregado.`;
      }
      if (!L) {
        if (!x.fis || !x.enc) return "Lote novo precisa de orientador e encarregado.";
        x.acao = "Criar lote";
        return;
      }
      const m: string[] = [];
      if (x.nome && x.nome !== L.nome) m.push("nome");
      if (x.fis && x.fis !== L.fiscal) m.push("orientador");
      if (x.enc && x.enc !== L.enc) m.push("encarregado");
      x.acao = m.length ? `Atualizar: ${m.join(", ")}` : "Sem mudança";
    },
    mostrar(st, x) {
      const L = lote(st, s(x.id));
      return [s(x.id), s(x.nome) || (L ? `${L.nome} (mantém)` : ""), x.fis ? `${x.fis} ${nomeU(st, s(x.fis))}` : L ? `${nomeU(st, L.fiscal)} (mantém)` : "", x.enc ? `${x.enc} ${nomeU(st, s(x.enc))}` : L?.enc ? `${nomeU(st, L.enc)} (mantém)` : ""];
    },
    aplicar(c, x) {
      const L = lote(c.st, s(x.id));
      if (!L) {
        c.st.lotes.push({ id: s(x.id), nome: s(x.nome), fiscal: s(x.fis), enc: s(x.enc), coord: "" });
        c.aud("Importação: criou lote", `Lote ${x.id}`, "", s(x.nome), "Importação de planilha");
        return;
      }
      const a = `${L.nome} · ${nomeU(c.st, L.fiscal)}`;
      if (x.nome) L.nome = s(x.nome);
      const novo = { fiscal: s(x.fis) || L.fiscal, enc: s(x.enc) || L.enc };
      if (novo.fiscal !== L.fiscal || novo.enc !== L.enc) trocarResponsaveis(c, L, novo, "Importação de planilha");
      c.aud("Importação: atualizou lote", `Lote ${x.id}`, a, `${L.nome} · ${nomeU(c.st, L.fiscal)}`, "Importação de planilha");
    },
  },
  colab: {
    nome: "Colaboradores",
    cols: ["Matrícula", "Nome", "Cargo", "Lote", "Admissão", "Desligamento"],
    dica: "Matrícula já cadastrada é atualizada; matrícula nova é incluída. Admissão e desligamento (último dia) são opcionais: célula vazia mantém o que está no cadastro.",
    validar(st, p, x, quem) {
      x.mat = p[0];
      x.nome = p[1];
      x.cargo = s(p[2]);
      x.lote = s(p[3]).toUpperCase();
      if (!/^\d{1,10}$/.test(s(x.mat))) return "Matrícula inválida: use só números.";
      if (s(x.nome).length < 3) return "Nome em branco.";
      if (!lote(st, s(x.lote))) return `Lote ${x.lote} não cadastrado. Importe antes em “Lotes e equipes”.`;
      x.adm = pdata(p[4]);
      x.desl = pdata(p[5]);
      if ((s(p[4]).trim() && !x.adm) || (s(p[5]).trim() && !x.desl)) return "Data inválida (use dd/mm/aaaa).";
      const c = colab(st, s(x.mat));
      const adm = s(x.adm) || c?.admissao;
      if (x.desl && adm && s(x.desl) < adm) return "O desligamento não pode ser antes da admissão.";
      if (!c) {
        x.acao = "Incluir";
        return;
      }
      const m: string[] = [];
      if (c.nome !== x.nome) m.push("nome");
      if (c.cargo !== x.cargo) m.push("cargo");
      if (c.lote !== x.lote) {
        if (lote(st, s(x.lote))?.dir) return "Grupo direcionado ao Coordenador: use a tela “Direcionar ao Coordenador”.";
        x.data = dataMudanca(st, c, s(x.lote), quem.hoje);
        const e = impedimentoLote(st, c, s(x.lote), s(x.data), quem.hoje);
        if (e) return e;
        m.push(`lote a partir de ${fmtL(s(x.data))}`);
      }
      if (x.adm && c.admissao !== x.adm) m.push("admissão");
      if (x.desl && c.desligado !== x.desl) m.push("desligamento");
      x.acao = m.length ? `Atualizar: ${m.join(", ")}` : "Sem mudança";
    },
    mostrar: (_st, x) => [s(x.mat), s(x.nome), s(x.cargo), s(x.lote), x.adm ? fmtL(s(x.adm)) : "", x.desl ? fmtL(s(x.desl)) : ""],
    aplicar(c, x) {
      let col = colab(c.st, s(x.mat));
      if (col) {
        const a = `${col.nome} / ${col.cargo} / lote ${col.lote}`;
        col.nome = s(x.nome);
        col.cargo = s(x.cargo);
        if (x.data) mudarLote(c, col, s(x.lote), s(x.data), "Importação de planilha");
        c.aud("Importação: atualizou colaborador", `Colaborador ${x.mat}`, a, `${x.nome} / ${x.cargo} / lote ${x.lote}`, "Importação de planilha");
      } else {
        col = { mat: s(x.mat), nome: s(x.nome), cargo: s(x.cargo), lote: s(x.lote), ativo: true, folga: [] };
        c.st.colab.push(col);
        c.aud("Importação: incluiu colaborador", `Colaborador ${x.mat}`, "", `${x.nome} · lote ${x.lote}`, "Importação de planilha");
      }
      if (x.adm && col.admissao !== x.adm) {
        c.aud("Importação: admissão", `Colaborador ${x.mat}`, col.admissao ? fmtL(col.admissao) : "", fmtL(s(x.adm)), "Importação de planilha");
        col.admissao = s(x.adm);
        // Readmissão: a data de desligamento antiga deixa de valer.
        if (col.desligado && col.desligado < col.admissao && !x.desl) {
          c.aud("Importação: readmissão", `Colaborador ${x.mat}`, `desligado em ${fmtL(col.desligado)}`, "ativo", "Importação de planilha");
          delete col.desligado;
          col.ativo = true;
        }
      }
      if (x.desl && col.desligado !== x.desl) {
        c.aud("Importação: desligamento", `Colaborador ${x.mat}`, col.desligado ? fmtL(col.desligado) : "", fmtL(s(x.desl)), "Importação de planilha");
        desligar(c, col, s(x.desl));
      }
    },
  },
  vinculos: {
    nome: "Colaboradores por lote",
    cols: ["Matrícula", "Lote", "Data efetiva", "Motivo"],
    prev: ["Matrícula", "Nome", "Lote", "Data efetiva", "Motivo"],
    dica: "Data efetiva e motivo são opcionais. Sem data, vale a partir de hoje (ou de amanhã, se a estatística de hoje já foi enviada). Os dias anteriores continuam no lote antigo.",
    validar(st, p, x, quem) {
      x.mat = p[0];
      x.lote = s(p[1]).trim().toUpperCase();
      const c = colab(st, s(x.mat));
      if (!c) return "Matrícula não cadastrada.";
      x.nome = c.nome;
      if (!lote(st, s(x.lote))) return `Lote ${x.lote} não cadastrado.`;
      if (lote(st, s(x.lote))?.dir) return "Grupo direcionado ao Coordenador: use a tela “Direcionar ao Coordenador”.";
      x.data = pdata(p[2]);
      x.motivo = s(p[3]).trim() || "Importação de planilha";
      if (s(p[2]).trim() && !x.data) return "Data inválida (use dd/mm/aaaa).";
      if (c.lote === x.lote && !x.data) {
        x.acao = "Já está no lote";
        return;
      }
      x.data ??= dataMudanca(st, c, s(x.lote), quem.hoje);
      if (loteEm(c, s(x.data)) === x.lote) {
        x.acao = "Já está no lote";
        return;
      }
      x.acao = `Transferir do lote ${loteEm(c, s(x.data)) || "(sem lote)"}`;
      return impedimentoLote(st, c, s(x.lote), s(x.data), quem.hoje) || undefined;
    },
    mostrar: (_st, x) => [s(x.mat), s(x.nome), s(x.lote), x.data ? fmtL(s(x.data)) : "", s(x.motivo)],
    aplicar(c, x) {
      const col = colab(c.st, s(x.mat))!;
      const e = mudarLote(c, col, s(x.lote), s(x.data), s(x.motivo));
      if (e) throw new Error(e);
    },
  },
  ferias: {
    nome: "Férias",
    cols: ["Matrícula", "Início", "Fim"],
    prev: ["Matrícula", "Nome", "Início", "Fim"],
    dica: "Fim = último dia de férias. Período sobreposto a um já cadastrado o substitui.",
    validar(st, p, x) {
      x.mat = p[0];
      x.ini = pdata(p[1]);
      x.fim = pdata(p[2]);
      const c = colab(st, s(x.mat));
      if (!c) return "Matrícula não cadastrada.";
      x.nome = c.nome;
      if (!x.ini || !x.fim) return "Data inválida (use dd/mm/aaaa).";
      if (s(x.fim) < s(x.ini)) return "Fim antes do início.";
      if (difDias(s(x.ini), s(x.fim)) > 45) return "Mais de 45 dias: confira as datas.";
      const sob = st.ferias.filter((f) => f.ativo && f.mat === x.mat && f.ini <= s(x.fim) && s(x.ini) <= f.fim);
      x.acao = sob.length ? `Substitui ${sob.map((f) => `${fmt(f.ini)}–${fmt(f.fim)}`).join(", ")}` : "Incluir";
    },
    mostrar: (_st, x) => [s(x.mat), s(x.nome), x.ini ? fmtL(s(x.ini)) : "", x.fim ? fmtL(s(x.fim)) : ""],
    aplicar(c, x) {
      for (const f of c.st.ferias) if (f.ativo && f.mat === x.mat && f.ini <= s(x.fim) && s(x.ini) <= f.fim) f.ativo = false;
      c.st.ferias.push({ id: c.id(), mat: s(x.mat), ini: s(x.ini), fim: s(x.fim), por: c.u.mat, ativo: true });
      c.aud("Importação: férias", `Colaborador ${x.mat}`, "", `${fmtL(s(x.ini))} a ${fmtL(s(x.fim))}`, "Importação de planilha");
    },
  },
  afastamentos: {
    nome: "Afastamentos",
    cols: ["Matrícula", "Início", "Retorno", "Situação"],
    prev: ["Matrícula", "Nome", "Início", "Retorno", "Situação"],
    dica: "Retorno = primeiro dia de volta; deixe vazio se continua afastado. Para encerrar um afastamento aberto, basta matrícula e retorno. Situação: SC, LIC ou a descrição da folha (vira AF). Não informe diagnóstico.",
    validar(st, p, x) {
      x.mat = s(p[0]).trim();
      x.ini = pdata(p[1]);
      x.fim = pdata(p[2]);
      x.sit = s(p[3]).trim();
      const c = colab(st, s(x.mat));
      if (!c) return "Matrícula não cadastrada.";
      x.nome = c.nome;
      if ((s(p[1]).trim() && !x.ini) || (s(p[2]).trim() && !x.fim)) return "Data inválida (use dd/mm/aaaa).";
      const aberto = st.afastamentos.find((a) => a.ativo && a.mat === x.mat && !a.retorno);
      if (aberto) {
        if (x.ini && x.ini !== aberto.ini) x.aviso = `Já afastado desde ${fmtL(aberto.ini)}: o início da planilha não altera o período.`;
        x.ini = aberto.ini;
        x.aberto = aberto.id;
        x.acao = x.fim ? "Registrar retorno" : "Sem mudança";
        return validarAfastamento(st, hojeSP(), { mat: s(x.mat), inicio: aberto.ini, retorno: s(x.fim), id: aberto.id }) ?? undefined;
      }
      const igual = st.afastamentos.some((a) => a.ativo && a.mat === x.mat && a.ini === x.ini && a.retorno === x.fim);
      x.acao = igual ? "Sem mudança" : "Incluir";
      if (!igual) return validarAfastamento(st, hojeSP(), { mat: s(x.mat), inicio: s(x.ini), retorno: s(x.fim) }) ?? undefined;
    },
    mostrar: (_st, x) => [s(x.mat), s(x.nome), x.ini ? fmtL(s(x.ini)) : "", x.fim ? fmtL(s(x.fim)) : "", s(x.sit)],
    aplicar(c, x) {
      const cod = s(x.sit).toUpperCase();
      const r = x.aberto ? registrarRetorno(c, s(x.aberto), s(x.fim)) : criarAfastamento(c, { mat: s(x.mat), inicio: s(x.ini), retorno: s(x.fim), cod: cod === "SC" || cod === "LIC" ? cod : "AF", situacao: s(x.sit) });
      if ("erro" in r) throw new Error(r.erro);
    },
  },
  atestados: {
    nome: "Atestados",
    cols: ["Matrícula", "Início", "Fim ou dias"],
    prev: ["Matrícula", "Nome", "Início", "Fim"],
    dica: "Só o período é guardado, sem nenhuma informação médica. Coluna de diagnóstico é ignorada.",
    validar(st, p, x) {
      x.mat = p[0];
      x.ini = pdata(p[1]);
      const c = colab(st, s(x.mat));
      if (!c) return "Matrícula não cadastrada.";
      x.nome = c.nome;
      if (!x.ini) return "Início inválido (use dd/mm/aaaa).";
      const f = s(p[2]).trim();
      x.fim = /^\d{1,3}$/.test(f) ? addDias(s(x.ini), parseInt(f, 10) - 1) : pdata(f);
      if (!x.fim) return "Informe o fim (dd/mm/aaaa) ou a quantidade de dias.";
      if (s(x.fim) < s(x.ini)) return "Fim antes do início.";
      if (difDias(s(x.ini), s(x.fim)) >= 180) return "180 dias ou mais: confira as datas.";
      x.acao = st.atestados.some((a) => a.ativo && a.mat === x.mat && a.ini <= s(x.fim) && s(x.ini) <= a.fim) ? "Substitui atestado anterior" : "Incluir";
      if (difDias(s(x.ini), s(x.fim)) >= 15) x.aviso = "Mais de 15 dias: confira o encaminhamento ao INSS.";
      if (st.ferias.some((v) => v.ativo && v.mat === x.mat && v.ini <= s(x.fim) && s(x.ini) <= v.fim)) x.aviso = "Coincide com férias: nos dias de férias vale FE.";
    },
    mostrar: (_st, x) => [s(x.mat), s(x.nome), x.ini ? fmtL(s(x.ini)) : "", x.fim ? `${fmtL(s(x.fim))} (${difDias(s(x.ini), s(x.fim)) + 1} dias)` : ""],
    aplicar(c, x) {
      for (const a of c.st.atestados) if (a.ativo && a.mat === x.mat && a.ini <= s(x.fim) && s(x.ini) <= a.fim) a.ativo = false;
      c.st.atestados.push({ id: c.id(), mat: s(x.mat), ini: s(x.ini), fim: s(x.fim), ativo: true, origem: "Importação de planilha" });
      c.aud("Importação: atestado", `Colaborador ${x.mat}`, "", `${fmtL(s(x.ini))} a ${fmtL(s(x.fim))}`, "Importação de planilha");
    },
  },
};
export const ORDEM_IMPORT: TipoImport[] = ["usuarios", "lotes", "colab", "vinculos", "ferias", "afastamentos", "atestados"];

export function analisarPlanilha(st: Estado, tipo: TipoImport, texto: string, quem: Quem) {
  const T = IMPORTADORES[tipo];
  const linhas: Linha[] = [];
  const vistos = new Map<string, number>();
  let cid = -1;
  let cabecalho = false;
  texto.split(/\r?\n/).forEach((l, i) => {
    if (!l.replace(/[;\t\s]/g, "")) return;
    const p = l.split(/[;\t]/).map((x) => x.trim());
    if (!linhas.length && !cabecalho && !/^\d/.test(p[0] ?? "")) {
      cabecalho = true;
      cid = p.findIndex((c) => /^(cid|diagn)/i.test(c));
      return;
    }
    if (cid >= 0) p.splice(cid, 1);
    const x: Linha = { n: i + 1, erro: null, acao: "" };
    x.erro = T.validar(st, p, x, quem) || null;
    const chave = s(x.mat);
    const periodo = tipo === "ferias" || tipo === "atestados";
    if (!x.erro && vistos.has(chave) && !periodo) x.erro = `Repetido na planilha (linha ${vistos.get(chave)}).`;
    if (!x.erro && periodo) {
      const sob = linhas.find((o) => !o.erro && o.mat === x.mat && s(o.ini) <= s(x.fim) && s(x.ini) <= s(o.fim));
      if (sob) x.erro = `Período sobreposto à linha ${sob.n}.`;
    }
    if (chave && !vistos.has(chave)) vistos.set(chave, x.n);
    linhas.push(x);
  });
  return { linhas, cid: cid >= 0 };
}

/* ---------- relatório em branco preenchido (Excel ou papel) ---------- */
export const MARCA_XLSX = "ESTATISTICA_BRANCO_V1";
export const MARCA_PDF = "ESTATISTICA_PDF_V1";
export const MAX_DIAS_REL = 62;
const dv = (b: string) => {
  let t = 0;
  for (let i = 0; i < b.length; i++) t += (i + 1) * b.charCodeAt(i);
  return `0${t % 97}`.slice(-2);
};
export function codigoRel(l: string, ini: string, fim: string) {
  const b = `EST-${l}-${ini.replace(/-/g, "")}-${fim.replace(/-/g, "")}`;
  return `${b}-${dv(b)}`;
}
export function lerCodigoRel(st: Estado, t: string) {
  const c = String(t || "").toUpperCase().replace(/\s+/g, "").replace(/[‐-―−]/g, "-");
  const m = /^EST-([A-Z0-9]+(?:-[A-Z0-9]+)*)-(\d{8})-(\d{8})-(\d{2})$/.exec(c);
  if (!m || dv(c.slice(0, -3)) !== m[4]) return null;
  const iso = (x: string) => `${x.slice(0, 4)}-${x.slice(4, 6)}-${x.slice(6)}`;
  const ini = iso(m[2]!);
  const fim = iso(m[3]!);
  if (!lote(st, m[1]!) || fim < ini || Number.isNaN(Date.parse(ini)) || Number.isNaN(Date.parse(fim))) return null;
  return { lotes: [m[1]!], ini, fim };
}
export function periodoRelOk(ini?: string, fim?: string) {
  if (!ini || !fim) return "Informe o período.";
  if (fim < ini) return "A data final é anterior à inicial.";
  if (diasEntre(ini, fim).length > MAX_DIAS_REL + 1) return `Período máximo de ${MAX_DIAS_REL + 1} dias.`;
  return null;
}
const normNome = (v: string) => v.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/\s+/g, " ").trim();

export type LinhaRel = { ref: string; lote: string; mat: string; nome: string; cods: string[] };
export type ObsRel = { ref: string; mat: string; data: string; hora: string; texto: string };
export type Relatorio = { formato: string; arquivo: string; ini: string; fim: string; lotes: string[]; dias: string[]; linhas: LinhaRel[]; obs: ObsRel[] };
export type ErroRel = { ref: string; mat: string; nome: string; campo: string; erro: string };
export type Lanc = { ref: string; lote: string; mat: string; nome: string; data: string; c: string; h: string; j: string };

/** Mesmas regras do lançamento pelo aplicativo. Qualquer erro bloqueia tudo. */
export function validarRelatorio(st: Estado, R: Relatorio, hoje: string) {
  const erros: ErroRel[] = [];
  const lancs: Lanc[] = [];
  let ignorados = 0;
  const vistos = new Map<string, string>();
  const erro = (ref: string, mat: string, nome: string, campo: string, e: string) => void erros.push({ ref, mat, nome, campo, erro: e });
  const p = periodoRelOk(R.ini, R.fim);
  if (p) erro("Relatório", "", "", "Período", p);
  for (const l of R.linhas) {
    const temCod = l.cods.some((x) => x && !["X", "-", "—"].includes(x));
    if (!l.mat) {
      if (temCod) erro(l.ref, "", "", "Matrícula", "Situações preenchidas sem matrícula.");
      continue;
    }
    if (!/^\d{1,10}$/.test(l.mat)) {
      erro(l.ref, l.mat, l.nome, "Matrícula", "Matrícula inválida.");
      continue;
    }
    const ch = `${l.lote}|${l.mat}`;
    if (vistos.has(ch)) {
      erro(l.ref, l.mat, l.nome, "Matrícula", `Matrícula repetida no lote (já na ${vistos.get(ch)}).`);
      continue;
    }
    vistos.set(ch, l.ref);
    const c = colab(st, l.mat);
    if (!c) {
      erro(l.ref, l.mat, l.nome, "Matrícula", "Matrícula não cadastrada.");
      continue;
    }
    if (!R.lotes.includes(l.lote)) {
      erro(l.ref, l.mat, c.nome, "Lote", `Lote ${l.lote || "(vazio)"} não pertence a este relatório.`);
      continue;
    }
    if (!R.dias.some((d) => loteEm(c, d) === l.lote)) {
      erro(l.ref, l.mat, c.nome, "Lote", `Colaborador não pertence ao Lote ${l.lote} (está no Lote ${c.lote}).`);
      continue;
    }
    const nn = normNome(l.nome);
    const nc = normNome(c.nome);
    if (nn && nn !== nc && !nc.startsWith(nn) && nn.split(" ")[0] !== nc.split(" ")[0]) {
      erro(l.ref, l.mat, l.nome, "Nome", `Nome “${l.nome}” não confere com o cadastro (${c.nome}).`);
      continue;
    }
    if (temCod && !c.ativo && !c.desligado) {
      erro(l.ref, l.mat, c.nome, "Situação", "Colaborador inativo: não recebe lançamentos.");
      continue;
    }
    l.cods.forEach((cod, j) => {
      if (!cod || ["X", "-", "—"].includes(cod)) return;
      const d = R.dias[j]!;
      const ref = `${l.ref} · dia ${fmt(d)}`;
      const campo = `Dia ${fmt(d)}`;
      if (d > hoje) return erro(ref, l.mat, c.nome, campo, `${fmtL(d)} é data futura.`);
      const cd = codigo(st, cod);
      if (!cd?.ativo) return erro(ref, l.mat, c.nome, campo, `Situação “${cod}” não existe no catálogo (ou está inativa).`);
      const f = feriasDe(st, l.mat, d);
      if (f && cod !== "FE") return erro(ref, l.mat, c.nome, campo, `Em férias de ${fmt(f.ini)} a ${fmt(f.fim)}: o dia só aceita FE.`);
      if (!f && cod === "FE") return erro(ref, l.mat, c.nome, campo, "FE só para quem tem férias cadastradas pelo RH.");
      if (c.admissao && d < c.admissao) return erro(ref, l.mat, c.nome, campo, `Antes da admissão (${fmtL(c.admissao)}): o preenchimento começa nessa data.`);
      if (!noQuadro(c, d)) return erro(ref, l.mat, c.nome, campo, `Depois do desligamento (${fmtL(c.desligado!)}): não recebe lançamentos.`);
      if (loteEm(c, d) !== l.lote) return erro(ref, l.mat, c.nome, campo, `Neste dia o colaborador estava ${loteEm(c, d) ? `no Lote ${loteEm(c, d)}` : "sem lote"}.`);
      const e = est(st, l.lote, d);
      const fixo = codigoFixo(st, c, d, e?.itens[l.mat]);
      if (fixo && cod !== fixo.cod) return erro(ref, l.mat, c.nome, campo, `${fixo.texto} (informado pelo RH): o dia só aceita ${fixo.cod}. Deixe em branco que o sistema preenche.`);
      if (!fixo && !lancavel(cd)) return erro(ref, l.mat, c.nome, campo, cod === "NA" ? "NA não é mais usado. Informe a situação do dia." : `${cod} só vale quando informado pelo RH no cadastro.`);
      if (e && !EDITAVEL.includes(e.status)) return erro(ref, l.mat, c.nome, campo, `Dia ${fmtL(d)} já ${e.status === "FINALIZADA" ? "finalizado" : "enviado para aprovação"} (${STATUS[e.status]!.t}).`);
      const it = e?.itens[l.mat];
      if (it?.c) {
        if (it.c === cod) {
          ignorados++;
          return;
        }
        return erro(ref, l.mat, c.nome, campo, `Dia já preenchido com ${it.c} (arquivo: ${cod}). A importação não altera lançamentos existentes.`);
      }
      lancs.push({ ref, lote: l.lote, mat: l.mat, nome: c.nome, data: d, c: cod, h: "", j: "" });
    });
  }
  const obsVistas = new Map<string, string>();
  for (const o of R.obs) {
    const m = /^(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?$/.exec(o.data);
    let d: string | null = null;
    if (m) {
      const ano = m[3] ?? R.ini.slice(0, 4);
      d = `${ano}-${m[2]!.padStart(2, "0")}-${m[1]!.padStart(2, "0")}`;
      if (!m[3] && d < R.ini) d = `${Number(ano) + 1}${d.slice(4)}`;
    }
    if (!o.mat) {
      erro(o.ref, "", "", "Matrícula", "Observação sem matrícula.");
      continue;
    }
    if (!d || Number.isNaN(Date.parse(d)) || d < R.ini || d > R.fim) {
      erro(o.ref, o.mat, "", "Data", `Data “${o.data}” inválida ou fora do período.`);
      continue;
    }
    if (o.hora && !/^([01]\d|2[0-3]):[0-5]\d$/.test(o.hora)) {
      erro(o.ref, o.mat, "", "Horário", `Horário “${o.hora}” inválido (use hh:mm).`);
      continue;
    }
    const k = `${o.mat}|${d}`;
    if (obsVistas.has(k)) {
      erro(o.ref, o.mat, "", "Data", `Observação repetida (já na ${obsVistas.get(k)}).`);
      continue;
    }
    obsVistas.set(k, o.ref);
    const l = lancs.find((x) => x.mat === o.mat && x.data === d);
    if (!l) {
      erro(o.ref, o.mat, colab(st, o.mat)?.nome ?? "", "Data", `Não há situação nova para esta matrícula em ${fmtL(d)}.`);
      continue;
    }
    l.h = o.hora;
    l.j = o.texto.slice(0, 255);
  }
  const suHerdado = (l: Lanc) => {
    let d = addDias(l.data, -1);
    for (let g = 0; g < 60; g++, d = addDias(d, -1)) {
      const x = lancs.find((y) => y.mat === l.mat && y.data === d) ?? est(st, l.lote, d)?.itens[l.mat];
      if (!x || x.c !== "SU") return false;
      if ((x.j ?? "").trim()) return true;
    }
    return false;
  };
  for (const l of lancs) {
    if (codigoFixo(st, colab(st, l.mat)!, l.data, { c: l.c })) continue;
    const cd = codigo(st, l.c)!;
    const falta: string[] = [];
    if (cd.horario && !l.h) falta.push("o horário de chegada");
    if (cd.motivo && !l.j.trim() && !(cd.seq && suHerdado(l))) falta.push(l.c === "LT" ? "a justificativa" : "o motivo");
    if (falta.length) erro(l.ref, l.mat, l.nome, "Observações", `Informe ${falta.join(" e ")} (${l.c}) no quadro de observações.${l.c === "FJ" ? ` ${TXT_FJ}` : ""}`);
  }
  const porDia = new Map<string, { lote: string; data: string; n: number; destino: string }>();
  for (const l of lancs) {
    const k = `${l.lote}|${l.data}`;
    const x = porDia.get(k) ?? { lote: l.lote, data: l.data, n: 0, destino: "" };
    x.n++;
    porDia.set(k, x);
  }
  for (const x of porDia.values()) {
    const L = lote(st, x.lote)!;
    const itens: Itens = structuredClone(est(st, x.lote, x.data)?.itens ?? {});
    for (const l of lancs) if (l.lote === x.lote && l.data === x.data) itens[l.mat] = { c: l.c, h: l.h, j: l.j };
    aplicarAusenciasCadastradas(st, L.id, x.data, itens);
    const pend = Object.keys(problemas(st, L, x.data, itens)).length;
    x.destino = pend ? `Fica em rascunho (${pend} pendente(s)) para completar` : "Segue para o Encarregado";
  }
  if (!erros.length && !lancs.length) erro("Relatório", "", "", "Situações", "Nenhuma situação nova encontrada no arquivo.");
  return { erros, lancs, ignorados, dias: [...porDia.values()].sort((a, b) => `${a.lote}${a.data}`.localeCompare(`${b.lote}${b.data}`)) };
}
