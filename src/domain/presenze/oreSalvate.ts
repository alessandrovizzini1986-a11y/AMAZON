/**
 * Le ore del mese salvate con Presenze Amazon → Fine mese: una combinazione per station e popolazione (dipendenti e somministrati),
 * 14 per le 7 station. È lo stesso fatto che guardano il semaforo «Presenze del mese scorso salvate» e i solleciti; qui la
 * risposta pronta per le pagine («N su 14», e quali mancano). Non è il controllo con Zucchetti salvato: quello è un'altra cosa.
 */
export type OreSalvate = { fatte: number; su: number; /** «DER1 SIC», nell'ordine delle station */ mancano: string[] };

export function statoOreSalvate(salvate: readonly { station: string; gruppo: string }[], stations: readonly string[]): OreSalvate {
  const ci = new Set(salvate.map((s) => `${s.station} ${s.gruppo}`));
  const attese = stations.flatMap((st) => [`${st} SIC`, `${st} STD`]);
  const mancano = attese.filter((k) => !ci.has(k));
  return { fatte: attese.length - mancano.length, su: attese.length, mancano };
}
