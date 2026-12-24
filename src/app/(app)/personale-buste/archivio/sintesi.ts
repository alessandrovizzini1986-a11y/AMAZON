/** Il nome della vista ?vista=recap, uguale nel pulsante, nel titolo e nelle pagine che ci portano. */
export const PERSONE_PER_MESE = "Persone in busta, mese per mese";

/**
 * Di quali cedolini sono i numeri in testa all'Archivio buste. I filtri stanno sotto i numeri: senza questa riga non si saprebbe
 * di che mese, gruppo e station si parla.
 */
export const diCosaSono = (x: { q: string; gruppo: string; station: string; mese: string }): string =>
  x.q ? `Cedolini trovati cercando «${x.q}», in tutti i mesi` : `${x.gruppo === "SIC" ? "Dipendenti (SIC)" : "Somministrati (STD)"}, ${x.station || "tutte le station"}, busta di ${x.mese}`;
