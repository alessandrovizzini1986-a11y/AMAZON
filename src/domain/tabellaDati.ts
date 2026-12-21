/**
 * I numeri di un grafico da scaricare in Excel (titolare 21/12/2026: «là dove possibile le tabelle devono essere grafici,
 * e poi con la possibilità di esportare i dati»). Regole pure: cosa finisce in ogni cella. Il file lo scrive
 * src/lib/xlsxTabella.ts, nel browser.
 */
import type { Formato } from "@/components/panoramica/formati";

export type Cella = string | number | null;

/**
 * Un testo scritto come un numero italiano («1.234,50 €», «−12», «9.251») diventa un numero vero, così in Excel si somma.
 * Percentuali, date e testi restano testo: null.
 */
export function numeroDaTesto(s: string): number | null {
  const t = s.replace(/\u00a0|\u202f/g, " ").replace(/[−–]/g, "-").trim();
  const m = /^(-?)\s*(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d+))?\s*€?$/.exec(t);
  if (!m) return null;
  // «007», «0123»: un codice, non una quantità
  if (/^0\d/.test(m[2])) return null;
  const n = Number(`${m[1]}${m[2].replace(/\./g, "")}${m[3] ? `.${m[3]}` : ""}`);
  return Number.isFinite(n) ? n : null;
}

/** Il valore da scrivere in Excel: i numeri restano numeri, i testi che sono numeri lo diventano, «—» e vuoti restano vuoti. */
export function cellaExcel(v: Cella | undefined): Cella {
  if (v === null || v === undefined) return null;
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  const t = v.trim();
  if (!t || t === "—" || t === "-") return null;
  return numeroDaTesto(t) ?? t;
}

/** Come Excel mostra una colonna, dal formato del grafico. */
export const formatoExcel = (f: Formato | null | undefined): string | undefined =>
  f === "euro" ? '#,##0 "€"' : f === "euro2" ? '#,##0.00 "€"' : f === "euro3" ? '#,##0.000 "€"' : f === "pct" ? '0.0"%"' : f === "numero1" ? "#,##0.0" : f === "numero" ? "#,##0" : undefined;

/** Un nome di file pulito: «Costo per rotta: Amazon 2026» → «Costo_per_rotta_Amazon_2026». */
export function nomeFile(s: string): string {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Za-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 80) || "dati";
}

/** Le righe del foglio: intestazione, righe, e in fondo il totale (se c'è). */
export function righeFoglio(colonne: string[], righe: (Cella | undefined)[][], totale?: (Cella | undefined)[]): { intestazione: string[]; righe: Cella[][]; totale: Cella[] | null } {
  const lungo = (r: (Cella | undefined)[]) => colonne.map((_, i) => cellaExcel(r[i]));
  return { intestazione: colonne, righe: righe.map(lungo), totale: totale ? lungo(totale).map((c, i) => (i === 0 && c === null ? "Totale" : c)) : null };
}
