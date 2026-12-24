import { etichettaMese } from "@/lib/mesi";

/**
 * Di quali cedolini sono i numeri in testa all'Archivio buste. I filtri stanno sotto i numeri: senza questa riga non si saprebbe
 * di che mese, gruppo e station si parla.
 */
export const diCosaSono = (x: { q: string; gruppo: string; station: string; mese: string }): string =>
  x.q ? `Cedolini trovati cercando «${x.q}», in tutti i mesi` : `${x.gruppo === "SIC" ? "Dipendenti (SIC)" : "Somministrati (STD)"}, ${x.station || "tutte le station"}, busta di ${x.mese}`;

/**
 * Cosa scrivere quando per il mese, il gruppo e la station scelti non c'è nessun cedolino: nomina la station (di GLS o dei
 * somministrati un mese può mancare anche se le altre ce l'hanno) e dice i mesi che invece ci sono.
 */
export function fraseSenzaBuste(x: { mese: string; gruppo: string; station: string; mesi: { meseBusta: string; gruppo: string; station: string }[] }): string {
  const presenti = [...new Set(x.mesi.filter((m) => m.gruppo === x.gruppo && (!x.station || m.station === x.station)).map((m) => m.meseBusta))].sort();
  // l'anno si scrive solo se i mesi presenti non sono tutti dell'anno scelto
  const conAnno = presenti.some((m) => m.slice(0, 4) !== x.mese.slice(0, 4));
  const nome = (m: string) => (conAnno ? etichettaMese(m) : etichettaMese(m).replace(/ \d{4}$/, "")).toLowerCase();
  return `Per ${etichettaMese(x.mese).toLowerCase()} non ci sono cedolini ${x.gruppo}${x.station ? ` di ${x.station}` : ""} in archivio. ${presenti.length ? `Ci sono per: ${presenti.map(nome).join(", ")}.` : "Non ce ne sono per nessun mese."}`;
}
