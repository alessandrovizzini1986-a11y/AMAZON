/**
 * Costo dei furgoni per mese e DS: una regola sola per Cruscotto e Conto economico.
 * Nei mesi in cui il consuntivo contabile ha righe di furgoni (noleggi, lavaggi e servizi) o di danni e multe vale lui;
 * negli altri mesi valgono i canoni dell'anagrafica dei mezzi, pro-rata ai giorni nella station.
 */
export type RigaMezzi = { mese: string; ds: string; importo: number; certo?: boolean };

export const GRUPPI_MEZZI = ["FURGONI", "DANNI"];

export function mezziPerMese(contabilita: { mese: string; ds: string; gruppo: string; importo: number }[], canoni: RigaMezzi[]): RigaMezzi[] {
  const cons = contabilita.filter((c) => GRUPPI_MEZZI.includes(c.gruppo));
  const mesiCons = new Set(cons.map((c) => c.mese));
  return [
    ...cons.map((c) => ({ mese: c.mese, ds: c.ds, importo: c.importo, certo: true })),
    ...canoni.filter((c) => !mesiCons.has(c.mese)),
  ];
}
