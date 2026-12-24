/** Le frasi dello Storico forecast (ordine del sito, P82): nessun conto nuovo, solo numeri che la pagina mostra già. */

const n1 = (x: number) => x.toLocaleString("it-IT", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/**
 * La risposta in testa: quanto sbaglia il forecast fatto due settimane prima (anticipo 2) e quello della settimana stessa
 * (anticipo 0). Un errore che non si può ancora misurare si dice, senza percentuale.
 */
export function fraseErrore(dueSettimane: number | null, settimanaStessa: number | null, station: string | null): string {
  const dove = station ? ` per ${station}` : "";
  const stessa = settimanaStessa === null ? "" : ` Quello della settimana stessa sbaglia del ${n1(settimanaStessa)}%.`;
  if (dueSettimane !== null) return `Due settimane prima il forecast di Amazon${dove} sbaglia in media del ${n1(dueSettimane)}%.${stessa}`;
  return settimanaStessa !== null
    ? `Il forecast della settimana stessa${dove} sbaglia in media del ${n1(settimanaStessa)}%. Quanto sbaglia due settimane prima non si può ancora dire: servono più versioni.`
    : `Quanto sbaglia il forecast di Amazon${dove} non si può ancora dire: servono settimane già fatturate con il loro forecast.`;
}

/** A cosa si riferiscono i numeri: i filtri stanno sotto. */
export const fraseFiltri = (station: string | null, linea: string, misura: string) => `Qui sopra: ${station ?? "tutte le station"}, ${linea}, ${misura}. Gli errori medi sono sempre in euro, next day e same day insieme.`;

/**
 * Il riassunto dei furgoni: in quali station la settimana più carica ne chiede più di quanti ce ne sono. `max` 0 = nessuna
 * settimana con il forecast delle next: lì non si sa.
 */
export function riassuntoFurgoni(righe: { ds: string; flotta: number; max: number }[], periodo: { settimane: number; ultima: string }): string {
  const note = righe.filter((r) => r.max > 0), corte = note.filter((r) => r.flotta < r.max);
  if (!note.length) return "Nessuna delle prossime settimane ha il forecast delle next";
  const resto = note.length < righe.length ? ` (${righe.length - note.length} senza forecast)` : "";
  // il periodo si dice: «In breve» e Cruscotto guardano solo tre settimane e possono rispondere il contrario
  const quando = `Nelle prossime ${periodo.settimane} settimane (fino alla ${periodo.ultima})`;
  if (!corte.length) return `${quando} bastano ${note.length === 1 ? `a ${note[0].ds}` : `in tutte le ${note.length} station`} anche nel giorno più carico${resto}`;
  return `${quando} non bastano in ${corte.length} station su ${note.length}: ${corte.map((r) => `${r.ds} ne mancano ${r.max - r.flotta}`).join(", ")}${resto}`;
}
