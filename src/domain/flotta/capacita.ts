/**
 * Furgoni di più station messe insieme: quanti possono uscire, quanti ne servono, quanti ne avanzano. Una regola sola per
 * Cruscotto, «In breve», panoramiche, Totali a confronto e Storico forecast (titolare 24/12/2026).
 *
 * Il totale è sempre la somma delle station:
 *  - «possono uscire»: ogni station conta i suoi (`furgoniDisponibili`). Un sostitutivo non copre un guasto di un'altra station.
 *  - «ne servono»: il giorno più pieno di ognuna, da oggi in avanti, anche se per ogni station è un giorno diverso.
 * Se di una station un numero manca, manca anche il totale: un pezzo solo non è il totale. Puro.
 */
/** Quante settimane di forecast guardare per dire quanti furgoni servono adesso: quella in corso e le due dopo. */
export const SETTIMANE_ROTTA_MAX = 3;

/** La settimana di una station con il giorno più pieno; una «parziale» (forecast senza le next) solo se non c'è altro. A pari, la prima. */
export function settimanaPiuPiena<T extends { settimana: string; picco: number; parziale: boolean }>(settimane: readonly T[]): T | null {
  const xs = [...settimane].sort((a, b) => a.settimana.localeCompare(b.settimana)), buone = xs.filter((w) => !w.parziale);
  return (buone.length ? buone : xs).reduce<T | null>((m, w) => (!m || w.picco > m.picco ? w : m), null);
}

export type CapacitaStation = { disponibili: number | null; servono: number | null };

const somma = (xs: (number | null)[]): number | null => (xs.length && xs.every((x) => x !== null) ? (xs as number[]).reduce((a, x) => a + x, 0) : null);

export function capacitaInsieme(station: readonly CapacitaStation[]): CapacitaStation & { liberi: number | null } {
  const disponibili = somma(station.map((s) => s.disponibili)), servono = somma(station.map((s) => s.servono));
  return { disponibili, servono, liberi: disponibili === null || servono === null ? null : disponibili - servono };
}
