/**
 * Righe "impacchettate" per passare al browser tante righe senza ripetere ogni volta i nomi dei campi e i testi uguali
 * (station, mese, nome della persona): i testi stanno una volta sola in `s`, le righe sono numeri in fila in `r`.
 * I valori non cambiano: `spacchetta(impacca(righe, colonne))` ridà le stesse righe, con i soli campi chiesti.
 */
type Valore = string | number | boolean | null;
export type Pacco<T> = { c: string[]; t: number[]; s: string[]; r: (number | boolean | null)[]; _?: T };

export function impacca<T extends Record<string, unknown>, K extends keyof T & string>(righe: T[], colonne: readonly K[]): Pacco<Pick<T, K>> {
  const s: string[] = [], posto = new Map<string, number>(), r: (number | boolean | null)[] = [];
  // colonna di testo = almeno un valore è un testo: lì i numeri in `r` sono posizioni in `s`
  const t = colonne.map((c) => (righe.some((x) => typeof x[c] === "string") ? 1 : 0));
  for (const x of righe) {
    colonne.forEach((c, i) => {
      const v = (x[c] ?? null) as Valore;
      if (typeof v !== "string") { r.push(t[i] && v !== null ? null : v); return; }
      let p = posto.get(v);
      if (p === undefined) { p = s.length; s.push(v); posto.set(v, p); }
      r.push(p);
    });
  }
  return { c: [...colonne], t, s, r };
}

export function spacchetta<T>(p: Pacco<T>): T[] {
  const n = p.c.length, out: T[] = [];
  for (let i = 0; i + n <= p.r.length; i += n) {
    const x: Record<string, Valore> = {};
    for (let j = 0; j < n; j++) { const v = p.r[i + j]; x[p.c[j]] = p.t[j] && typeof v === "number" ? p.s[v] : v; }
    out.push(x as T);
  }
  return out;
}

/** Un elenco "chiave → valori" (per esempio station|gruppo|codice → saldi) come righe con la chiave nel campo `k`. */
export const conChiave = <V extends Record<string, unknown>>(m: Record<string, V>): (V & { k: string })[] => Object.entries(m).map(([k, v]) => ({ ...v, k }));
export const perChiave = <V extends { k: string }>(righe: V[]): Record<string, Omit<V, "k">> => Object.fromEntries(righe.map(({ k, ...v }) => [k, v]));

// ── Proiezione a fine anno: tre voci annidate per persona, messe in fila in una riga sola ──
import type { FineAnno } from "@/domain/personale/buste";
export type FineAnnoRiga = { k: string; mm: number; st: boolean; fo: number | null; fm: number | null; ff: number | null; ro: number | null; rm: number | null; rf: number | null; eo: number | null; em: number | null; ef: number | null };
export const COLONNE_FINE_ANNO = ["k", "mm", "st", "fo", "fm", "ff", "ro", "rm", "rf", "eo", "em", "ef"] as const;
export const fineAnnoInRighe = (m: Record<string, FineAnno>): FineAnnoRiga[] => Object.entries(m).map(([k, f]) => ({ k, mm: f.mesiMancanti, st: f.stimato, fo: f.ferie.oggi, fm: f.ferie.mensile, ff: f.ferie.fineAnno, ro: f.rol.oggi, rm: f.rol.mensile, rf: f.rol.fineAnno, eo: f.exfest.oggi, em: f.exfest.mensile, ef: f.exfest.fineAnno }));
export const fineAnnoDaRighe = (righe: FineAnnoRiga[]): Record<string, FineAnno> => Object.fromEntries(righe.map((x) => [x.k, { mesiMancanti: x.mm, stimato: x.st, ferie: { oggi: x.fo, mensile: x.fm, fineAnno: x.ff }, rol: { oggi: x.ro, mensile: x.rm, fineAnno: x.rf }, exfest: { oggi: x.eo, mensile: x.em, fineAnno: x.ef } }]));
