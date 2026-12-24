/**
 * Quali station hanno la verifica del tracking fatta davvero, dalle righe che ogni «Fai la verifica» salvata lascia nel
 * registro. Una verifica conta se arriva fino al giorno che serve (mese finito: l'ultimo del mese; mese in corso: l'ultima
 * domenica passata, come si controlla di solito) e solo per le station controllate per intero.
 */
export type VerificaSalvata = {
  /** giorno di Roma in cui è stata salvata (AAAA-MM-GG) */ salvataIl: string;
  /** station con almeno un tracking */ stations: readonly string[];
  /** station con i due tracking e i pacchi di Amazon; manca nelle righe salvate prima del 24/12/2026: lì valgono tutte */ intere?: readonly string[] | null;
  /** fino a che giorno si è controllato; manca nelle righe di prima: lì vale il giorno in cui è stata salvata */ finoA?: string | null;
};

const piu = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);

/** Fino a che giorno deve arrivare la verifica di un mese. */
export function limiteVerifica(mese: string, oggi: string): string {
  if (mese < oggi.slice(0, 7)) return new Date(Date.UTC(Number(mese.slice(0, 4)), Number(mese.slice(5, 7)), 0)).toISOString().slice(0, 10);
  // la domenica passata: di domenica è quella prima, perché la giornata non è ancora chiusa
  return piu(oggi, -(new Date(`${oggi}T00:00:00Z`).getUTCDay() || 7));
}

/** `ultima` = quando è stata salvata l'ultima verifica che conta. Il giorno chiesto non basta: si può chiedere il 30 già il 10. `finoA` si passa solo se serve un altro giorno (la stima di metà mese). */
export function verificheSalvate(righe: readonly VerificaSalvata[], mese: string, oggi: string, finoA = limiteVerifica(mese, oggi)): { stations: string[]; ultima: string | null; finoA: string } {
  const buone = righe.filter((r) => r.salvataIl > finoA && (!r.finoA || r.finoA >= finoA)).map((r) => ({ il: r.salvataIl, stations: r.intere ?? r.stations })).filter((r) => r.stations.length);
  return { stations: [...new Set(buone.flatMap((r) => r.stations))], ultima: buone.map((r) => r.il).sort().at(-1) ?? null, finoA };
}
