import { minutiBlocco } from "./fatturato";

/**
 * Contestazioni delle fatture Amazon segnate a mano (titolare 23/12/2026, da una segnalazione di una station: rotte fatturate
 * con un blocco più corto di quello fatto). Il controllo delle tariffe guarda il prezzo di una voce; che una rotta sia stata
 * messa sotto la voce sbagliata non lo può vedere da solo. Qui ci sono solo le regole pure: come si scrive un blocco, come si
 * riassume un giorno e cosa deve avere una contestazione per essere salvata.
 */
export type BloccoGiorno = { minuti: number | null; rotte: number };

/** «5h48», «9h»; senza durata «durata non scritta». */
export const bloccoScritto = (min: number | null): string => (min === null ? "durata non scritta" : `${Math.floor(min / 60)}h${min % 60 ? String(min % 60).padStart(2, "0") : ""}`);

/** Le rotte di un giorno sommate per durata del blocco, dal blocco più lungo; in fondo quelle senza durata. */
export function perBlocco(righe: BloccoGiorno[]): BloccoGiorno[] {
  const m = new Map<number | null, number>();
  for (const r of righe) m.set(r.minuti, (m.get(r.minuti) ?? 0) + r.rotte);
  return [...m].map(([minuti, rotte]) => ({ minuti, rotte })).filter((x) => x.rotte !== 0).sort((a, b) => (b.minuti ?? -1) - (a.minuti ?? -1));
}

/** «7 da 9h · 39 da 7h48 · 1 da 5h48». */
export const fraseBlocchi = (righe: BloccoGiorno[]): string => perBlocco(righe).map((x) => `${x.rotte} da ${bloccoScritto(x.minuti)}`).join(" · ");

/** Le righe di rotta di una fattura, come blocchi (la durata è scritta nella voce: «Block of 5 Hours 48 Minutes»). */
export const blocchiDaFattura = (righe: { descrizione: string; quantita: number }[]): BloccoGiorno[] => righe.map((r) => ({ minuti: minutiBlocco(r.descrizione), rotte: r.quantita }));

export type NuovaContestazione = { ds: string; giorno: string; titolo: string; cosa: string; testo: string; importo: number | null; chiestaDa: string | null };

/** Cosa manca a una contestazione per essere salvata: null se va bene. */
export function erroreContestazione(x: NuovaContestazione, station: string[], oggi: string): string | null {
  if (!station.includes(x.ds)) return "Scegli la station.";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(x.giorno) || Number.isNaN(Date.parse(`${x.giorno}T00:00:00Z`))) return "Scrivi il giorno del servizio.";
  if (x.giorno > oggi) return "Il giorno del servizio non può essere nel futuro.";
  if (x.titolo.trim().length < 5) return "Scrivi in una riga che cosa contesti.";
  if (x.cosa.trim().length < 10) return "Spiega che cosa non torna.";
  if (x.testo.trim().length < 10) return "Scrivi il testo da mandare ad Amazon.";
  if (x.importo !== null && !(x.importo > 0)) return "L'importo, se lo scrivi, deve essere più di zero.";
  return null;
}

/** Soldi delle contestazioni ancora aperte: si sommano solo quelle con l'importo (le altre si contano e basta). */
export const sommaAperte = (righe: { importo: number | null }[]): { euro: number; senzaImporto: number } => ({
  euro: Math.round(righe.reduce((a, x) => a + (x.importo ?? 0), 0) * 100) / 100, senzaImporto: righe.filter((x) => x.importo === null).length,
});
