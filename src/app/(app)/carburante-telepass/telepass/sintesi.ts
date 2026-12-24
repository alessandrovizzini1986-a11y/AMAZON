/**
 * Il file RMPP del mese (pedaggi non pagati) è facoltativo: in alcuni mesi non esiste. Ma se manca il totale salvato non lo
 * comprende, quindi si dice accanto a «Salva elaborazione» e si chiede conferma. Se il sito non è riuscito a leggere i file
 * salvati non dice che manca: non lo sa. Null = il file c'è.
 */
export function avvisoRmpp(file: "C'È" | "MANCA" | "NON_LETTO", mese: string): { riga: string; domanda: string } | null {
  if (file === "C'È") return null;
  const m = mese.toLowerCase();
  if (file === "NON_LETTO") return {
    riga: `Non riesco a leggere se il file RMPP di ${m} c'è: ricarica la pagina prima di salvare.`,
    domanda: `Non riesco a leggere se il file RMPP di ${m} c'è: se c'è, questo totale non lo comprende. Conviene ricaricare la pagina.\n\nSalvo lo stesso?`,
  };
  return {
    riga: `RMPP di ${m}: non caricato. Se il file esiste caricalo qui sopra, anche adesso: il totale si aggiorna da solo.`,
    domanda: `Manca il file RMPP di ${m}: il totale non comprende i pedaggi non pagati.\n\nSalvo senza?`,
  };
}
