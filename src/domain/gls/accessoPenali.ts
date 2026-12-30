/**
 * Chi segue GLS (titolare 28/12/2026): vede solo la parte di GLS e carica i file del controllo di ogni giorno. Due ruoli:
 * - `GLS_PENALI`: KPI, autisti, penali. **Niente costi, e la telematica non si nomina mai** («senza citare mai la telematica»).
 * - `GLS_COMPLETO`: in più i costi di GLS (`gls.costi`) e la telematica nella pagina di un autista (`gls.telematica`).
 * Qui le regole, senza database: quali pagine si aprono. Come per gli operations, il blocco è sul server (`requireUser`) e non nel
 * menu, e i permessi sono suoi: nessuna azione dell'ufficio risponde a questi ruoli.
 */

/** Pagina d'ingresso. */
export const CASA_PENALI = "/gls/cruscotto";
/** La pagina delle istruzioni e il corso che spiegano le penali: gli unici che aprono. */
export const ISTRUZIONI_PENALI = "/vademecum/21-penali-gls";
export const CORSO_PENALI = "penali-gls";

/**
 * Percorsi aperti a tutti e due. Fuori apposta: `/api/gls/file` (gli originali, con nomi e indirizzi dei destinatari: solo il titolare),
 * il costo del personale (`/costi/gls`: ci sono le paghe delle persone), le pagine della telematica (tutte le station) e il resto.
 */
const APERTI = [CASA_PENALI, "/gls/controllo", "/gls/giornata", "/gls/zone", "/gls/mattina", "/gls/file", "/giro-bettermile", "/costi/gls/mandati", "/corsi/mattina-gls", `/corsi/${CORSO_PENALI}`, ISTRUZIONI_PENALI, "/segnala", "/account",
  "/api/gls/cruscotto", "/api/gls/mattina", "/api/gls/penali", "/api/corsi/mattina-gls", "/api/segnala", "/api/errore-client", "/api/uso"];
/** Solo per chi vede anche i costi: le due pagine mostrano sempre e solo GLS a chi ha questo ruolo. */
const APERTI_COSTI = ["/gls/pacco", "/conto-economico/rotta"];
/**
 * La proposta di tariffa (titolare 30/12/2026): solo questa pagina e il suo Excel, solo a chi vede i costi **ed** è in AppConfig
 * `gls.tariffa.utenti`. Gli altri file e gli appunti della trattativa restano del titolare. Il ruolo da solo non basta: lo decide `requireUser`.
 */
export const PAGINA_PROPOSTA = "/gls/tariffa/proposta";
export const CHI_VEDE_PROPOSTA = "gls.tariffa.utenti";
/** La chat dell'assistente c'è, ma solo sulla proposta (`strumentiTariffa`): `/api/assistente/azione`, che cambia i dati, resta chiusa. */
export const soloProposta = (percorso: string) => [PAGINA_PROPOSTA, `/api${PAGINA_PROPOSTA}`, "/api/assistente"].includes(percorso);
/** Malattie e infortuni (titolare 30/12/2026): solo questa pagina, solo GLS e senza nomi. I certificati e l'Excel, che hanno i nomi, restano del titolare. */
export const PAGINA_ASSENZE = "/personale-assenze";
const dentro = (elenco: readonly string[], percorso: string) => elenco.some((p) => percorso === p || percorso.startsWith(`${p}/`));
export const soloPenaliGls = (percorso: string, role: string = "GLS_PENALI") => dentro(APERTI, percorso) || (role === "GLS_COMPLETO" && (dentro(APERTI_COSTI, percorso) || percorso === PAGINA_ASSENZE));
