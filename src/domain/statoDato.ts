/**
 * Stato di un numero importante (review del 15/12/2026: «rendere i numeri impossibili da fraintendere»).
 * Ogni numero grande dice di che periodo è, da dove viene e se è definitivo, parziale, stimato o mancante.
 * - definitivo: il periodo è completo e la fonte è quella vera (fatture, contabilità, payroll…);
 * - parziale: il periodo non è finito o i dati arrivano solo fino a un giorno (es. fatture al 05/12);
 * - stima: il numero è calcolato dal sito al posto del dato vero (stima del personale, canoni al posto delle fatture);
 * - mancante: il dato non c'è. Non vale zero: non si somma come zero senza dirlo e non si mostra come 0.
 */
export type Stato = "definitivo" | "parziale" | "stima" | "mancante";
export type InfoDato = { stato: Stato; periodo?: string; fonte?: string; nota?: string };

export const ETICHETTA_STATO: Record<Stato, string> = { definitivo: "definitivo", parziale: "parziale", stima: "stima", mancante: "manca" };

/** Il peggiore tra più stati: mancante > parziale > stima > definitivo. */
export function statoPeggiore(stati: Stato[]): Stato {
  const ordine: Stato[] = ["mancante", "parziale", "stima", "definitivo"];
  return ordine.find((s) => stati.includes(s)) ?? "definitivo";
}

const gm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
const ultimoGiorno = (mese: string) => { const [a, m] = mese.split("-").map(Number); return new Date(Date.UTC(a, m, 0)).toISOString().slice(0, 10); };

/** Periodo leggibile di un mese coperto fino a `finoAl` (null = tutto il mese): «01–05/12/2026» oppure «dicembre 2026». */
export function periodoMese(mese: string, finoAl: string | null, nomeMese: (m: string) => string): string {
  if (!finoAl || finoAl >= ultimoGiorno(mese)) return nomeMese(mese);
  return `01–${gm(finoAl)}/${mese.slice(0, 4)}`;
}
