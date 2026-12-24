/**
 * I file che GLS E3 dà ogni giorno e la pagina che li riceve (docs/gls/SPECIFICA.md, punti 2, 3 e 4). Qui le regole pure:
 * i tipi, il nome che un file di solito ha, cosa manca giorno per giorno, e le frasi che il sito dice a chi carica.
 * Chi carica può non sapere che cosa serve: il sito lo dice con il nome del file già scritto con la data giusta.
 * **Un file si riconosce dal contenuto, mai dal nome**: nel 2026 un file su otto ha un nome senza data, e undici hanno nel
 * nome una data diversa da quella che c'è dentro. La data buona è sempre quella dentro il file.
 */

export const TIPI_FILE = ["MANDATO", "CONSEGNE", "RITIRI_ORARIO", "RITIRI_PANNELLO", "LOG_GIORNALIERO", "REPORT_GIORNALIERO", "FORECAST_GLS"] as const;
export type TipoFile = (typeof TIPI_FILE)[number];
/** Le sei caselle di ogni giorno (il forecast ha una riga a parte: arriva quando GLS lo manda). */
export const CASELLE = ["MANDATO", "CONSEGNE", "RITIRI_ORARIO", "RITIRI_PANNELLO", "LOG_GIORNALIERO", "REPORT_GIORNALIERO"] as const;
export type Casella = (typeof CASELLE)[number];

export const NOME_TIPO: Record<TipoFile, string> = {
  MANDATO: "Mandato", CONSEGNE: "Consegne", RITIRI_ORARIO: "Ritiri con l'orario", RITIRI_PANNELLO: "Pannello dei ritiri",
  LOG_GIORNALIERO: "Log giornaliero", REPORT_GIORNALIERO: "Report giornaliero", FORECAST_GLS: "Forecast di GLS",
};
export const SIGLA_TIPO: Record<Casella, string> = { MANDATO: "Mandato", CONSEGNE: "Consegne", RITIRI_ORARIO: "Ritiri orario", RITIRI_PANNELLO: "Ritiri pannello", LOG_GIORNALIERO: "Log", REPORT_GIORNALIERO: "Report" };
/** Come si riconosce il file aprendolo: serve a chi lo deve cercare o stampare. */
export const COSA_E: Record<TipoFile, string> = {
  MANDATO: "è il file di testo «MANDATO DI PAGAMENTO» di GLS",
  CONSEGNE: "è la stampa «Stampa PDX Autista»",
  RITIRI_ORARIO: "è la stampa «Stampa Ritiri del Giorno» di tutti i ritiri",
  RITIRI_PANNELLO: "è la stampa «Stampa Pannello di Gestione»",
  LOG_GIORNALIERO: "è il file Excel del deposito con il foglio LOG_GIORNALIERO, con la riga di quel giorno compilata",
  REPORT_GIORNALIERO: "è il file Excel «REPORT GIORNALIERO», con la riga di quel giorno compilata",
  FORECAST_GLS: "è il file Excel «Previsione Volumi per data prevista consegna» che manda GLS",
};

/** Ogni quanto arriva il mandato: la stessa frase in File GLS, in Mandati GLS e in Caricamenti. */
export const QUANDO_MANDATO = "GLS lo emette ogni giorno e, a fine mese, per tutto il mese";

const gma = (d: string, sep: string) => `${d.slice(8, 10)}${sep}${d.slice(5, 7)}${sep}${d.slice(2, 4)}`;
/** Il nome che il file di quel giorno di solito ha (log e report sono un file solo, che cresce). */
export function nomeAtteso(tipo: TipoFile, giorno: string): string {
  switch (tipo) {
    case "MANDATO": return `E3_A_${gma(giorno, "")}.txt`;
    case "CONSEGNE": return `consegne ${gma(giorno, ".")}.txt`;
    case "RITIRI_ORARIO": return `ritiri orario ${gma(giorno, ".")}.txt`;
    case "RITIRI_PANNELLO": return `ritiri pannello ${gma(giorno, ".")}.txt`;
    case "LOG_GIORNALIERO": return "GLS_Log_Giornaliero.xlsx";
    case "REPORT_GIORNALIERO": return "REPORT GIORNALIERO.xlsx";
    case "FORECAST_GLS": return "il file del forecast di GLS";
  }
}

const esiste = (a: number, m: number, g: number) => { const d = new Date(Date.UTC(a, m - 1, g)); return d.getUTCFullYear() === a && d.getUTCMonth() === m - 1 && d.getUTCDate() === g; };
/** La data scritta nel nome del file («consegne 06.03.26.txt», «E3_AL_301126.txt»), o null se il nome non ne ha una intera. */
export function dataDelNome(nome: string): string | null {
  const senza = nome.replace(/\.[a-z0-9]{2,5}$/i, "");
  const m = /(?:^|[^0-9])(\d{2})[.\-_ ](\d{2})[.\-_ ](\d{2}|\d{4})(?:[^0-9]|$)/.exec(senza) ?? /(?:^|[^0-9])(\d{2})(\d{2})(\d{2})(?:[^0-9]|$)/.exec(senza);
  if (!m) return null;
  const g = Number(m[1]), me = Number(m[2]), a = m[3].length === 4 ? Number(m[3]) : 2000 + Number(m[3]);
  return esiste(a, me, g) ? `${a}-${m[2]}-${m[1]}` : null;
}
const corta = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
export const lunga = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;
/** Se il nome dice un giorno e dentro ce n'è un altro, la frase che lo dice (vale il contenuto). Solo per i file di un giorno. */
export function fraseNomeDiverso(nome: string, giorno: string | null): string | null {
  const n = dataDelNome(nome);
  return n && giorno && n !== giorno ? `Il nome dice ${corta(n)}, dentro c'è il ${corta(giorno)}: caricato come ${corta(giorno)}.` : null;
}

const giornoSettimana = (d: string) => new Date(`${d}T12:00:00Z`).getUTCDay();
/**
 * I giorni di un mese per cui i file sono attesi: da lunedì a venerdì fino a ieri, senza i festivi, più i sabati (e i
 * festivi) in cui c'è almeno un file. `conFile`: i giorni che hanno già qualcosa di caricato.
 */
export function giorniAttesi(mese: string, oggi: string, conFile: ReadonlySet<string>, festivi: ReadonlySet<string>): string[] {
  const [a, m] = mese.split("-").map(Number), fine = new Date(Date.UTC(a, m, 0)).getUTCDate(), out: string[] = [];
  for (let g = 1; g <= fine; g++) {
    const d = `${mese}-${String(g).padStart(2, "0")}`;
    if (d >= oggi) break;
    const gs = giornoSettimana(d), feriale = gs >= 1 && gs <= 5 && !festivi.has(d);
    if (feriale || conFile.has(d)) out.push(d);
  }
  return out;
}

/** Gli ultimi giorni attesi fino a ieri, anche a cavallo di due mesi: servono a dire cosa manca del lavoro di tutti i giorni. */
export function ultimiGiorniAttesi(oggi: string, conFile: ReadonlySet<string>, festivi: ReadonlySet<string>, quanti = 7): string[] {
  const [a, m] = oggi.split("-").map(Number), prima = m === 1 ? `${a - 1}-12` : `${a}-${String(m - 1).padStart(2, "0")}`;
  return [prima, oggi.slice(0, 7)].flatMap((mese) => giorniAttesi(mese, oggi, conFile, festivi)).slice(-quanti);
}

/**
 * Entro quando un file di GLS deve esserci (titolare 24/12/2026): tre giorni lavorativi, da lunedì a sabato senza i festivi,
 * per il mandato e per i file del giorno. Si contano solo i giorni dal 1° dicembre 2026: lo storico caricato a pezzi non è un
 * dato che manca.
 */
export const GIORNI_LAVORATIVI_GLS = 3;
export const DA_QUANDO_GLS = "2026-12-01";
const giornoPiu = (d: string, n: number) => new Date(Date.parse(`${d}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
function spostaLavorativi(giorno: string, verso: 1 | -1, festivi: ReadonlySet<string>): string {
  let d = giorno;
  for (let k = 0; k < GIORNI_LAVORATIVI_GLS;) { d = giornoPiu(d, verso); if (giornoSettimana(d) !== 0 && !festivi.has(d)) k++; }
  return d;
}
/** L'ultimo giorno di cui oggi i file devono già esserci. */
export const dovutoFinoGls = (oggi: string, festivi: ReadonlySet<string>) => spostaLavorativi(oggi, -1, festivi);
/** Il giorno in cui i file di `giorno` devono esserci. */
export const dovutoIlGls = (giorno: string, festivi: ReadonlySet<string>) => spostaLavorativi(giorno, 1, festivi);

/**
 * Le stampe che il sabato non ci sono (titolare 23/12/2026: «sul sabato non ho il file consegne e ritiri txt»): di sabato non
 * si aspettano e non fanno un giorno incompleto. Se un sabato arrivano, si caricano e valgono come gli altri giorni.
 */
export const NON_ATTESI_IL_SABATO: readonly Casella[] = ["CONSEGNE", "RITIRI_ORARIO", "RITIRI_PANNELLO"];
export const eSabato = (giorno: string) => giornoSettimana(giorno) === 6;
/** La chiave di un file segnato «non c'è»: giorno e casella. */
export const chiaveAssente = (giorno: string, tipo: string) => `${giorno}|${tipo}`;

export type GiornoFile = {
  giorno: string; ha: Record<Casella, boolean>;
  /** manca davvero: non c'è, è atteso e nessuno ha detto che non esiste */
  manca: Casella[];
  /** segnato a mano «non c'è» (e il file non è arrivato) */
  nonCe: Casella[];
  /** non atteso quel giorno (le stampe del sabato) */
  nonPrevisti: Casella[];
};
/**
 * Per ogni giorno atteso, le sei caselle: c'è, manca, è stato segnato «non c'è», o quel giorno non è previsto.
 * `assenti` = le chiavi (`chiaveAssente`) dei file segnati a mano. Un file che c'è vince sempre: la segnatura non conta più.
 */
export function caselleDeiGiorni(giorni: readonly string[], presenti: Record<Casella, ReadonlySet<string>>, assenti: ReadonlySet<string> = new Set()): GiornoFile[] {
  return giorni.map((giorno) => {
    const ha = Object.fromEntries(CASELLE.map((c) => [c, presenti[c].has(giorno)])) as Record<Casella, boolean>;
    const senza = CASELLE.filter((c) => !ha[c]), sabato = eSabato(giorno);
    const nonCe = senza.filter((c) => assenti.has(chiaveAssente(giorno, c)));
    const nonPrevisti = senza.filter((c) => sabato && NON_ATTESI_IL_SABATO.includes(c) && !nonCe.includes(c));
    return { giorno, ha, manca: senza.filter((c) => !nonCe.includes(c) && !nonPrevisti.includes(c)), nonCe, nonPrevisti };
  });
}
/** Cosa non va in una segnatura «non c'è»: null se si può salvare. */
export function erroreAssente(giorno: string, tipi: readonly string[], oggi: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(giorno) || Number.isNaN(Date.parse(`${giorno}T00:00:00Z`))) return "Il giorno non è scritto bene.";
  if (giorno >= oggi) return "Si può segnare solo un giorno già passato: oggi il file può ancora arrivare.";
  if (!tipi.length) return "Non c'è niente da segnare.";
  if (tipi.some((t) => !(CASELLE as readonly string[]).includes(t))) return "Non conosco questo tipo di file.";
  return null;
}
/** «Manca consegne 23.12.26.txt: è la stampa "Stampa PDX Autista" del 23/12/2026.» */
export const fraseManca = (tipo: Casella, giorno: string) => ({ nome: nomeAtteso(tipo, giorno), cosa: `${COSA_E[tipo]}${tipo === "LOG_GIORNALIERO" || tipo === "REPORT_GIORNALIERO" ? "" : ` del ${lunga(giorno)}`}` });

/** Com'è andato un file: quello che il sito risponde a chi l'ha caricato. */
export type EsitoFile =
  | "CARICATO" // riconosciuto, letto, salvato
  | "SOSTITUITO" // c'era già un file diverso per lo stesso giorno: vale quello nuovo, il vecchio resta in archivio
  | "GIA_CARICATO" // lo stesso identico file c'è già
  | "DA_VERIFICARE" // letto, ma un controllo non torna: in archivio, fuori dai numeri finché il titolare non conferma
  | "STAMPA_SBAGLIATA" // la stampa dei ritiri di un solo autista o di una sola zona
  | "NON_CONSERVATO" // lo Stato parco: ha i PIN delle carte, il sito non lo tiene
  | "NON_RICONOSCIUTO"
  | "NON_ENTRATO"; // un mandato che non passa i suoi controlli

export type Verdetto = {
  esito: EsitoFile; nome: string; tipo: TipoFile | null;
  /** il giorno (file di un giorno) o il periodo coperto */
  dal: string | null; al: string | null; giorni: number; righe: number;
  /** le frasi per chi carica, la prima è la più importante */
  frasi: string[];
};

export const FRASE_STAMPA_SBAGLIATA = "Questa è la stampa dei ritiri di un solo autista o di una sola zona. Serve quella di tutti i ritiri del giorno.";
export const FRASE_NON_RICONOSCIUTO = `Non è un file GLS che conosco. Accetto: ${TIPI_FILE.map((t) => NOME_TIPO[t].toLowerCase()).join(", ")}.`;
export const FRASE_STATO_PARCO = "È lo «Stato parco»: ha dentro i PIN delle carte carburante, quindi non lo conservo. Il tipo di ogni mezzo si scrive nella scheda del mezzo.";

/** Il periodo in parole: «del 22/12/2026» o «dal 17/03/2026 al 22/12/2026». */
export const periodoScritto = (dal: string | null, al: string | null) => (!dal ? "" : !al || al === dal ? `del ${lunga(dal)}` : `dal ${lunga(dal)} al ${lunga(al)}`);

/** Un file nuovo prende il posto di quelli dello stesso tipo? Log e report crescono: l'ultimo vale per tutti i suoi giorni. */
export const eCumulativo = (tipo: TipoFile) => tipo === "LOG_GIORNALIERO" || tipo === "REPORT_GIORNALIERO";
/** I tipi di un solo giorno: un file valido per giorno, quello nuovo sostituisce il vecchio. */
export const eDiUnGiorno = (tipo: TipoFile) => tipo === "CONSEGNE" || tipo === "RITIRI_ORARIO" || tipo === "RITIRI_PANNELLO";

/** Fino a che giorno arriva il forecast, e quanti giorni feriali da oggi in poi non ce l'hanno nei prossimi 14 giorni. */
export function coperturaForecast(giorni: readonly string[], oggi: string): { finoAl: string | null; coperto: boolean } {
  const ultimo = giorni.reduce((m, d) => (d > m ? d : m), "");
  return { finoAl: ultimo || null, coperto: !!ultimo && ultimo >= oggi };
}
