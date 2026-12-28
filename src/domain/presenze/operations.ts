/**
 * Il ruolo Operations (richiesta n. 10 del sito, 21/12/2026): un operation supervisor entra nel sito solo per i tracking
 * delle sue station. Qui le regole, senza database: quali pagine apre, quali file e quali richieste sono suoi.
 * Prompt: docs/presenze-kit/PROMPT_operations_e_sigle.md
 */
import { STATIONS, type Station } from "./regole";

/** Pagina d'ingresso di un operations. */
export const CASA_OPERATIONS = "/presenze/archivio";
/** Il controllo di fine mese con Zucchetti, visto da un operations (titolare 22/12/2026). */
export const PAGINA_ZUCCHETTI = "/presenze/fine-mese";
/** Dove manda le richieste di modifica (senza assistente). */
export const PAGINA_SEGNALA = "/segnala";

/** Percorsi aperti a un operations: le tre pagine delle presenze, le loro chiamate, le richieste di modifica, il proprio account. */
const APERTI = ["/presenze/archivio", "/presenze/verifica", PAGINA_ZUCCHETTI, "/api/presenze/condivisi", "/api/presenze/csv-amazon", PAGINA_SEGNALA, "/api/segnala", "/account", "/api/errore-client", "/api/uso"];
export const soloOperations = (percorso: string) => APERTI.some((p) => percorso === p || percorso.startsWith(`${p}/`));

/** Le station scritte nella scheda dell'utente, ripulite: solo le nostre 7, senza doppioni, in ordine. */
export function stationsOperations(stazioni: readonly string[] | null | undefined): Station[] {
  const mie = new Set((stazioni ?? []).map((s) => s.trim().toUpperCase()));
  return STATIONS.filter((s) => mie.has(s));
}

/**
 * Cosa può toccare un utente nelle presenze. `tutte` = l'ufficio (tutte le station, tutti i file);
 * altrimenti solo i tracking delle station elencate.
 */
export type AccessoPresenze = { tutte: true } | { tutte: false; stations: Station[] };

/** I tipi di file che un operations carica e legge: i tracking e, dal 22/12/2026, gli export Zucchetti (controllo di fine mese). */
export const KIND_OPERATIONS = ["TRACKING", "ZUCCHETTI"];

/** Un file dell'archivio condiviso è di un operations solo se è un tracking o un export Zucchetti di una sua station. */
export const fileDiOperations = (f: { kind: string; station?: string | null }, stations: readonly string[]) =>
  KIND_OPERATIONS.includes(f.kind) && !!f.station && stations.includes(f.station);

/** La station dentro la chiave di una richiesta («2026-12|DER1|…»). */
export const stationDiChiave = (chiave: string) => chiave.split("|")[1] ?? "";

/**
 * Le richieste trovate dalla verifica di un operations che il sito accetta.
 * - Solo quelle delle sue station.
 * - «In rotta su Amazon ma non nel tracking» (tipo A) dipende dai tracking delle altre station, che lui non ha: una
 *   persona in prestito da un'altra station sembrerebbe un errore. Quindi una riga A non nasce mai dalla sua verifica:
 *   passa solo se l'ufficio l'ha già salvata. (Se invece il suo controllo non la trova più, sparisce: senza gli altri
 *   tracking il suo elenco è più largo di quello dell'ufficio, mai più stretto.)
 */
export function trovateDiOperations<T extends { chiave: string; station: string; tipo: string }>(trovate: T[], stations: readonly string[], giaSalvate: ReadonlySet<string>): T[] {
  return trovate.filter((t) => stations.includes(t.station) && stationDiChiave(t.chiave) === t.station && (t.tipo !== "A" || giaSalvate.has(t.chiave)));
}

/** Le station «figlie» stanno con la madre: i driver di DVN1 vanno a DVN5 e DVN6, quelli di DLZ2 a DLZ3. */
const MADRE: Record<string, string> = { DVN5: "DVN1", DVN6: "DVN1", DLZ3: "DLZ2" };
export const stationMadre = (st: string) => MADRE[st] ?? st;
/** I codici Amazon delle station di un operations, figlie comprese. */
export const codiciOperations = (stations: readonly string[]) => [...stations, ...Object.keys(MADRE).filter((f) => stations.includes(MADRE[f]))];

/**
 * I pacchi di Amazon che arrivano al browser di un operations: le sue station per intero (figlie comprese); delle altre
 * solo le righe delle persone che hanno lavorato anche nelle sue (`suoi` = i loro codici driver). Servono a riconoscere un
 * prestito; le persone che con le sue station non c'entrano non arrivano proprio.
 */
export function pacchiPerOperations<T extends { station: string; driverId: string }>(righe: T[], stations: readonly string[], suoi: ReadonlySet<string>): T[] {
  return righe.filter((r) => stations.includes(stationMadre(r.station)) || suoi.has(r.driverId));
}

/** Gli stati di una richiesta, detti a chi il file lo corregge (per l'ufficio restano quelli di sempre). */
export const STATO_PER_OPERATIONS: Record<string, string> = { DA_FARE: "Da correggere", RICHIESTA: "Ci sto lavorando", OK: "Corretto o va bene così", RISOLTA: "Sparito da solo" };

/**
 * Un tracking nuovo prende il posto di quelli della stessa station, dello stesso tipo e degli stessi mesi, chiunque li
 * avesse caricati e comunque si chiamassero (richiesta n. 10, punto 4).
 */
export const stessoPeriodo = (a: readonly string[], b: readonly string[]) => a.length === b.length && [...a].sort().join() === [...b].sort().join();
