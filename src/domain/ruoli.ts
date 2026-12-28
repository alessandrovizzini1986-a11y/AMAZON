/** Il nome di ogni ruolo, uguale in tutto il sito (guscio, Account, Utenti). */
export const NOME_RUOLO: Record<string, string> = {
  ADMIN: "Fleet Manager",
  RESP_MEZZI: "Responsabile Mezzi",
  DRIVER: "Driver",
  CONTROLLO: "Controllo presenze",
  STAGISTA: "Stagista",
  COMPLIANCE: "Compliance",
  OPERATIONS: "Operations",
  GLS_PENALI: "GLS",
  GLS_COMPLETO: "GLS, con costi e telematica",
};

/** Chi segue GLS (titolare 28/12/2026): lo stesso accesso, uno senza e uno con costi e telematica. */
export const eRuoloGls = (role: string): boolean => role === "GLS_PENALI" || role === "GLS_COMPLETO";

/**
 * I ruoli che aprono solo le poche pagine di un elenco (`soloOperations`, `soloPenaliGls`): niente assistente, ricerca, voci nascoste
 * né archivio generale dei file. Un ruolo nuovo di questo tipo va aggiunto qui.
 */
export const ruoloChiuso = (role: string): boolean => role === "OPERATIONS" || eRuoloGls(role);
