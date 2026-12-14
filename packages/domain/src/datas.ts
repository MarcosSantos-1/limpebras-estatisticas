const fmtSP = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" });
const horaSP = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

/** Data de hoje em São Paulo (AAAA-MM-DD). */
export const hojeSP = (d: Date = new Date()) => fmtSP.format(d);
/** Data e hora em São Paulo (AAAA-MM-DD HH:MM). */
export const agoraSP = (d: Date = new Date()) => `${hojeSP(d)} ${horaSP.format(d)}`;

export function addDias(iso: string, n: number) {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
export const diaSemana = (iso: string) => new Date(`${iso}T00:00:00Z`).getUTCDay();
export const difDias = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 864e5);
export const fmt = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
export const fmtL = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
export const fmtEm = (s?: string | null) => (s ? `${fmtL(s.slice(0, 10))} ${s.slice(11)}` : "");
export const DSEM = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
export const DSEM_L = ["Domingo", "Segunda-feira", "Terça-feira", "Quarta-feira", "Quinta-feira", "Sexta-feira", "Sábado"];

export function diasEntre(ini: string, fim: string) {
  const r: string[] = [];
  for (let d = ini; d <= fim && r.length < 400; d = addDias(d, 1)) r.push(d);
  return r;
}

export type Competencia = { id: string; rot: string; ini: string; fim: string };

/** Competências com corte no dia 20, de 11/2026 até a que contém `hoje`. */
export function competencias(hoje: string): Competencia[] {
  const r: Competencia[] = [];
  let ano = 2026;
  let mes = 11;
  for (;;) {
    const id = `${ano}-${String(mes).padStart(2, "0")}`;
    const pa = mes === 1 ? ano - 1 : ano;
    const pm = mes === 1 ? 12 : mes - 1;
    const c = { id, rot: `${String(mes).padStart(2, "0")}/${ano}`, ini: `${pa}-${String(pm).padStart(2, "0")}-21`, fim: `${id}-20` };
    r.push(c);
    if (hoje <= c.fim || r.length > 36) return r;
    if (++mes > 12) {
      mes = 1;
      ano++;
    }
  }
}
export const compDe = (iso: string, hoje: string) => competencias(iso > hoje ? iso : hoje).find((c) => iso >= c.ini && iso <= c.fim);
