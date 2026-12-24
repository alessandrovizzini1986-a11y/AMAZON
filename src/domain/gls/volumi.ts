import type { TotaleMandato } from "./controllo";

export type VolumiMese = { mese: string; affidate: number; consegnate: number; ritiriFatti: number; ritiriNonFatti: number; /** euro */ sanzioni: number; nSanzioni: number };

/**
 * I volumi di GLS mese per mese per la pagina Mandati: la somma dei totali giornalieri del controllo giornaliero, quindi tutte
 * le righe con un palmare, anche dei terzi (docs/gls/SPECIFICA.md, 5.1; titolare 24/12/2026). Le sanzioni restano quelle
 * della nostra società.
 */
export function volumiPerMese(giorni: readonly Pick<TotaleMandato, "data" | "affidate" | "consegnate" | "ritiriFatti" | "ritiriNonFatti">[], sanzioni: readonly { mese: string; tot: number; n: number }[]): VolumiMese[] {
  const sz = new Map(sanzioni.map((x) => [x.mese, x])), per = new Map<string, VolumiMese>();
  for (const g of giorni) {
    const mese = g.data.slice(0, 7), s = sz.get(mese);
    const x = per.get(mese) ?? per.set(mese, { mese, affidate: 0, consegnate: 0, ritiriFatti: 0, ritiriNonFatti: 0, sanzioni: Math.round((s?.tot ?? 0) * 100) / 100, nSanzioni: s?.n ?? 0 }).get(mese)!;
    x.affidate += g.affidate; x.consegnate += g.consegnate; x.ritiriFatti += g.ritiriFatti; x.ritiriNonFatti += g.ritiriNonFatti;
  }
  return [...per.values()].sort((a, b) => a.mese.localeCompare(b.mese));
}
