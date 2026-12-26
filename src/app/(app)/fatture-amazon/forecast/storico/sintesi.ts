/** Le frasi di «Quanto sono giuste le rotte previste» (ordine del sito, P82): nessun conto nuovo, solo numeri che la pagina mostra già. */

const n1 = (x: number) => x.toLocaleString("it-IT", { minimumFractionDigits: 1, maximumFractionDigits: 1, useGrouping: "always" });

/**
 * La risposta in testa: quanto sbagliano le rotte previste due settimane prima (anticipo 2) e quelle della settimana stessa
 * (anticipo 0). Un errore che non si può ancora misurare si dice, senza percentuale.
 */
export function fraseErrore(dueSettimane: number | null, settimanaStessa: number | null, station: string | null): string {
  const dove = station ? ` per ${station}` : "";
  // l'unità si dice qui: con «rotte previste» nel titolo la percentuale sembrava un errore sul numero di rotte
  const unita = " È l'errore in euro, non sul numero di rotte.";
  if (dueSettimane !== null) return `Amazon${dove} sbaglia in media ${n1(dueSettimane)}% due settimane prima${settimanaStessa === null ? "" : ` e ${n1(settimanaStessa)}% nella settimana stessa`}, in più o in meno.${unita}`;
  return settimanaStessa !== null
    ? `Nella settimana stessa Amazon${dove} sbaglia in media ${n1(settimanaStessa)}%, in più o in meno.${unita} Due settimane prima non si può ancora dire: servono più file.`
    : `Di quanto sbaglia Amazon${dove} non si può ancora dire: servono settimane già in fattura con le loro rotte previste.`;
}

/** A cosa si riferiscono i numeri: i filtri stanno sotto. */
export const fraseFiltri = (station: string | null, linea: string, misura: string) => `Hai scelto: ${station ?? "tutte le station"}, ${linea}, ${misura}. Gli errori medi in alto non cambiano: sono in euro, con Next day e Same day insieme.`;

/**
 * Il riassunto dei furgoni: in quali station la settimana più carica ne chiede più di quanti ce ne sono. `max` 0 = nessuna
 * settimana con il forecast delle next: lì non si sa.
 */
export function riassuntoFurgoni(righe: { ds: string; flotta: number; max: number }[], periodo: { settimane: number; ultima: string }): string {
  const note = righe.filter((r) => r.max > 0), corte = note.filter((r) => r.flotta < r.max);
  if (!note.length) return "Mancano le Next previste per le prossime settimane: non so quanti furgoni servono";
  const resto = note.length < righe.length ? ` (di ${righe.length - note.length} non lo so)` : "";
  // il periodo si dice: «Come va» e Cruscotto guardano solo tre settimane e possono rispondere il contrario
  const quando = `Nelle prossime ${periodo.settimane} settimane (fino alla ${periodo.ultima})`; // «sett. 12»
  if (!corte.length) return `${quando} bastano ${note.length === 1 ? `a ${note[0].ds}` : `in tutte le ${note.length} station`} anche nel giorno più pieno${resto}`;
  return `${quando} non bastano in ${corte.length} station su ${note.length}: ${corte.map((r) => `${r.ds} ne mancano ${r.max - r.flotta}`).join(", ")}${resto}`;
}
