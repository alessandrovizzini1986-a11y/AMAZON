/**
 * Tabelle lunghe (titolare 18/12/2026: prima la sintesi, poi «esplodere tutto quello che si vuole»): una tabella con più di
 * RIGHE_SOGLIA righe mostra le prime RIGHE_VISIBILI e un pulsante «Mostra tutte le N righe». La riga dei totali resta sempre
 * in vista. Lo fa `components/TabelleMobile` su tutte le tabelle del sito; `data-tabella-intera` sulla tabella la lascia intera.
 */
export const RIGHE_SOGLIA = 20, RIGHE_VISIBILI = 10;
export const daAccorciare = (righe: number) => righe > RIGHE_SOGLIA;
/** La prima cella di una riga di totale («Totale», «TOTALE Amazon», «La più alta»…). */
export const eRigaTotale = (primaCella: string) => /^\s*(total[ei]\b|la più|il più|in tutto\b)/i.test(primaCella);
export const etichettaComando = (righe: number, aperta: boolean) => (aperta ? `Mostra solo le prime ${RIGHE_VISIBILI}` : `Mostra tutte le ${righe.toLocaleString("it-IT", { useGrouping: "always" })} righe`);
