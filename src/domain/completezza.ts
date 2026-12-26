/**
 * Registro di completezza (prompt «sito intelligente», fase 1, titolare 15/12/2026): per ogni tipo di dato, station e mese
 * il sito dice se il dato c'è, se è atteso (non ancora dovuto), se manca (scadenza passata), chi lo deve dare e quali conti
 * restano bloccati. Regole pure, senza database: le letture stanno in src/lib/completezza.ts.
 *
 * Stati (titolare: «sì ai tre stati atteso/mancante/c'è»):
 * - ok: c'è;
 * - parziale: dato a giorni, arrivato fino a un giorno ma in regola con la scadenza (le fatture del 10/12 non sono in ritardo il 15/12);
 * - utile: giallo «atteso ma utile», solo il tracking del mese in corso dal giorno 20 (serve alle stime di metà mese);
 * - atteso: grigio, non ancora dovuto;
 * - mancante: rosso, scadenza passata. È un punto cieco;
 * - prima: il sito non raccoglieva ancora questo dato (mesi prima del primo caricamento): non è un buco.
 */
import { CASELLE, DA_QUANDO_GLS, GIORNI_LAVORATIVI_GLS, NOME_TIPO, dovutoFinoGls, dovutoIlGls, type Casella, type GiornoFile } from "@/domain/gls/fileGls";
import { etichettaMese } from "@/lib/mesi";

export type StatoCella = "ok" | "parziale" | "utile" | "atteso" | "mancante" | "prima";
export type Cella = { stato: StatoCella; finoAl: string | null; scadenza: string; nota: string;
  /** manca qualcosa in mezzo, ma l'ultimo giorno dovuto c'è: il file non è indietro, ha un buco più vecchio */
  buco?: true;
  /** quando doveva arrivare il primo giorno che manca, se non si ricava dal ritardo del dato (giorni lavorativi) */
  dovutoIl?: string;
  /** file del giorno di GLS: per ogni file che manca, da che giorno, quanti giorni, e se è solo un buco più vecchio */
  perFile?: Partial<Record<Casella, { dal: string; giorni: number; buco: boolean }>> };

export type IdDominio = "presenze-sic" | "presenze-std" | "presenze-gls" | "buste-sic" | "buste-std" | "fatturato" | "portale" | "carburante" | "pedaggi" | "telematica" | "consuntivo" | "adit" | "payroll" | "harmony" | "incentivi" | "certificati" | "mandati-gls" | "file-gls" | "ore-adecco";

export type Dominio = {
  id: IdDominio; nome: string; gruppo: "Persone" | "Soldi" | "Mezzi";
  /** chi lo deve dare: solo il ruolo; il nome si scrive in configurazione (completezza.responsabili) */
  ruolo: string;
  /** i conti che restano bloccati o stimati quando il dato non c'è */
  blocca: string[];
  href: string;
  /** mese = un file per mese; giorno = dati giorno per giorno */
  tipo: "mese" | "giorno";
  /** dati a giorni: quanti giorni dopo un giorno il dato è dovuto */
  ritardo?: number;
  /** dati a mese: il giorno entro cui il mese è dovuto */
  scadenza?: (mese: string) => string;
  /** cosa vuol dire il mese della colonna per questo dato */
  mese: string;
  /** regola della scadenza in una riga, per la "i" */
  regola: string;
};

const pad = (n: number) => String(n).padStart(2, "0");
export const meseDi = (giorno: string) => giorno.slice(0, 7);
export const ultimoGiorno = (mese: string) => { const [a, m] = mese.split("-").map(Number); return `${mese}-${pad(new Date(Date.UTC(a, m, 0)).getUTCDate())}`; };
export const meseSpostato = (mese: string, n: number) => { const [a, m] = mese.split("-").map(Number); const d = new Date(Date.UTC(a, m - 1 + n, 1)); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`; };
export const giornoSpostato = (giorno: string, n: number) => { const d = new Date(`${giorno}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const giornoDel = (mese: string, g: number) => `${mese}-${pad(g)}`;
export const gm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
export const gma = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;

/**
 * I tipi di dato del registro. Scadenze decise dal titolare il 15/12/2026, tutte confermate: tracking entro il 5 del mese dopo,
 * buste entro il 27 del mese dopo, ADIT entro 5 settimane, fatture entro 7 giorni, Q8 entro il 7 del mese dopo, Telepass entro
 * la fine del mese dopo, consuntivo entro la fine del secondo mese dopo, payroll entro il 10 del secondo mese dopo, portale 3 giorni, telematica 2.
 * Il 24/12/2026 ha deciso: queste scadenze valgono in tutto il sito (anche per «è in ritardo» in Caricamenti, `statoArrivo`),
 * mandato e file del giorno di GLS entro 3 giorni lavorativi, Report ore di Adecco entro 5 settimane come l'ADIT.
 */
export const DOMINI: Dominio[] = [
  { id: "presenze-sic", nome: "Tracking dei dipendenti", gruppo: "Persone", ruolo: "Operations della station, poi Fine mese in Presenze Amazon", href: "/presenze/fine-mese", tipo: "mese",
    mese: "mese di lavoro", scadenza: (m) => giornoDel(meseSpostato(m, 1), 5), regola: "entro il 5 del mese dopo; dal 20 del mese in corso è giallo, perché serve alla stima di metà mese",
    blocca: ["stima del costo SIC del mese (Costo del personale Amazon)", "personale del mese in «Quanto ci resta» e nel Cruscotto", "saldi di ferie e permessi prima della busta"] },
  { id: "presenze-std", nome: "Tracking dei somministrati", gruppo: "Persone", ruolo: "Operations della station, poi Fine mese in Presenze Amazon", href: "/presenze/fine-mese", tipo: "mese",
    mese: "mese di lavoro", scadenza: (m) => giornoDel(meseSpostato(m, 1), 5), regola: "entro il 5 del mese dopo; dal 20 del mese in corso è giallo, perché serve alla stima di metà mese",
    blocca: ["stima del costo STD del mese (Costo del personale Amazon)", "confronto con le ore pagate da Adecco", "personale del mese in «Quanto ci resta» e nel Cruscotto"] },
  { id: "presenze-gls", nome: "Presenze GLS (Castel Maggiore)", gruppo: "Persone", ruolo: "Chi segue GLS, in Costo del personale GLS", href: "/costi/gls", tipo: "mese",
    mese: "mese di lavoro (costi GLS salvati nel mese dopo)", scadenza: (m) => giornoDel(meseSpostato(m, 1), 5), regola: "entro il 5 del mese dopo, come il tracking: c'è quando in Costo del personale GLS sono salvati i costi del mese dopo, che si fanno dalle presenze di questo",
    blocca: ["costi GLS del mese dopo", "fattura open book GLS stimata", "GLS in «Quanto ci resta»"] },
  { id: "buste-sic", nome: "Buste paga dei dipendenti", gruppo: "Persone", ruolo: "Sessione di Claude, dai PDF del titolare", href: "/personale-buste/archivio?vista=persone", tipo: "mese",
    mese: "mese della busta", scadenza: (m) => giornoDel(meseSpostato(m, 1), 27), regola: "entro il 27 del mese dopo",
    blocca: ["costo per rotta dei SIC", "controlli sulle buste", "saldi di ferie, ROL ed ex festività", "case dei lavoratori per la telematica (DER2 e GLS)"] },
  { id: "buste-std", nome: "Buste paga dei somministrati", gruppo: "Persone", ruolo: "Sessione di Claude, dai PDF dell'agenzia", href: "/personale-buste/archivio?vista=persone", tipo: "mese",
    mese: "mese della busta", scadenza: (m) => giornoDel(meseSpostato(m, 1), 27), regola: "entro il 27 del mese dopo, come i SIC",
    blocca: ["saldi di ferie e permessi degli STD", "controlli sulle buste STD"] },
  // registro dei certificati di malattia: il titolare carica un file nuovo una volta a settimana. Scadenza decisa da lui il
  // 22/12/2026 («porta la soglia a 8 giorni»; prima 4): è la stessa soglia oltre cui «chi è in malattia oggi» non si può più dire
  { id: "certificati", nome: "Certificati di malattia", gruppo: "Persone", ruolo: "Titolare (file «Malattie» dell'azienda)", href: "/personale-assenze/certificati#carica", tipo: "giorno", ritardo: 8,
    mese: "giorni di rilascio dei certificati", regola: "ogni giorno entro 8 giorni: il file arriva una volta a settimana",
    blocca: ["chi è in malattia oggi (Autisti e contratti in scadenza)", "tracking contro certificati, prima di Fine mese", "controllo della carenza di malattia con i certificati"] },
  { id: "fatturato", nome: "Fatture Amazon", gruppo: "Soldi", ruolo: "Ufficio (Importa PDF) o giro del portale", href: "/fatture-amazon/importa", tipo: "giorno", ritardo: 7,
    mese: "giorni di servizio del mese", regola: "ogni giorno entro 7 giorni",
    blocca: ["fatturato e rotte (Cruscotto, Fatturato)", "ricavi di «Quanto ci resta»", "rimborso carburante", "ricavo per pacco"] },
  { id: "portale", nome: "Portale Amazon (pacchi e rotte)", gruppo: "Soldi", ruolo: "Giro del portale delle 14", href: "/portale-amazon", tipo: "giorno", ritardo: 3,
    mese: "giorni del mese", regola: "ogni giorno entro 3 giorni (il giro si fa ogni giorno alle 14)",
    blocca: ["costo, ricavo e margine per pacco", "DNR dei driver", "rotte contro forecast"] },
  // Harmony (titolare 16/12/2026, fase 1: ZIP settimanale caricato a mano). Scadenza confermata dal titolare il 16/12/2026: 7 giorni, perché
  // lo ZIP è settimanale e il portale lo tiene 4 settimane. Si segue solo per le station di cui è già arrivato almeno un file.
  { id: "harmony", nome: "Harmony (rotte e km pagati)", gruppo: "Soldi", ruolo: "Chi fa il giro del portale (ZIP settimanale di Harmony)", href: "/portale-amazon#harmony", tipo: "giorno", ritardo: 7,
    mese: "giorni del mese", regola: "ogni giorno entro 7 giorni (lo ZIP è settimanale); solo le station di cui è già arrivato un file",
    blocca: ["km pagati da Amazon per rotta", "rotte pagate prima della fattura"] },
  // Incentivi Peak (kit del 16/12/2026): la fattura «Incentivo stagionale» arriva 2 settimane dopo la settimana servita (FAQ D15) e
  // il kit la dà mancante una settimana dopo: un giorno è dovuto entro 27 giorni (domenica + 6 + 14 + 7). Solo i mesi del P2.
  { id: "incentivi", nome: "Fatture dei premi di Natale", gruppo: "Soldi", ruolo: "Ufficio (Importa PDF) o giro del portale", href: "/incentivi-peak#verifica", tipo: "giorno", ritardo: 27,
    mese: "giorni di servizio del Peak", regola: "ogni settimana di servizio entro 3 settimane dalla fine (fattura 2 settimane dopo + 1 di tolleranza); solo nei mesi del P2",
    blocca: ["verifica degli incentivi Peak (pagato contro calcolato)", "scadenza dei ricorsi"] },
  { id: "carburante", nome: "Gasolio Q8", gruppo: "Mezzi", ruolo: "Ufficio (export Q8)", href: "/carburante-telepass/q8", tipo: "giorno",
    // il file Q8 arriva una volta al mese: tutto il mese entro il 7 del mese dopo (titolare 15/12/2026: «un rosso permanente non è un allarme»)
    scadenza: (m) => giornoDel(meseSpostato(m, 1), 7),
    mese: "giorni del mese", regola: "tutto il mese entro il 7 del mese dopo (il file arriva una volta al mese)",
    blocca: ["carburante lordo e netto per rotta (Cruscotto)", "carburante in «Quanto ci resta»", "Gasolio: spesa e rimborso"] },
  { id: "pedaggi", nome: "Telepass (pedaggi e Area C)", gruppo: "Mezzi", ruolo: "Ufficio (CSV Telepass)", href: "/carburante-telepass/telepass", tipo: "mese",
    mese: "mese dei passaggi", scadenza: (m) => ultimoGiorno(meseSpostato(m, 1)), regola: "entro la fine del mese dopo",
    blocca: ["pedaggi e parcheggi in «Quanto ci resta»", "Rimborsi"] },
  { id: "telematica", nome: "Telematica dei furgoni", gruppo: "Mezzi", ruolo: "Automatica, ogni notte", href: "/telematica/mese#scarico", tipo: "giorno", ritardo: 2,
    mese: "giorni del mese", regola: "ogni giorno entro 2 giorni: si scarica da sola",
    blocca: ["furgoni la notte a casa", "giornata di consegna", "km e rifornimenti visti dai furgoni"] },
  { id: "consuntivo", nome: "Contabilità (file FO)", gruppo: "Soldi", ruolo: "Titolare (file della contabilità)", href: "/fatture-amazon/rimborsi/consuntivo", tipo: "mese",
    mese: "mese contabile", scadenza: (m) => ultimoGiorno(meseSpostato(m, 2)), regola: "entro la fine del secondo mese dopo",
    blocca: ["costi veri del personale e dei furgoni per rotta (Cruscotto): dove manca vale la stima", "Rimborsi con i costi registrati"] },
  { id: "adit", nome: "Fattura dell'agenzia (ADIT)", gruppo: "Soldi", ruolo: "Titolare (mail di Adecco)", href: "/costi/consuntivo", tipo: "mese",
    mese: "mese di competenza", scadenza: (m) => giornoSpostato(ultimoGiorno(m), 35), regola: "entro 5 settimane dalla fine del mese",
    blocca: ["costo vero degli STD (Costo del personale Amazon → Consuntivo)", "costo per pacco degli STD"] },
  { id: "ore-adecco", nome: "Report ore di Adecco", gruppo: "Soldi", ruolo: "Titolare (mail di Adecco)", href: "/costi/consuntivo", tipo: "mese",
    mese: "mese di lavoro", scadenza: (m) => giornoSpostato(ultimoGiorno(m), 35), regola: "entro 5 settimane dalla fine del mese, come l'ADIT: arriva nella stessa mail",
    blocca: ["confronto tra le ore pagate da Adecco e il tracking (Fine mese e Buste paga)", "costo per pacco degli STD nei mesi senza ADIT"] },
  { id: "payroll", nome: "Paghe Amazon (payroll)", gruppo: "Soldi", ruolo: "Titolare (report payroll)", href: "/costi/consuntivo", tipo: "mese",
    mese: "mese di paga", scadenza: (m) => giornoDel(meseSpostato(m, 2), 10), regola: "entro il 10 del secondo mese dopo",
    blocca: ["costo vero dei SIC", "costo della malattia", "costo per rotta nei mesi senza busta"] },
  // GLS (titolare 24/12/2026): giorno per giorno con le stesse caselle di «Carica i file GLS» (`caselleDeiGiorni`), quindi senza le stampe
  // del sabato e senza i file segnati «non c'è». La cella la fa `cellaFileGls`, non `cellaGiorni`.
  { id: "mandati-gls", nome: "Mandati GLS", gruppo: "Soldi", ruolo: "Chi carica i file di GLS", href: "/gls/file#manca", tipo: "giorno",
    mese: "giorni del mese", regola: "ogni giorno entro 3 giorni lavorativi (da lunedì a sabato, senza i festivi); si conta dal 1° dicembre 2026",
    blocca: ["rotte e pacchi di «Com'è andata GLS»", "costo di una rotta e di un pacco di GLS"] },
  { id: "file-gls", nome: "File del giorno di GLS", gruppo: "Soldi", ruolo: "Chi carica i file di GLS", href: "/gls/file#manca", tipo: "giorno",
    mese: "giorni del mese", regola: "ogni giorno entro 3 giorni lavorativi (da lunedì a sabato, senza i festivi), per consegne, ritiri con l'orario, pannello, log e report; il sabato le stampe di consegne e ritiri non si aspettano; si conta dal 1° dicembre 2026",
    blocca: ["giornata tipo dell'autista di GLS", "divisione per mezzo in «Com'è andata GLS»"] },
];

export const DOMINIO = Object.fromEntries(DOMINI.map((d) => [d.id, d])) as Record<IdDominio, Dominio>;

/** Dato a mese: c'è, atteso (con il giallo del tracking dal 20), mancante. `fileCaricato` = file del tracking già caricato in Presenze. */
export function cellaMese(d: Dominio, mese: string, oggi: string, presente: boolean, opz: { inizio?: string | null; fileCaricato?: boolean } = {}): Cella {
  const scadenza = d.scadenza!(mese);
  if (presente) return { stato: "ok", finoAl: null, scadenza, nota: "c'è" };
  if (opz.inizio && mese < opz.inizio) return { stato: "prima", finoAl: null, scadenza, nota: "il sito non raccoglieva ancora questo dato" };
  if (oggi > scadenza) return { stato: "mancante", finoAl: null, scadenza, nota: `manca: doveva arrivare entro il ${gma(scadenza)}` };
  const tracking = d.id === "presenze-sic" || d.id === "presenze-std";
  if (tracking && mese === meseDi(oggi) && Number(oggi.slice(8, 10)) >= 20) {
    return opz.fileCaricato
      ? { stato: "parziale", finoAl: null, scadenza, nota: `file del tracking caricato in Presenze Amazon; il Fine mese si fa entro il ${gma(scadenza)}` }
      : { stato: "utile", finoAl: null, scadenza, nota: `atteso entro il ${gma(scadenza)}, ma già utile per la stima di metà mese` };
  }
  return { stato: "atteso", finoAl: null, scadenza, nota: `atteso entro il ${gma(scadenza)}` };
}

/**
 * Dato a giorni: ogni giorno è dovuto `ritardo` giorni dopo. `finoAl` = ultimo giorno del mese con dati (null = nessuno).
 * `ha` = i giorni che ci sono, dove `finoAl` si ferma al primo buco (telematica): dice se l'ultimo giorno dovuto c'è.
 * `dopo` = ci sono già dati dei mesi seguenti: il mese è chiuso anche se l'ultimo giorno non ha righe (nessun rifornimento il 31).
 */
export function cellaGiorni(d: Dominio, mese: string, oggi: string, finoAl: string | null, opz: { inizio?: string | null; dopo?: boolean; ha?: ReadonlySet<string> } = {}): Cella {
  const fine = ultimoGiorno(mese);
  // dati a giorni con una scadenza per tutto il mese (Q8): prima della scadenza non è dovuto nessun giorno, dopo tutti
  const dovutoFino = d.scadenza ? (oggi > d.scadenza(mese) ? fine : giornoSpostato(`${mese}-01`, -1)) : [fine, giornoSpostato(oggi, -(d.ritardo ?? 0))].sort()[0];
  const scadenza = d.scadenza ? d.scadenza(mese) : giornoSpostato(fine, d.ritardo ?? 0);
  if (finoAl && (finoAl >= fine || opz.dopo)) return { stato: "ok", finoAl, scadenza, nota: finoAl >= fine ? "c'è tutto il mese" : `c'è: ultimo giorno con righe il ${gma(finoAl)}, poi ci sono già i mesi dopo` };
  if (opz.inizio && fine < opz.inizio) return { stato: "prima", finoAl, scadenza, nota: "il sito non raccoglieva ancora questo dato" };
  if (dovutoFino < `${mese}-01`) {
    if (d.scadenza) return finoAl ? { stato: "parziale", finoAl, scadenza, nota: `fino al ${gma(finoAl)}: in regola, il mese intero è dovuto entro il ${gma(scadenza)}` } : { stato: "atteso", finoAl, scadenza, nota: `atteso entro il ${gma(scadenza)}` };
    return { stato: "atteso", finoAl, scadenza, nota: `il primo giorno è dovuto il ${gma(giornoSpostato(`${mese}-01`, d.ritardo ?? 0))}` };
  }
  if (finoAl && finoAl >= dovutoFino) return { stato: "parziale", finoAl, scadenza, nota: `fino al ${gma(finoAl)}: in regola (ogni giorno entro ${d.ritardo} giorni)` };
  const dal = finoAl ? giornoSpostato(finoAl, 1) : `${mese}-01`;
  return { stato: "mancante", finoAl, scadenza, nota: `manca dal ${gma(dal)}: i giorni fino al ${gma(dovutoFino)} dovevano già esserci`, ...(opz.ha?.has(dovutoFino) ? { buco: true as const } : {}) };
}

/** I file di GLS che ogni dato del registro guarda. */
export const CASELLE_GLS: Record<"mandati-gls" | "file-gls", readonly Casella[]> = { "mandati-gls": ["MANDATO"], "file-gls": CASELLE.filter((c) => c !== "MANDATO") };
/**
 * I file di GLS di un mese, dalle caselle di File GLS (`giorni`: i giorni attesi, con quello che manca davvero). Manca se un
 * giorno già dovuto non ha uno dei suoi file; `finoAl` = l'ultimo giorno completo prima del primo buco.
 */
export function cellaFileGls(mese: string, oggi: string, giorni: readonly GiornoFile[], caselle: readonly Casella[], festivi: ReadonlySet<string>): Cella {
  const fine = ultimoGiorno(mese), scadenza = dovutoIlGls(fine, festivi), dovutoFino = dovutoFinoGls(oggi, festivi);
  if (fine < DA_QUANDO_GLS) return { stato: "prima", finoAl: null, scadenza, nota: `questi file si contano dal ${gma(DA_QUANDO_GLS)}` };
  const delMese = giorni.filter((g) => g.giorno >= DA_QUANDO_GLS && meseDi(g.giorno) === mese), dovuti = delMese.filter((g) => g.giorno <= dovutoFino);
  const mancano = (g: GiornoFile) => caselle.filter((c) => g.manca.includes(c));
  const primo = delMese.findIndex((g) => mancano(g).length > 0), finoAl = (primo < 0 ? delMese : delMese.slice(0, primo)).at(-1)?.giorno ?? null;
  if (!dovuti.length) return { stato: "atteso", finoAl, scadenza, nota: `ogni giorno è dovuto entro ${GIORNI_LAVORATIVI_GLS} giorni lavorativi: per ora nessuno` };
  const conBuchi = dovuti.filter((g) => mancano(g).length > 0);
  if (!conBuchi.length) return primo < 0 && fine < oggi ? { stato: "ok", finoAl, scadenza, nota: "c'è tutto il mese" } : { stato: "parziale", finoAl, scadenza, nota: `fino al ${gma(finoAl!)}: in regola (ogni giorno entro ${GIORNI_LAVORATIVI_GLS} giorni lavorativi)` };
  const perFile: Cella["perFile"] = {};
  for (const c of caselle) {
    const senza = dovuti.filter((g) => g.manca.includes(c));
    // l'ultimo giorno dovuto in cui quel file si aspettava: se c'è, il file non è indietro
    if (senza.length) perFile[c] = { dal: senza[0].giorno, giorni: senza.length, buco: !!dovuti.filter((g) => g.ha[c] || g.manca.includes(c)).at(-1)?.ha[c] };
  }
  const file = conBuchi.reduce((t, g) => t + mancano(g).length, 0), dal = conBuchi[0].giorno;
  const quali = (Object.keys(perFile) as Casella[]).map((c) => NOME_TIPO[c].toLowerCase()).join(", ");
  // ogni file che manca ha il suo ultimo giorno dovuto: per chi guarda il dato intero sono solo buchi più vecchi
  const buco = Object.values(perFile).every((x) => x.buco);
  return { stato: "mancante", finoAl, scadenza, dovutoIl: dovutoIlGls(dal, festivi), perFile, ...(buco ? { buco: true as const } : {}), nota: `${file === 1 ? `manca un file, del ${gma(dal)}` : conBuchi.length === 1 ? `mancano ${file} file del ${gma(dal)}` : `mancano ${file} file in ${conBuchi.length} giorni, dal ${gma(dal)}`}: ${quali}` };
}

/** Il peggiore tra più celle, per i riepiloghi: mancante > utile > atteso > parziale > ok > prima. */
export function cellaPeggiore(celle: Cella[]): StatoCella {
  const ordine: StatoCella[] = ["mancante", "utile", "atteso", "parziale", "ok", "prima"];
  return ordine.find((s) => celle.some((c) => c.stato === s)) ?? "ok";
}

export const ETICHETTA_CELLA: Record<StatoCella, string> = { ok: "c'è", parziale: "in regola", utile: "atteso, utile", atteso: "atteso", mancante: "manca", prima: "—" };

/**
 * Responsabili dalla configurazione: righe «id: nome» (completezza.responsabili). Nel codice solo i ruoli (regola del titolare).
 * Le righe con un id che non esiste si ignorano.
 */
export function responsabili(righe: string[]): Partial<Record<IdDominio, string>> {
  const out: Partial<Record<IdDominio, string>> = {};
  for (const r of righe) {
    const i = r.indexOf(":");
    if (i < 0) continue;
    const id = r.slice(0, i).trim() as IdDominio, nome = r.slice(i + 1).trim();
    if (DOMINIO[id] && nome) out[id] = nome;
  }
  return out;
}

/** La scadenza in poche parole, senza la spiegazione che segue: «ogni giorno entro 7 giorni», «entro il 27 del mese dopo». */
export const scadenzaBreve = (id: IdDominio) => DOMINIO[id].regola.split(/[;:(]/)[0].split(", ")[0].trim();

/** I dati la cui pagina sa aprirsi sul mese che manca (`?mese=`): senza, un buco del mese scorso aprirebbe il mese in corso. */
const APRE_IL_MESE = new Set<IdDominio>(["telematica", "presenze-sic", "presenze-std", "mandati-gls", "file-gls"]);
/** Dove si rimedia a un dato che manca, sul mese che manca se la pagina lo legge. */
export function hrefBuco(id: IdDominio, mese?: string | null): string {
  const { href } = DOMINIO[id];
  if (!mese || !APRE_IL_MESE.has(id)) return href;
  const [pagina, ancora] = href.split("#");
  return `${pagina}?mese=${mese}${ancora ? `#${ancora}` : ""}`;
}

/** `mai` = il sito non ha mai ricevuto questo dato: manca da sempre, non da un mese preciso. */
export type RigaRegistro = { dominio: IdDominio; station: string; celle: Record<string, Cella>; mancaDal: string | null; mai: boolean };

/** Punti ciechi: righe (dato × station) con almeno un mese mancante. Zero problemi solo se zero punti ciechi. */
export const puntiCiechi = (righe: RigaRegistro[]) => righe.filter((r) => Object.values(r.celle).some((c) => c.stato === "mancante"));

/**
 * Una frase per mese, per la testa del Conto economico e del Cruscotto: cosa non è completo in quel mese, dato per dato
 * («Fatture Amazon fino al 10/12, in regola · Presenze SIC attese entro il 05/01/2027 · Telepass: manca»). Vuota se è tutto completo.
 */
export function fraseMese(righe: RigaRegistro[], mese: string, domini: IdDominio[]): { testo: string; dominio: IdDominio; stato: StatoCella }[] {
  const out: { testo: string; dominio: IdDominio; stato: StatoCella }[] = [];
  for (const id of domini) {
    const celle = righe.filter((r) => r.dominio === id).map((r) => ({ st: r.station, c: r.celle[mese] })).filter((x) => x.c);
    if (!celle.length) continue;
    const peggio = cellaPeggiore(celle.map((x) => x.c));
    if (peggio === "ok" || peggio === "prima") continue;
    const d = DOMINIO[id];
    const quali = (s: StatoCella) => celle.filter((x) => x.c.stato === s).map((x) => x.st);
    const stazioni = (xs: string[]) => (xs.length === celle.length ? "" : ` (${xs.join(", ")})`);
    if (peggio === "mancante") {
      const fino = celle.filter((x) => x.c.stato === "mancante").map((x) => x.c.finoAl).filter((x): x is string => !!x).sort()[0];
      out.push({ dominio: id, stato: peggio, testo: d.tipo === "giorno" && fino ? `${d.nome} fino al ${gm(fino)}, in ritardo${stazioni(quali("mancante"))}` : `${d.nome}: manca${stazioni(quali("mancante"))}` });
    }
    else if (peggio === "utile" || peggio === "atteso") out.push({ dominio: id, stato: peggio, testo: `${d.nome}: atteso entro il ${gma(celle[0].c.scadenza)}` });
    else {
      const fino = celle.map((x) => x.c.finoAl).filter((x): x is string => !!x).sort()[0];
      out.push({ dominio: id, stato: peggio, testo: d.tipo === "giorno" && fino ? `${d.nome} fino al ${gm(fino)}` : `${d.nome}: parziale` });
    }
  }
  return out;
}

/**
 * La riga chiusa degli avvisi di un mese, sotto i numeri (Conto economico, Rimborsi): dice subito cosa manca, il resto si apre.
 * Prima quello che manca oltre la scadenza (rosso), al massimo tre voci. `altro` = cose del conto che il registro non conosce.
 * `frasi` null = il registro non si legge: non vuol dire che il mese è completo. Niente riga (null) se non c'è niente da dire.
 */
export function rigaAvvisi(nomeMese: string, frasi: { testo: string; stato: StatoCella }[] | null, altro: string[] = []): { testo: string; rosso: boolean } | null {
  const rosso = !!frasi?.some((f) => f.stato === "mancante"), extra = altro.join(" · ");
  if (!frasi) return { testo: `Non riesco a leggere se ${nomeMese} è completo: riprova tra poco${extra ? `. Intanto: ${extra}` : ""}.`, rosso };
  if (!frasi.length) return extra ? { testo: `${nomeMese}: ${extra}.`, rosso } : null;
  const inOrdine = [...frasi.filter((f) => f.stato === "mancante"), ...frasi.filter((f) => f.stato !== "mancante")].map((f) => f.testo);
  const resto = inOrdine.length - 3;
  return { testo: `${nomeMese} non è completo: ${inOrdine.slice(0, 3).join(" · ")}${resto > 0 ? ` e ${resto === 1 ? "un altro dato" : `altri ${resto} dati`}` : ""}${extra ? ` · ${extra}` : ""}.`, rosso };
}

const elenco = (xs: readonly string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} e ${xs[xs.length - 1]}`);
/**
 * I dati del registro che adesso non si riescono a leggere, in parole («Mandati GLS e File del giorno di GLS»). Le loro righe
 * nel registro non ci sono: finché mancano non si dice «ci sono tutti». `domini` = solo quelli che interessano alla pagina.
 * null = si è letto tutto.
 */
export function nonLettiInParole(nonLetti: readonly IdDominio[], domini?: readonly IdDominio[]): string | null {
  const miei = DOMINI.filter((d) => nonLetti.includes(d.id) && (!domini || domini.includes(d.id))).map((d) => d.nome);
  return !miei.length ? null : miei.length > 4 ? `${miei.slice(0, 3).join(", ")} e altri ${miei.length - 3} dati` : elenco(miei);
}
/** Quanti punti ciechi, o null se non se ne vede nessuno ma qualche dato non si è letto: lì lo zero non si sa. */
export const quantiCiechi = (r: { righe: RigaRegistro[]; nonLetti: readonly IdDominio[] }): number | null => { const n = puntiCiechi(r.righe).length; return n || !r.nonLetti.length ? n : null; };
/** Come si chiama ogni dato quando un file ne riempie due (il tracking salvato con Fine mese). */
const PARTE: Partial<Record<IdDominio, string>> = { "presenze-sic": "dipendenti", "presenze-std": "somministrati" };
export type Arrivo = { indietro: boolean; nota: string | null };

/**
 * «È in ritardo» in Caricamenti, nel Cruscotto e nei Controlli, con le scadenze del registro (titolare 24/12/2026: una regola
 * sola). Si guarda **solo l'ultimo periodo dovuto** di ogni station: basta una station senza, e la nota dice quale e cosa manca.
 * Un buco più vecchio non fa di un file un file indietro: la nota lo dice e manda al registro. `file` = un file solo dei file
 * del giorno di GLS. null = il registro non ha quel dato: non si può dire.
 *
 * Q8: il file è uno per tutta la flotta e arriva una volta al mese. Se i rifornimenti di tutte le station insieme arrivano in
 * fondo al mese il file c'è tutto, e una station che negli ultimi giorni non ha fatto rifornimento non è un file che manca
 * (la stessa regola di Carburante e km, con la stessa tolleranza: conta un distacco di tre giorni o più).
 */
export function statoArrivo(righe: readonly RigaRegistro[], domini: readonly IdDominio[], oggi: string, file?: Casella): Arrivo | null {
  const mie = righe.filter((r) => domini.includes(r.dominio));
  if (!mie.length) return null;
  const manca = (c: Cella) => c.stato === "mancante" && (!file || !!c.perFile?.[file]);
  const dovuta = (d: Dominio, c: Cella) => c.stato !== "prima" && (d.tipo === "mese" || d.scadenza ? oggi > c.scadenza : c.stato !== "atteso");
  const note: string[] = [], sapere: string[] = [];
  let vecchi = false;
  for (const id of domini) {
    const d = DOMINIO[id], sue = mie.filter((r) => r.dominio === id), perche = new Map<string, string[]>(), fermi = new Map<string, string[]>();
    const finoTutte = sue.flatMap((r) => Object.values(r.celle)).map((c) => c.finoAl ?? "").sort().at(-1) ?? "";
    for (const r of sue) {
      const mesi = Object.keys(r.celle).sort().reverse(), ultimo = mesi.find((m) => dovuta(d, r.celle[m])), c = ultimo ? r.celle[ultimo] : null;
      if (!c || !manca(c) || (file ? c.perFile![file]!.buco : c.buco)) { vecchi ||= mesi.some((m) => manca(r.celle[m])); continue; }
      if (id === "carburante" && c.finoAl && finoTutte > giornoSpostato(ultimoGiorno(ultimo!), -3)) {
        fermi.set(c.finoAl, [...(fermi.get(c.finoAl) ?? []), r.station]);
        vecchi ||= mesi.some((m) => m < ultimo! && manca(r.celle[m]));
        continue;
      }
      const pf = file && c.perFile![file]!;
      // dati a giorni: dove si ferma davvero, anche se è un mese prima
      const fermo = d.tipo === "giorno" ? mesi.filter((m) => m <= ultimo!).map((m) => r.celle[m].finoAl).find((x) => !!x) : null;
      const t = pf ? (pf.giorni === 1 ? `manca quello del ${gma(pf.dal)}` : `mancano ${pf.giorni} giorni, dal ${gma(pf.dal)}`)
        : c.dovutoIl ? c.nota : fermo ? `manca dal ${gma(giornoSpostato(fermo, 1))}` : `manca ${etichettaMese(ultimo!).toLowerCase()}`;
      perche.set(t, [...(perche.get(t) ?? []), r.station]);
    }
    const parti = [...perche].map(([t, st]) => (st.length === sue.length ? `${t}${st.length > 1 ? " in tutte le station" : ""}` : `${t} per ${elenco(st)}`));
    if (fermi.size) sapere.push(`il file c'è tutto: ${[...fermi].sort().map(([g, st]) => `l'ultimo rifornimento di ${elenco(st)} è del ${gma(g)}`).join("; ")}`);
    if (parti.length) note.push(`${domini.length > 1 && PARTE[id] ? `${PARTE[id]}: ` : ""}${parti.join("; ")}`);
  }
  if (note.length) return { indietro: true, nota: note.join(" · ") };
  if (vecchi) sapere.unshift("arriva fin dove deve, ma prima manca qualcosa: vedi «Cosa c'è e cosa manca»");
  return { indietro: false, nota: sapere.length ? sapere.join(" · ") : null };
}
