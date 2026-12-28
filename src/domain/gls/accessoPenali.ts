/**
 * Il ruolo «Penali GLS» (titolare 28/12/2026): chi segue le penali di GLS vede solo quella parte del sito e carica i file che servono
 * al controllo di ogni giorno. Qui le regole, senza database: quali pagine apre. Come per gli operations, il blocco è sul server
 * (`requireUser`) e non nel menu, e il ruolo ha un permesso suo (`gls.penali`): nessuna azione dell'ufficio gli risponde.
 */

/** Pagina d'ingresso. */
export const CASA_PENALI = "/gls/mattina";
/** La pagina delle istruzioni e il corso che spiegano le penali: gli unici che apre. */
export const ISTRUZIONI_PENALI = "/vademecum/21-penali-gls";
export const CORSO_PENALI = "penali-gls";

/**
 * Percorsi aperti. Fuori apposta: `/api/gls/file` (gli originali, con nomi e indirizzi dei destinatari: solo il titolare), le altre
 * pagine dei numeri di GLS (com'è andata, giornata tipo, costi, costo per pacco) e tutto il resto.
 */
const APERTI = [CASA_PENALI, "/gls/file", "/costi/gls/mandati", "/corsi/mattina-gls", `/corsi/${CORSO_PENALI}`, ISTRUZIONI_PENALI, "/segnala", "/account",
  "/api/gls/mattina", "/api/gls/penali", "/api/corsi/mattina-gls", "/api/segnala", "/api/errore-client", "/api/uso"];
export const soloPenaliGls = (percorso: string) => APERTI.some((p) => percorso === p || percorso.startsWith(`${p}/`));
