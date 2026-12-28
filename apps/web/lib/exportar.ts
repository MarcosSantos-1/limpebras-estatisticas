/** Excel e PDF gerados no próprio aparelho. As bibliotecas só são carregadas quando usadas. */
import {
  type Comunicado, type Estado, type Lote, type Relatorio, type Usuario, APP_NOME, COM_ROT, DSEM, DSEM_L, MARCA_PDF, MARCA_XLSX, agoraSP, codigoFixo, codigoRel, comCod, diaSemana, diasEntre, ehFalta, est, feriado, fmt, fmtEm, fmtL, hojeSP, lote, nomeU, periodoRelOk, pessoasPeriodo, vermelho,
} from "@limpebras/domain";

export function baixar(nome: string, blob: Blob) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = nome;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(a.href);
    a.remove();
  }, 4000);
}

const XCOR: Record<string, string> = { ok: "BBF7D0", bad: "FCA5A5", warn: "FEF08A", roxo: "E9D5FF", info: "BAE6FD", neutro: "E2E8F0" };
const AZ = "FF001B52";
const VM = "FFDC2626";
const excel = async () => (await import("exceljs")).default;

/** `preenchido` só traz o que o RH finalizou; `branco` é o modelo para preencher à mão. */
export async function gerarExcel(st: Estado, u: Usuario, tipo: "preenchido" | "branco", ini: string, fim: string, lotes: Lote[]) {
  if (!ini || !fim || fim < ini) throw new Error("A data final não pode ser anterior à data inicial.");
  const dias = diasEntre(ini, fim);
  if (dias.length > 93) throw new Error("Período máximo: 93 dias.");
  const hoje = hojeSP();
  const ordenados = [...lotes].sort((a, b) => a.id.localeCompare(b.id));
  const linhas = ordenados.flatMap((L) =>
    pessoasPeriodo(st, L.id, dias, undefined, tipo === "preenchido").map((c) => ({
      lote: L.id,
      mat: c.mat,
      nome: c.nome,
      cargo: c.cargo ?? "",
      cel: dias.map((d) => {
        if (tipo === "branco") return "";
        const e = est(st, L.id, d);
        if (!e || e.status !== "FINALIZADA") return d <= hoje ? null : "";
        return e.itens[c.mat]?.c ?? "";
      }),
    })),
  );

  const Excel = await excel();
  const wb = new Excel.Workbook();
  wb.creator = `${APP_NOME} · Limpebras SP`;
  const nd = dias.length;
  const C0 = 5;
  const nCol = C0 + nd + 3;
  const fino = { style: "thin" as const, color: { argb: "FFCBD5E1" } };
  const borda = { top: fino, left: fino, bottom: fino, right: fino };
  const cheio = (argb: string) => ({ type: "pattern" as const, pattern: "solid" as const, fgColor: { argb } });
  const ws = wb.addWorksheet("Estatística", {
    views: [{ state: "frozen", xSplit: C0 - 1, ySplit: 6 }],
    pageSetup: { orientation: "landscape", paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  });
  const titulo = tipo === "branco" ? "Excel em branco — modelo de preenchimento" : "Excel preenchido — somente marcações aprovadas e finalizadas pelo RH";
  [
    `${APP_NOME} · LIMPEBRAS SP`,
    titulo,
    `${ini === fim ? `Data: ${fmtL(ini)} (${DSEM_L[diaSemana(ini)]})` : `Período: ${fmtL(ini)} a ${fmtL(fim)}`}   ·   Lote(s): ${ordenados.map((L) => `${L.id} ${L.nome}`).join(", ")}`,
    `Gerado em ${fmtEm(agoraSP())} por ${u.nome} (${u.mat})${tipo === "branco" ? "" : "   ·   Cinza = dia ainda não finalizado pelo RH"}`,
  ].forEach((t, i) => {
    ws.mergeCells(i + 1, 1, i + 1, Math.min(nCol, 40));
    const c = ws.getCell(i + 1, 1);
    c.value = t;
    c.font = i === 0 ? { bold: true, size: 16, color: { argb: "FFFFFFFF" } } : { bold: i === 1, size: i === 1 ? 12 : 10 };
    if (i === 0) c.fill = cheio(AZ);
  });
  ["Lote", "Matrícula", "Nome", "Função"].forEach((t, i) => (ws.getCell(6, i + 1).value = t));
  dias.forEach((d, j) => {
    ws.getCell(6, C0 + j).value = `${DSEM[diaSemana(d)]!.toUpperCase()}\n${fmt(d)}`;
    if (vermelho(st, d)) ws.getCell(5, C0 + j).value = feriado(st, d) ? "F" : "D";
  });
  (tipo === "branco" ? ["Presenças", "Faltas", "Atestados", "Observação"] : ["Presenças", "Faltas", "Atestados", "Não finalizados"]).forEach((t, k) => (ws.getCell(6, C0 + nd + k).value = t));
  for (let j = 1; j <= nCol; j++) {
    const c = ws.getCell(6, j);
    const d = j >= C0 && j < C0 + nd ? dias[j - C0]! : null;
    c.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 10 };
    c.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
    c.border = borda;
    c.fill = cheio(d && vermelho(st, d) ? VM : AZ);
  }
  ws.getRow(6).height = 32;
  const cores = new Map(st.codigos.map((k) => [k.cod, XCOR[k.cor] ?? "E2E8F0"]));
  linhas.forEach((l, i) => {
    const row = ws.getRow(7 + i);
    [l.lote, Number(l.mat), l.nome, l.cargo].forEach((v, k) => {
      const c = row.getCell(k + 1);
      c.value = v;
      c.border = borda;
    });
    let p = 0;
    let f = 0;
    let a = 0;
    let nf = 0;
    l.cel.forEach((cod, j) => {
      const c = row.getCell(C0 + j);
      c.border = borda;
      c.alignment = { horizontal: "center" };
      if (cod === null) {
        nf++;
        c.fill = cheio("FFE5E7EB");
        return;
      }
      c.value = cod;
      if (cod) {
        c.fill = cheio(`FF${cores.get(cod) ?? "E2E8F0"}`);
        if (cod === "P" || cod === "LT") p++;
        if (ehFalta(cod) || cod === "FJ") f++;
        if (cod === "AT") a++;
      } else if (vermelho(st, dias[j]!)) c.fill = cheio("FFFEE2E2");
    });
    (tipo === "branco" ? [null, null, null, null] : [p, f, a, nf]).forEach((v, k) => {
      const c = row.getCell(C0 + nd + k);
      c.value = v;
      c.border = borda;
    });
  });
  ws.autoFilter = { from: { row: 6, column: 1 }, to: { row: Math.max(6 + linhas.length, 7), column: nCol } };
  [8, 11, 36, 24].forEach((w, i) => (ws.getColumn(i + 1).width = w));
  dias.forEach((_, j) => (ws.getColumn(C0 + j).width = 6.5));
  [10, 8, 10, tipo === "branco" ? 24 : 14].forEach((w, k) => (ws.getColumn(C0 + nd + k).width = w));
  ws.pageSetup.printTitlesRow = "6:6";

  const wl = wb.addWorksheet("Legenda");
  wl.addRow(["Código", "Descrição"]).font = { bold: true };
  for (const k of st.codigos.filter((x) => x.ativo)) wl.addRow([k.cod, k.nome]);
  wl.getColumn(1).width = 12;
  wl.getColumn(2).width = 80;

  if (tipo === "branco") {
    const wo = wb.addWorksheet("Observações");
    wo.addRow(["Matrícula", "Data (dd/mm/aaaa)", "Horário (hh:mm)", "Justificativa / motivo (sem dados clínicos)"]).font = { bold: true };
    for (let r = 2; r <= 41; r++) for (let c = 1; c <= 4; c++) wo.getCell(r, c).border = borda;
    [12, 18, 16, 70].forEach((w, i) => (wo.getColumn(i + 1).width = w));
    const wi = wb.addWorksheet("_identificacao", { state: "veryHidden" });
    [[MARCA_XLSX, ""], ["ini", ini], ["fim", fim], ["lotes", ordenados.map((L) => L.id).join(",")], ["gerado", `${agoraSP()} por ${u.mat}`], ["codigos", ordenados.map((L) => codigoRel(L.id, ini, fim)).join(",")]].forEach((p) => wi.addRow(p));
  } else {
    const wr = wb.addWorksheet("Resumo");
    wr.addRow(["Lote", "Nome do lote", "Colaboradores", "Dias até hoje", "Dias finalizados", "Presenças", "Faltas"]).font = { bold: true };
    const ate = dias.filter((d) => d <= hoje);
    for (const L of ordenados) {
      const ls = linhas.filter((l) => l.lote === L.id);
      const cel = ls.flatMap((l) => l.cel);
      wr.addRow([L.id, L.nome, ls.length, ate.length, ate.filter((d) => est(st, L.id, d)?.status === "FINALIZADA").length, cel.filter((c) => c === "P" || c === "LT").length, cel.filter((c) => ehFalta(c ?? "") || c === "FJ").length]);
    }
    [8, 30, 14, 12, 16, 11, 9].forEach((w, i) => (wr.getColumn(i + 1).width = w));
  }
  const buf = await wb.xlsx.writeBuffer();
  return { blob: new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), n: linhas.length };
}

const textoCelula = (c: { value: unknown }) => {
  const v = c.value as any;
  if (v === null || v === undefined) return "";
  if (v instanceof Date) {
    if (v.getUTCFullYear() < 1901) return v.toISOString().slice(11, 16);
    const d = new Date(v.getTime() + 12 * 3600e3).toISOString().slice(0, 10);
    return fmtL(d);
  }
  if (typeof v === "object") return String(v.richText ? v.richText.map((x: { text: string }) => x.text).join("") : (v.result ?? v.text ?? "")).trim();
  if (typeof v === "number" && v > 0 && v < 1) {
    const m = Math.round(v * 1440);
    return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
  }
  return String(v).trim();
};

export async function lerExcel(st: Estado, buf: ArrayBuffer, arquivo: string): Promise<Relatorio | { recusa: string }> {
  const Excel = await excel();
  const wb = new Excel.Workbook();
  await wb.xlsx.load(buf);
  const wi = wb.getWorksheet("_identificacao");
  if (!wi || textoCelula(wi.getCell(1, 1)) !== MARCA_XLSX) return { recusa: "Este Excel não foi reconhecido como relatório em branco gerado pelo sistema. Gere o relatório nesta tela. Nada foi gravado." };
  const ini = textoCelula(wi.getCell(2, 2));
  const fim = textoCelula(wi.getCell(3, 2));
  const lotes = textoCelula(wi.getCell(4, 2)).split(",").filter(Boolean);
  if (periodoRelOk(ini, fim) || !lotes.length || !lotes.every((x) => lote(st, x))) return { recusa: "Identificação do relatório inválida (lote ou período). Nada foi gravado." };
  const ws = wb.getWorksheet("Estatística");
  const dias = diasEntre(ini, fim);
  if (!ws || textoCelula(ws.getCell(6, 2)) !== "Matrícula" || !dias.every((d, j) => textoCelula(ws.getCell(6, 5 + j)).includes(fmt(d))))
    return { recusa: "A estrutura do relatório foi alterada. Use o arquivo gerado, sem inserir nem apagar linhas ou colunas. Nada foi gravado." };
  const linhas = [];
  for (let r = 7; r <= ws.rowCount; r++) {
    const [lt, mat, nome] = [1, 2, 3].map((c) => textoCelula(ws.getCell(r, c)));
    const cods = dias.map((_, j) => textoCelula(ws.getCell(r, 5 + j)).toUpperCase());
    if (lt || mat || nome || cods.some(Boolean)) linhas.push({ ref: `Linha ${r}`, lote: lt!, mat: mat!, nome: nome!, cods });
  }
  const obs = [];
  const wo = wb.getWorksheet("Observações");
  for (let r = 2; wo && r <= wo.rowCount; r++) {
    const [mat, data, hora, texto] = [1, 2, 3, 4].map((c) => textoCelula(wo.getCell(r, c)));
    if (mat || data || hora || texto) obs.push({ ref: `Observações, linha ${r}`, mat: mat!, data: data!, hora: hora!, texto: texto! });
  }
  return { formato: "Excel", arquivo, ini, fim, lotes, dias, linhas, obs };
}

/** Primeira aba de uma planilha como texto separado por ";" (importação de cadastros). */
export async function planilhaParaTexto(buf: ArrayBuffer) {
  const Excel = await excel();
  const wb = new Excel.Workbook();
  await wb.xlsx.load(buf);
  const linhas: string[] = [];
  wb.worksheets[0]?.eachRow((row) => {
    const cel: string[] = [];
    for (let c = 1; c <= row.cellCount; c++) cel.push(textoCelula(row.getCell(c)).replace(/[;\r\n]+/g, " "));
    linhas.push(cel.join(";"));
  });
  return linhas.join("\n");
}

const pdf = async () => {
  const [{ jsPDF }, { autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  return { jsPDF, autoTable };
};

export async function pdfBranco(st: Estado, u: Usuario, ini: string, fim: string, L: Lote) {
  const { jsPDF, autoTable } = await pdf();
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const dias = diasEntre(ini, fim);
  const M = 10;
  const W = 297;
  const H = 210;
  const cod = codigoRel(L.id, ini, fim);
  const legenda = `Legenda: ${st.codigos.filter((c) => c.ativo).map((c) => `${c.cod} = ${c.nome}`).join("   ")}`;
  doc.setProperties({ title: `Estatística em branco ${fmtL(ini)}`, subject: "ESTATÍSTICA · Limpebras", creator: APP_NOME, keywords: `${MARCA_PDF};lotes=${L.id};ini=${ini};fim=${fim}` });
  const cab = () => {
    doc.setFillColor(0, 27, 82);
    doc.rect(0, 0, W, 4, "F");
    doc.setTextColor(0, 27, 82);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(13);
    doc.text("ESTATÍSTICA DE PRESENÇA - PREENCHIMENTO MANUAL", M, 12);
    doc.setFontSize(9);
    doc.text(`Código do relatório: ${cod}`, W - M, 12, { align: "right" });
    doc.setFont("helvetica", "normal");
    doc.text(`${ini === fim ? `Data ${fmtL(ini)}` : `Período ${fmtL(ini)} a ${fmtL(fim)}`}  ·  Lote ${L.id} - ${L.nome}  ·  Orientador: ${nomeU(st, L.fiscal)}  ·  Encarregado: ${L.enc ? nomeU(st, L.enc) : "—"}`, M, 18);
  };
  const curto = dias.length > 14;
  const estilo = { fontSize: curto ? 6.5 : 8, cellPadding: 1, halign: "center" as const, valign: "middle" as const, lineColor: [100, 116, 139] as [number, number, number], lineWidth: 0.2, minCellHeight: 7.5 };
  autoTable(doc, {
    head: [["Matrícula", "Nome", ...dias.map((d) => `${curto ? DSEM[diaSemana(d)]![0] : DSEM[diaSemana(d)]}\n${curto ? d.slice(8) : fmt(d)}`)]],
    body: pessoasPeriodo(st, L.id, dias, undefined, false).map((c) => [c.mat, c.nome, ...dias.map((d) => codigoFixo(st, c, d)?.cod ?? "")]),
    startY: 25,
    margin: { left: M, right: M, top: 25, bottom: 24 },
    theme: "grid",
    styles: estilo,
    headStyles: { fillColor: [0, 27, 82], textColor: 255, fontStyle: "bold" },
    columnStyles: { 0: { cellWidth: 16 }, 1: { cellWidth: 36, halign: "left" } },
    didParseCell: (h) => {
      const j = h.column.index - 2;
      if (j >= 0 && vermelho(st, dias[j]!)) h.cell.styles.fillColor = h.section === "head" ? [220, 38, 38] : [254, 226, 226];
    },
    didDrawPage: cab,
  });
  let y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 6;
  if (y > H - 60) {
    doc.addPage();
    cab();
    y = 28;
  }
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.text("Observações: horário de chegada (LT) e justificativa/motivo (FJ, LT, SU...). SU: basta em um dos dias seguidos.", M, y);
  autoTable(doc, {
    head: [["Matrícula", "Data", "Código", "Horário", "Justificativa / motivo (sem dados clínicos)"]],
    body: Array.from({ length: 8 }, () => ["", "", "", "", ""]),
    startY: y + 2,
    margin: { left: M, right: M, top: 25, bottom: 24 },
    theme: "grid",
    styles: { fontSize: 8, minCellHeight: 7.5, lineColor: [100, 116, 139], lineWidth: 0.2 },
    headStyles: { fillColor: [0, 27, 82], textColor: 255 },
    didDrawPage: cab,
  });
  const n = doc.getNumberOfPages();
  for (let p = 1; p <= n; p++) {
    doc.setPage(p);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(6.5);
    doc.text(doc.splitTextToSize(legenda, W - 2 * M).slice(0, 2), M, H - 17);
    doc.text("FE já impresso = férias cadastradas pelo RH. Domingos e feriados em vermelho. Não escreva diagnóstico nem informação médica.", M, H - 11);
    doc.setFontSize(8);
    doc.text("Assinatura do responsável: ______________________________     Data: ____/____/______", M, H - 6);
    doc.text(`Impresso em ${fmtEm(agoraSP())} por ${u.nome}  ·  ${cod}  ·  Página ${p} de ${n}`, W - M, H - 6, { align: "right" });
  }
  return doc.output("blob");
}

export function lerMarcaPdf(st: Estado, bytes: Uint8Array) {
  let t = "";
  for (let i = 0; i < bytes.length; i += 8192) t += String.fromCharCode(...bytes.subarray(i, i + 8192));
  const m = /ESTATISTICA_PDF_V1;lotes=([A-Z0-9,-]+);ini=(\d{4}-\d{2}-\d{2});fim=(\d{4}-\d{2}-\d{2})/.exec(t);
  const lotes = m?.[1]!.split(",").filter((x) => lote(st, x)) ?? [];
  return m && lotes.length ? { lotes, ini: m[2]!, fim: m[3]! } : null;
}

export async function pdfComunicado(c: Comunicado, u: Usuario) {
  const { jsPDF } = await pdf();
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const M = 18;
  const W = 210;
  const H = 297;
  let y = 0;
  const cab = () => {
    doc.setFillColor(0, 27, 82);
    doc.rect(0, 0, W, 5, "F");
    doc.setTextColor(0, 27, 82);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.text(`${APP_NOME} · Comunicado`, M, 14);
    doc.text(comCod(c), W - M, 14, { align: "right" });
    y = 24;
  };
  const quebra = (h: number) => {
    if (y + h > H - 20) {
      doc.addPage();
      cab();
    }
  };
  cab();
  doc.setTextColor(15, 30, 54);
  doc.setFontSize(16);
  for (const l of doc.splitTextToSize(c.titulo, W - 2 * M)) {
    quebra(8);
    doc.text(l, M, y);
    y += 7.5;
  }
  doc.setFontSize(9.5);
  doc.setFont("helvetica", "normal");
  for (const l of [`Remetente: ${c.remNome} (${COM_ROT[c.remPerfil]})`, `Enviado em: ${fmtEm(c.em)}`]) {
    doc.text(l, M, y);
    y += 5.5;
  }
  y += 6;
  doc.setFontSize(11);
  for (const par of (c.texto || "(Comunicado somente com arquivo.)").split("\n")) {
    for (const l of doc.splitTextToSize(par || " ", W - 2 * M)) {
      quebra(6);
      doc.text(l, M, y);
      y += 5.6;
    }
  }
  if (c.anexos.length) {
    y += 4;
    quebra(12);
    doc.setFontSize(10);
    doc.text(`Anexos: ${c.anexos.map((a) => a.nome).join(", ")}`, M, y, { maxWidth: W - 2 * M });
  }
  doc.setFontSize(8);
  doc.text(`Baixado em ${fmtEm(agoraSP())} por ${u.nome} (mat. ${u.mat})`, M, H - 10);
  return doc.output("blob");
}
