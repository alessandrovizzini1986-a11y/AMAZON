/** Stati del ricorso di una settimana × DS (tabella `IncentivoVerificaStato`). File a parte: lo usa anche il browser. */
export type StatoRicorso = "aperta" | "contestata" | "non_contestata" | "chiusa_ok" | "chiusa_persa";
export const STATI_RICORSO: Record<StatoRicorso, string> = {
  aperta: "Da decidere", contestata: "Contestata ad Amazon", non_contestata: "Non contestata (scelta)", chiusa_ok: "Chiusa: recuperato", chiusa_persa: "Chiusa: non recuperato",
};

/** «DER1 ND» come si dice: «DER1 Next». La chiave resta quella delle regole e dell'Excel. */
export const nomeLinea = (chiave: string): string => chiave.replace(/\bND$/, "Next").replace(/\bSD$/, "Same day");
