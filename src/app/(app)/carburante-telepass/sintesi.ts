/**
 * La risposta in testa a «Stato del mese»: il mese è fatto o cosa manca (ordine del sito, 23/12/2026). Usa le ultime
 * elaborazioni salvate che la pagina ha già letto, con le stesse parole della tabella: «fatto il …», «da fare».
 */
export function fraseMese(x: { mese: string; telepass: string | null; q8: string | null; anomalie: number }): string {
  const parte = (nome: string, il: string | null) => `${nome} ${il ? `fatto il ${il}` : "da fare"}`;
  const stato = `${parte("Telepass", x.telepass)}, ${parte("Q8", x.q8)}`;
  if (!x.telepass || !x.q8) return `No, ${x.mese} non è ancora completo: ${stato}.`;
  if (x.anomalie > 0) return `Sì, ${x.mese} è fatto, ma ${x.anomalie === 1 ? "resta un'anomalia" : `restano ${x.anomalie} anomalie`} da chiudere: ${stato}.`;
  return `Sì, ${x.mese} è fatto: ${stato}.`;
}
