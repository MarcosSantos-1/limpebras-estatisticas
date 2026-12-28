import type { Contexto } from "./acoes.ts";
import { fmtEm } from "./datas.ts";
import { cmpPessoa, usuario } from "./regras.ts";
import type { Comunicado, Estado, Perfil, Usuario } from "./tipos.ts";

export const COM_HIER: Record<Perfil, Perfil[]> = { RH: ["GERENCIA", "SUPERVISOR", "ENCARREGADO", "FISCAL"], GERENCIA: ["SUPERVISOR", "ENCARREGADO", "FISCAL"], SUPERVISOR: ["ENCARREGADO", "FISCAL"], ENCARREGADO: ["FISCAL"], FISCAL: [] };
export const COM_ROT: Record<Perfil, string> = { RH: "RH", GERENCIA: "Gerência", SUPERVISOR: "Coordenador", ENCARREGADO: "Encarregado", FISCAL: "Orientador" };
export const COM_LIM = { anexos: 5, mbArq: 10, mbTotal: 25, titulo: 200, texto: 20000 };
export const COM_EXT: Record<string, string> = { pdf: "PDF", xls: "Excel", xlsx: "Excel", jpg: "Imagem", jpeg: "Imagem", png: "Imagem" };
export const COM_MIME: Record<string, string> = { pdf: "application/pdf", xls: "application/vnd.ms-excel", xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png" };
export const comCod = (c: { num: number }) => `COM-${String(c.num).padStart(6, "0")}`;
export const comExt = (nome: string) => /\.([A-Za-z0-9]+)$/.exec(nome)?.[1]?.toLowerCase() ?? "";

export type EnvioComunicado = { titulo: string; texto: string; perfis: Perfil[]; usuarios: string[]; importante?: boolean };

export function comDestinatarios(st: Estado, u: Usuario, perfis: Perfil[], mats: string[]): { erro: string } | { lista: Usuario[] } {
  const ok = COM_HIER[u.perfil];
  if (!ok.length) return { erro: "Seu perfil não envia comunicados." };
  if (perfis.some((p) => !ok.includes(p))) return { erro: "Perfil de destino fora da sua hierarquia. Nada foi enviado." };
  const lista = new Map<string, Usuario>();
  for (const x of st.usuarios) if (x.ativo && perfis.includes(x.perfil) && x.mat !== u.mat) lista.set(x.mat, x);
  for (const m of mats) {
    const x = usuario(st, m);
    if (!x?.ativo || x.mat === u.mat || !ok.includes(x.perfil)) return { erro: "Há destinatário fora da sua hierarquia, inativo ou inexistente. Nada foi enviado." };
    lista.set(x.mat, x);
  }
  if (!lista.size) return { erro: "Escolha ao menos um destinatário." };
  return { lista: [...lista.values()].sort((a, b) => ok.indexOf(a.perfil) - ok.indexOf(b.perfil) || cmpPessoa()(a, b)) };
}

export function comValidarEnvio(st: Estado, u: Usuario, r: EnvioComunicado, nAnexos: number): { erro: string } | { titulo: string; texto: string; lista: Usuario[] } {
  const titulo = r.titulo.trim();
  const texto = r.texto.trim();
  if (!titulo) return { erro: "Informe o título." };
  if (titulo.length > COM_LIM.titulo) return { erro: `Título com mais de ${COM_LIM.titulo} caracteres.` };
  if (!texto && !nAnexos) return { erro: "Escreva o conteúdo ou anexe ao menos um arquivo." };
  if (texto.length > COM_LIM.texto) return { erro: "Conteúdo muito longo." };
  if (nAnexos > COM_LIM.anexos) return { erro: `Máximo de ${COM_LIM.anexos} anexos.` };
  const d = comDestinatarios(st, u, r.perfis, r.usuarios);
  return "erro" in d ? d : { titulo, texto, lista: d.lista };
}

const comeca = (by: Uint8Array, a: number[]) => a.every((v, i) => by[i] === v);
function contem(by: Uint8Array, txt: string, utf16 = false) {
  const pas = utf16 ? 2 : 1;
  const lim = by.length - txt.length * pas;
  outer: for (let p = 0; p <= lim; p++) {
    for (let j = 0; j < txt.length; j++) if (by[p + j * pas] !== txt.charCodeAt(j) || (utf16 && by[p + j * pas + 1] !== 0)) continue outer;
    return true;
  }
  return false;
}
/** Confere extensão e conteúdo real; recusa executáveis e planilhas com macro. */
export function comValidarArquivo(nome: string, by: Uint8Array): string | null {
  const ext = comExt(nome);
  if (!COM_EXT[ext]) return `“${nome}”: formato não permitido. Use PDF, Excel (.xls/.xlsx) ou imagem (.jpg/.jpeg/.png).`;
  if (!by.length) return `“${nome}”: arquivo vazio.`;
  if (by.length > COM_LIM.mbArq * 1048576) return `“${nome}”: maior que ${COM_LIM.mbArq} MB.`;
  if ([[0x4d, 0x5a], [0x7f, 0x45, 0x4c, 0x46], [0x23, 0x21], [0xcf, 0xfa, 0xed, 0xfe], [0xfe, 0xed, 0xfa, 0xce], [0xca, 0xfe, 0xba, 0xbe]].some((a) => comeca(by, a))) return `“${nome}”: arquivo executável bloqueado.`;
  let bom = true;
  if (ext === "pdf") bom = comeca(by, [0x25, 0x50, 0x44, 0x46, 0x2d]);
  else if (ext === "png") bom = comeca(by, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  else if (ext === "jpg" || ext === "jpeg") bom = comeca(by, [0xff, 0xd8, 0xff]);
  else if (ext === "xls") {
    bom = comeca(by, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
    if (bom && contem(by, "_VBA_PROJECT", true)) return `“${nome}”: planilha com macro bloqueada.`;
  } else {
    bom = comeca(by, [0x50, 0x4b, 0x03, 0x04]) && contem(by, "[Content_Types].xml") && contem(by, "xl/");
    if (bom && (contem(by, "vbaProject.bin") || contem(by, "macroEnabled"))) return `“${nome}”: planilha com macro bloqueada.`;
  }
  return bom ? null : `“${nome}”: o conteúdo não corresponde à extensão .${ext}.`;
}

export const comDest = (c: Comunicado, mat: string) => c.dest.find((d) => d.mat === mat);
export const comPodeVer = (u: Usuario, c?: Comunicado) => !!c && !c.apagado && (c.rem === u.mat || u.perfil === "RH" || !!comDest(c, u.mat));
export const comPodeAcompanhar = (u: Usuario, c?: Comunicado) => !!c && !c.apagado && (c.rem === u.mat || u.perfil === "RH");
/** Só quem enviou, e só enquanto nenhum destinatário leu. */
export const comPodeApagar = (u: Usuario, c?: Comunicado) => !!c && !c.apagado && c.rem === u.mat && !c.dest.some((d) => d.lido);
export function comApagar(c: Contexto, id: string): { erro: string } | { msg: string } {
  const com = c.st.com.find((x) => x.id === id);
  if (!com || com.apagado || com.rem !== c.u.mat) return { erro: "Só quem enviou o comunicado pode apagá-lo." };
  if (!comPodeApagar(c.u, com)) return { erro: "Este comunicado já foi lido por algum destinatário e não pode mais ser apagado." };
  com.apagado = c.agora;
  c.aud("Apagou comunicado antes da leitura", `Comunicado ${comCod(com)}`, `“${com.titulo}” · enviado em ${fmtEm(com.em)} · ${com.dest.length} destinatário(s)`, "apagado");
  return { msg: "Comunicado apagado. Ele não aparece mais para os destinatários." };
}
export function comLer(c: Contexto, id: string) {
  const com = c.st.com.find((x) => x.id === id);
  const d = com && comDest(com, c.u.mat);
  if (!com || com.apagado || !d || d.lido) return;
  d.lido = c.agora;
  c.aud("Leu comunicado", `Comunicado ${comCod(com)}`, "Não lido", `Lido em ${fmtEm(d.lido)}`);
}
/** Quem enviou (ou o RH) reenvia o aviso a quem ainda não leu. */
export function comLembrar(c: Contexto, id: string): { erro: string } | { msg: string } {
  const com = c.st.com.find((x) => x.id === id);
  if (!com || !comPodeAcompanhar(c.u, com)) return { erro: "Comunicado não encontrado ou sem permissão." };
  const pend = com.dest.filter((d) => !d.lido && c.st.usuarios.some((u) => u.mat === d.mat && u.ativo)).map((d) => d.mat);
  if (!pend.length) return { erro: "Todos já leram este comunicado." };
  c.notificar(pend, `Lembrete: você ainda não leu o comunicado “${com.titulo}”.`, `com:${com.id}`);
  c.aud("Lembrou leitura de comunicado", `Comunicado ${comCod(com)}`, "", `${pend.length} pessoa(s) avisada(s)`);
  return { msg: `Lembrete enviado a ${pend.length} pessoa(s).` };
}
export const comNaoLidos = (st: Estado, u: Usuario) => st.com.filter((c) => !c.apagado && comDest(c, u.mat) && !comDest(c, u.mat)!.lido).length;
