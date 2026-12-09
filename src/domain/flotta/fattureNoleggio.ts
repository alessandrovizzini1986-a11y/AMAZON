/**
 * Fattura mensile di un noleggiatore come costo vero del mese (oggi Europcar: "EUROPCAR <MESE> <ANNO>.xlsx").
 * Una riga per contratto e targa, con l'imponibile fatturato e il CDC del cliente (5569 Amazon, 5565 GLS; gli altri
 * CDC sono altri clienti dell'agenzia e non contano). Nei mesi con la fattura, i canoni stimati dei mezzi di quel
 * noleggiatore lasciano il posto agli importi fatturati, station per station (Cruscotto e Conto economico).
 */
import type { PeriodoMezzo } from "@/domain/conto/economico";

type Cella = string | number | boolean | Date | null | undefined;
export type Appalto = "AMAZON" | "GLS" | "ALTRO";
export type RigaFatturaNoleggio = { fornitore: string; fattura: string; targa: string; appalto: Appalto; importo: number; /** DS scritta nella fattura (colonna DESCRIZIONE), se c'è */ ds: string | null };

const testo = (v: Cella) => (v === null || v === undefined ? "" : v instanceof Date ? v.toISOString() : String(v).trim());
const num = (v: Cella) => (typeof v === "number" ? v : Number(testo(v).replace(/\./g, "").replace(",", ".")) || 0);
export const targaPulita = (s: string) => s.replace(/[\s-]/g, "").toUpperCase();
export const appaltoDaCdc = (cdc: string): Appalto => (cdc.startsWith("5569") ? "AMAZON" : cdc.startsWith("5565") ? "GLS" : "ALTRO");

/** Fattura Europcar del mese: intestazione con Fattura, TARGA, Imponibile e CDC. */
export function leggiFatturaEuropcar(righe: Cella[][]): RigaFatturaNoleggio[] {
  const hi = righe.findIndex((r) => ["Fattura", "TARGA", "Imponibile", "CDC"].every((n) => r.some((c) => testo(c) === n)));
  if (hi < 0) throw new Error('non trovo le colonne "Fattura", "TARGA", "Imponibile" e "CDC": non sembra la fattura Europcar del mese');
  const h = righe[hi].map(testo), col = (n: string) => h.indexOf(n);
  const k = { nf: col("Fattura"), targa: col("TARGA"), imp: col("Imponibile"), cdc: col("CDC"), descr: col("DESCRIZIONE") };
  const out: RigaFatturaNoleggio[] = [];
  for (const r of righe.slice(hi + 1)) {
    const targa = targaPulita(testo(r[k.targa]));
    if (!targa) continue;
    out.push({ fornitore: "Europcar", fattura: testo(r[k.nf]).replace(/\.0$/, ""), targa, appalto: appaltoDaCdc(testo(r[k.cdc])), importo: Math.round(num(r[k.imp]) * 100) / 100, ds: k.descr >= 0 && /^[A-Z]{3}\d$/.test(testo(r[k.descr]).toUpperCase()) ? testo(r[k.descr]).toUpperCase() : null });
  }
  return out;
}

/** Mese dal nome del file: "EUROPCAR NOVEMBRE 2026" → 2026-11. */
const MESI = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];
export function meseDaNome(nome: string): string | null {
  const l = nome.toLowerCase(), anno = /(20\d{2})/.exec(l)?.[1];
  const i = MESI.findIndex((m) => l.includes(m));
  return anno && i >= 0 ? `${anno}-${String(i + 1).padStart(2, "0")}` : null;
}

/** Stessa compagnia scritta in modi diversi ("Europcar", "EUROPCAR IB"…). */
export const stessaCompagnia = (a: string | null | undefined, b: string) => !!a && a.trim().toLowerCase().startsWith(b.trim().toLowerCase());

/** Riga salvata: importo fatturato con la station del furgone (null = targa non nostra o non trovata). */
export type FatturaMese = { mese: string; fornitore: string; station: string | null; appalto: string; importo: number };

/**
 * Canoni del mese per station con le fatture al posto della stima: i periodi dei mezzi di un noleggiatore che ha la
 * fattura del mese si tolgono, e si aggiungono gli importi fatturati per station. `canoni` è la funzione di sempre
 * (canoniMese) applicata ai periodi rimasti.
 */
export function canoniConFatture(mese: string, periodi: (PeriodoMezzo & { compagnia?: string | null })[], fatture: FatturaMese[], canoni: (mese: string, periodi: PeriodoMezzo[]) => Record<string, number>): Record<string, number> {
  const delMese = fatture.filter((f) => f.mese === mese && f.station);
  const fornitori = [...new Set(delMese.map((f) => f.fornitore))];
  const out = canoni(mese, periodi.filter((p) => !fornitori.some((f) => stessaCompagnia(p.compagnia, f))));
  for (const f of delMese) out[f.station!] = Math.round(((out[f.station!] ?? 0) + f.importo) * 100) / 100;
  return out;
}
