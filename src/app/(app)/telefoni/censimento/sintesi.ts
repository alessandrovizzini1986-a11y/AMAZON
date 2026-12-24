/**
 * I passi del censimento con lo stato che il sito può sapere (ordine del sito, 23/12/2026). Nessun conto nuovo: sono i numeri
 * di `quadroCensimento`. Chi compila in ogni station e se il file è su SharePoint il sito non lo sa: per quei passi non c'è
 * uno stato, e la pagina non mette nessuna spunta.
 */
export type PassiCensimento = {
  /** ultimo file ricaricato in questo giro (null = in questo giro nessuno) */
  caricatoIl: string | null;
  schede: { complete: number; tutte: number; finite: boolean };
  /** SIM che paghiamo e che nessuno rivendica: null finché non ci sono risposte (sarebbero tutte le SIM, non è un numero vero) */
  senzaPadrone: number | null;
  /** il numero può ancora scendere: ci sono schede da compilare */
  provvisorio: boolean;
};

export function passiCensimento(q: { ultimo: string | null; giro: { soglia: string | null }; schede: { numeri: number; compilati: number }[]; candidate: unknown[] }): PassiCensimento {
  const complete = q.schede.filter((s) => s.compilati === s.numeri).length, tutte = q.schede.length;
  const finite = tutte > 0 && complete === tutte;
  // un file del giro di prima non vale per questo giro (stessa regola di `quadroCensimento`)
  const caricatoIl = q.ultimo && (!q.giro.soglia || q.ultimo.slice(0, 10) >= q.giro.soglia) ? q.ultimo : null;
  // i numeri già cessati risultano «compilati» anche in un giro appena cominciato: da soli non sono risposte
  const risposte = caricatoIl !== null && q.schede.some((s) => s.compilati > 0);
  return { caricatoIl, schede: { complete, tutte, finite }, senzaPadrone: risposte ? q.candidate.length : null, provvisorio: risposte && !finite };
}
