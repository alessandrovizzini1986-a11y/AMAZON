/**
 * La risposta in testa alla Verifica tracking: quante righe del mese sono ancora aperte. Regola pura, dalle righe salvate che
 * la pagina legge già all'apertura. Con zero righe non si dice che la verifica «non è stata fatta»: il sito non lo sa (una
 * verifica senza errori non lascia righe).
 */
export type StatoRiga = "DA_FARE" | "RICHIESTA" | "OK" | "RISOLTA";
export type RispostaVerifica = {
  testo: string;
  /** no = c'è da chiedere o da correggere; attesa = si aspetta qualcuno; ok = tutto chiuso; vuoto = nessuna riga salvata */
  tono: "no" | "attesa" | "ok" | "vuoto";
  /** righe ancora aperte (da chiedere + chieste) */
  aperte: number;
};

export function rispostaVerifica(righe: readonly { stato: string }[], nomeMese: string, ops: boolean): RispostaVerifica {
  const conta = (s: StatoRiga) => righe.filter((r) => r.stato === s).length;
  const daFare = conta("DA_FARE"), inCorso = conta("RICHIESTA"), Mese = nomeMese.charAt(0).toUpperCase() + nomeMese.slice(1);
  const n = (q: number, uno: string, tanti: string) => `${q} ${q === 1 ? uno : tanti}`;
  if (!righe.length) return { testo: ops ? `Per ${nomeMese} non c'è nessun errore salvato.` : `Per ${nomeMese} non c'è nessuna richiesta salvata.`, tono: "vuoto", aperte: 0 };
  if (!daFare && !inCorso) return { testo: `${Mese}: niente di aperto, ${ops ? (righe.length === 1 ? "l'errore trovato è a posto" : `i ${righe.length} errori trovati sono tutti a posto`) : (righe.length === 1 ? "la richiesta è chiusa" : `le ${righe.length} richieste sono tutte chiuse`)}.`, tono: "ok", aperte: 0 };
  const attesa = ops ? n(inCorso, "a cui stai lavorando", "a cui stai lavorando") : n(inCorso, "aspetta risposta", "aspettano risposta");
  const testo = ops
    ? daFare ? `${Mese}: ${n(daFare, "errore da correggere", "errori da correggere")}${inCorso ? ` e ${attesa}` : ""}.` : `${Mese}: niente di nuovo da correggere, ${attesa}.`
    : daFare ? `${Mese}: ${n(daFare, "riga da chiedere", "righe da chiedere")} alle station${inCorso ? `, ${attesa}` : ""}.` : `${Mese}: niente da chiedere, ${n(inCorso, "riga aspetta risposta", "righe aspettano risposta")}.`;
  return { testo, tono: daFare ? "no" : "attesa", aperte: daFare + inCorso };
}
