/** La risposta in testa a «Furgoni la notte a casa»: sono i numeri dei riquadri, nessun conto nuovo. */
export function fraseNotti(x: { notti: number; daVerificare: number; recidivi: number; /** c'è almeno un giorno di telematica scaricato */ letta: boolean }): string {
  if (!x.notti) return x.letta ? "Non ho trovato nessun furgone fermo la notte a casa di un lavoratore." : "Non te lo so dire: non c'è ancora nessun giorno di telematica scaricato.";
  const guardare = x.daVerificare === 0 ? "Nessuna notte da guardare" : x.daVerificare === 1 ? "Una notte da guardare" : `${x.daVerificare} notti da guardare`;
  return `${guardare}, ${x.recidivi === 0 ? "nessuno lo fa spesso" : x.recidivi === 1 ? "una persona lo fa spesso" : `${x.recidivi} persone lo fanno spesso`}.`;
}
