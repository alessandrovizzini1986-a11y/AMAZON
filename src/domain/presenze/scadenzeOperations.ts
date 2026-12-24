/**
 * Le scadenze degli operations per caricare i tracking (titolare 22/12/2026): il terzo lunedì di ogni mese e il primo del
 * mese dopo. Il sito le ricorda tre giorni prima (per il terzo lunedì è il venerdì) e il giorno stesso, sul sito e sul
 * telefono. Qui le regole, senza database: quali giorni, quali parole.
 */

export type Scadenza = {
  /** META = terzo lunedì del mese (tracking aggiornati); FINE = il primo del mese dopo (mese chiuso, con Zucchetti) */
  tipo: "META" | "FINE";
  /** il giorno della scadenza (AAAA-MM-GG) */
  giorno: string;
  /** il mese dei tracking da caricare (AAAA-MM) */
  mese: string;
};
export type Promemoria = { scadenza: Scadenza; quando: "PRIMA" | "OGGI" };

/** Quanti giorni prima arriva il primo promemoria. */
export const GIORNI_PRIMA = 3;

const iso = (d: Date) => d.toISOString().slice(0, 10);
const giorno = (s: string) => new Date(`${s}T00:00:00Z`);
const piu = (s: string, n: number) => { const d = giorno(s); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
const mm = (anno: number, mese: number) => `${anno}-${String(mese).padStart(2, "0")}`;

/** Il terzo lunedì di un mese (mese da 1 a 12). */
export function terzoLunedi(anno: number, mese: number): string {
  const primo = new Date(Date.UTC(anno, mese - 1, 1));
  const alLunedi = (8 - primo.getUTCDay()) % 7; // giorni dal primo del mese al primo lunedì
  return iso(new Date(Date.UTC(anno, mese - 1, 1 + alLunedi + 14)));
}

/** Il primo mese in cui il sito sa se la stima di metà mese è stata fatta: prima nessuno lo scriveva, e non si dice «da fare» per un lavoro forse già fatto. */
export const PRIMO_MESE_META = "2027-01";
/**
 * La stima di metà mese dell'ufficio, quando è il momento: dal venerdì prima del terzo lunedì alla fine del mese. `finoA` = la
 * domenica prima di quel lunedì, il giorno a cui devono arrivare la verifica e la stima. Negli altri giorni null.
 */
export function metaMeseAperta(oggi: string): { mese: string; lunedi: string; finoA: string } | null {
  const mese = oggi.slice(0, 7), lunedi = terzoLunedi(Number(mese.slice(0, 4)), Number(mese.slice(5, 7)));
  return mese >= PRIMO_MESE_META && oggi >= piu(lunedi, -GIORNI_PRIMA) ? { mese, lunedi, finoA: piu(lunedi, -1) } : null;
}

/** Le due scadenze che riguardano i tracking di un mese: il suo terzo lunedì e il primo del mese dopo. */
export function scadenzeDelMese(mese: string): Scadenza[] {
  const [a, m] = mese.split("-").map(Number);
  const dopo = m === 12 ? mm(a + 1, 1) : mm(a, m + 1);
  return [{ tipo: "META", giorno: terzoLunedi(a, m), mese }, { tipo: "FINE", giorno: `${dopo}-01`, mese }];
}

/** Le prossime scadenze da oggi in avanti (oggi compreso), in ordine. */
export function prossimeScadenze(oggi: string, quante = 2): Scadenza[] {
  const [a, m] = oggi.slice(0, 7).split("-").map(Number);
  const prima = m === 1 ? mm(a - 1, 12) : mm(a, m - 1), dopo = m === 12 ? mm(a + 1, 1) : mm(a, m + 1);
  return [prima, mm(a, m), dopo].flatMap(scadenzeDelMese).filter((s) => s.giorno >= oggi).sort((x, y) => x.giorno.localeCompare(y.giorno)).slice(0, quante);
}

/** I promemoria da mandare oggi: tre giorni prima di una scadenza e il giorno stesso. Negli altri giorni niente. */
export function promemoriaDi(oggi: string): Promemoria[] {
  return prossimeScadenze(oggi, 4).flatMap((scadenza): Promemoria[] =>
    scadenza.giorno === oggi ? [{ scadenza, quando: "OGGI" }] : piu(oggi, GIORNI_PRIMA) === scadenza.giorno ? [{ scadenza, quando: "PRIMA" }] : []);
}

const GIORNI = ["domenica", "lunedì", "martedì", "mercoledì", "giovedì", "venerdì", "sabato"];
const MESI = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];
export const nomeDelMese = (mese: string) => MESI[Number(mese.slice(5, 7)) - 1];
/** «lunedì 18 gennaio», «venerdì 1° gennaio». */
export function giornoScritto(s: string): string {
  const d = giorno(s), n = d.getUTCDate();
  return `${GIORNI[d.getUTCDay()]} ${n === 1 ? "1°" : n} ${MESI[d.getUTCMonth()]}`;
}
const elenco = (xs: readonly string[]) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} e ${xs[xs.length - 1]}`);
const ggmm = (s: string) => `${s.slice(8, 10)}/${s.slice(5, 7)}`;

/** I file che servono per una scadenza: i due tracking di ogni station e, a fine mese, anche l'export Zucchetti. */
export type FileAtteso = { station: string; cosa: "SIC" | "STD" | "ZUCCHETTI" };
export const NOME_FILE: Record<FileAtteso["cosa"], string> = { SIC: "tracking dei dipendenti", STD: "tracking dei somministrati", ZUCCHETTI: "export Zucchetti" };
export function fileAttesi(s: Scadenza, stations: readonly string[]): FileAtteso[] {
  const cose: FileAtteso["cosa"][] = s.tipo === "FINE" ? ["SIC", "STD", "ZUCCHETTI"] : ["SIC", "STD"];
  return stations.flatMap((station) => cose.map((cosa) => ({ station, cosa })));
}
/** Quali mancano, dato quello che c'è sul sito per quel mese. */
export function fileMancanti(s: Scadenza, stations: readonly string[], sulSito: readonly FileAtteso[]): FileAtteso[] {
  const ci = new Set(sulSito.map((f) => `${f.station}|${f.cosa}`));
  return fileAttesi(s, stations).filter((f) => !ci.has(`${f.station}|${f.cosa}`));
}

/**
 * Quello che manca per una scadenza e che la pagina non ha già detto sopra (`detti`: i file mancanti del mese scelto). L'export
 * Zucchetti manca solo quando il mese è finito: prima serve «a fine mese», come nelle schede della pagina.
 */
export function mancaPerScadenza(s: Scadenza, stations: readonly string[], sulSito: readonly FileAtteso[], detti: { mese: string; file: readonly FileAtteso[] }, oggi: string): FileAtteso[] {
  const gia = new Set(detti.mese === s.mese ? detti.file.map((f) => `${f.station}|${f.cosa}`) : []);
  return fileMancanti(s, stations, sulSito).filter((f) => !gia.has(`${f.station}|${f.cosa}`) && (f.cosa !== "ZUCCHETTI" || s.mese < oggi.slice(0, 7)));
}

/** Cosa va fatto entro una scadenza, in una frase (la stessa nella pagina e negli avvisi). */
export function cosaServe(s: Scadenza, stations: readonly string[]): string {
  const di = stations.length ? ` di ${elenco(stations)}` : "";
  return s.tipo === "META"
    ? `i tracking di ${nomeDelMese(s.mese)} aggiornati${di}, dipendenti e somministrati, e la verifica fatta`
    : `i tracking completi di ${nomeDelMese(s.mese)}${di}, gli export Zucchetti, la verifica e il controllo con Zucchetti`;
}

/**
 * L'avviso da mandare a un operations: titolo (uno per scadenza e momento: serve anche a non mandarlo due volte), testo
 * con quello che sul sito manca ancora per le sue station, e dove porta.
 */
export function testoPromemoria(p: Promemoria, stations: readonly string[], mancano: readonly FileAtteso[], ultimoCaricamento: string | null): { titolo: string; testo: string; href: string; tag: string } {
  const { scadenza: s, quando } = p, il = giornoScritto(s.giorno);
  const cosa = s.tipo === "META" ? "il caricamento dei tracking" : `la chiusura dei tracking di ${nomeDelMese(s.mese)}`;
  const titolo = quando === "OGGI" ? `Scade oggi ${cosa} (${il})` : `Tra ${GIORNI_PRIMA} giorni scade ${cosa}: ${il}`;
  const entro = quando === "OGGI" ? "Entro oggi" : `Entro ${il}`;
  const stato = mancano.length
    ? `Sul sito manca ancora: ${mancano.map((f) => `${f.station} ${NOME_FILE[f.cosa]}`).join(", ")}.`
    : `Sul sito i file ci sono già tutti${ultimoCaricamento ? ` (l'ultimo caricato il ${ggmm(ultimoCaricamento)})` : ""}: se li hai aggiornati dopo, ricaricali.`;
  return { titolo, testo: `${entro} servono ${cosaServe(s, stations)}. ${stato}`, href: `/presenze/archivio?mese=${s.mese}`, tag: `scadenza-${s.tipo}-${s.giorno}` };
}
