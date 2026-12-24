/** Totali di ogni elaborazione (Telepass o Q8): mese AAAA-MM → station → euro spesi. */
export type TotaliElaborazioni = ReadonlyMap<string, Readonly<Record<string, number>>>;

/**
 * Quanto è costata una station in un mese secondo l'elaborazione: la regola è una sola, per il Conto economico e per i
 * Rimborsi (titolare 24/12/2026). Mancante non è zero:
 *  - il mese non è stato elaborato, o la station non c'è nell'elaborazione del mese → null (il dato manca);
 *  - la station non compare in nessuna elaborazione di quelle passate (l'anno e quello prima) → zero vero, non ha dispositivi.
 */
export function costoDaElaborazioni(totali: TotaliElaborazioni, mese: string, station: string, nome: string): { valore: number | null; fonte: string } {
  const r = totali.get(mese);
  if (!r) return { valore: null, fonte: `${nome} non elaborato` };
  if (r[station]) return { valore: Math.round(r[station] * 100) / 100, fonte: nome };
  if (![...totali.values()].some((x) => x[station])) return { valore: 0, fonte: `${nome}: la station non compare in nessuna elaborazione (nessun dispositivo)` };
  return { valore: null, fonte: `${nome} ${station}: la station non c'è nell'elaborazione del mese` };
}
