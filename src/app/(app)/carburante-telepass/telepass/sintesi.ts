/**
 * Il file RMPP del mese (pedaggi non pagati) è facoltativo: in alcuni mesi non esiste. Ma se manca il totale salvato non lo
 * comprende, quindi si dice accanto a «Salva elaborazione» e si chiede conferma. Null = il file c'è.
 */
export function avvisoRmpp(caricato: boolean, mese: string): { riga: string; domanda: string } | null {
  if (caricato) return null;
  const m = mese.toLowerCase();
  return {
    riga: `RMPP di ${m}: non caricato. Se il file esiste caricalo qui sopra, anche adesso: il totale si aggiorna da solo.`,
    domanda: `Manca il file RMPP di ${m}: il totale non comprende i pedaggi non pagati.\n\nSalvo senza?`,
  };
}
