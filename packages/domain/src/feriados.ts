import { addDias } from "./datas.ts";
import type { Feriado } from "./tipos.ts";

/** Domingo de Páscoa (algoritmo de Meeus/Jones/Butcher). */
export function pascoa(ano: number) {
  const a = ano % 19;
  const b = Math.floor(ano / 100);
  const c = ano % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31);
  const dia = ((h + l - 7 * m + 114) % 31) + 1;
  return `${ano}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
}

/** Feriados que valem na cidade de São Paulo, calculados sem internet. */
export function feriadosSPLocal(ano: number): Feriado[] {
  const p = pascoa(ano);
  const f = (md: string, nome: string, abr: string): Feriado => ({ data: `${ano}-${md}`, nome, abr });
  return [
    f("01-01", "Confraternização Universal", "Nacional"),
    f("01-25", "Aniversário da cidade de São Paulo", "Municipal"),
    { data: addDias(p, -2), nome: "Sexta-feira Santa", abr: "Nacional" },
    f("04-21", "Tiradentes", "Nacional"),
    f("05-01", "Dia do Trabalho", "Nacional"),
    { data: addDias(p, 60), nome: "Corpus Christi", abr: "Municipal" },
    f("07-09", "Revolução Constitucionalista", "Estadual"),
    f("09-07", "Independência do Brasil", "Nacional"),
    f("10-12", "Nossa Senhora Aparecida", "Nacional"),
    f("11-02", "Finados", "Nacional"),
    f("11-15", "Proclamação da República", "Nacional"),
    f("11-20", "Dia da Consciência Negra", ano >= 2024 ? "Nacional" : "Municipal"),
    f("12-25", "Natal", "Nacional"),
  ].sort((a, b) => a.data.localeCompare(b.data));
}

const semAcento = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/**
 * Junta os feriados nacionais vindos da API com as regras de São Paulo.
 * Carnaval e Páscoa ficam de fora: são pontos facultativos ou domingo, e o RH cadastra à mão se a operação parar.
 */
export function feriadosSP(ano: number, apiNacionais?: { date: string; name: string }[]): Feriado[] {
  const local = feriadosSPLocal(ano);
  if (!apiNacionais?.length) return local;
  const mapa = new Map(local.map((x) => [x.data, x]));
  for (const x of apiNacionais) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(x.date) || !x.date.startsWith(`${ano}-`)) continue;
    const n = semAcento(x.name);
    if (n.includes("carnaval") || (n.includes("pascoa") && !n.includes("sexta"))) continue;
    if (mapa.has(x.date)) continue; // as regras locais já cobrem a data, com a abrangência certa para São Paulo
    mapa.set(x.date, { data: x.date, nome: x.name, abr: "Nacional" });
  }
  return [...mapa.values()].sort((a, b) => a.data.localeCompare(b.data));
}
