/** Il nome di ogni ruolo, uguale in tutto il sito (guscio, Account, Utenti). */
export const NOME_RUOLO: Record<string, string> = {
  ADMIN: "Fleet Manager",
  RESP_MEZZI: "Responsabile Mezzi",
  DRIVER: "Driver",
  CONTROLLO: "Controllo presenze",
  STAGISTA: "Stagista",
  COMPLIANCE: "Compliance",
  OPERATIONS: "Operations",
  GLS_PENALI: "Penali GLS",
};

/**
 * I ruoli che aprono solo le poche pagine di un elenco (`soloOperations`, `soloPenaliGls`): niente assistente, ricerca, voci nascoste
 * né archivio generale dei file. Un ruolo nuovo di questo tipo va aggiunto qui.
 */
export const ruoloChiuso = (role: string): boolean => role === "OPERATIONS" || role === "GLS_PENALI";
