import { settimanaAmazon } from "@/lib/costo-pacco/periods";

/**
 * Casi dei controlli: un caso è una cosa trovata da un controllo (una busta con forfait e straordinari, una persona
 * con una sospensione non trattenuta…). Il controllo li ricalcola ogni volta; qui c'è solo cosa ne è stato fatto.
 */
export const CONTROLLI_CASO = { FORFAIT: "Straordinari pagati a chi ha il forfait", ASSENZE: "Assenze non retribuite pagate", NETTO: "Netto zero o negativo", CESSATI: "Busta dopo la cessazione", TRASFERTE: "Trasferte oltre i giorni lavorati", CARENZA: "Carenza di malattia da ridurre", MALATTIA_LAVORATA: "Malattia nel tracking, lavoro in busta", COMPLIANCE: "Compliance: documento scaduto", DNR: "DNR in salita", TARIFFE: "Rotte pagate meno della tariffa", TARIFFA_NUOVA: "Tariffa Amazon cambiata", AUMENTO: "Aumento di gennaio: Amazon ha pagato meno", CONTESTA: "Contestazione segnata a mano", PENALE_GLS: "Penale di GLS da contestare", TESSERA: "Tessera del gasolio da controllare" } as const;
export type ControlloCaso = keyof typeof CONTROLLI_CASO;
/** Controlli gravi: un caso nuovo fa partire un avviso al titolare. */
export const CASI_CON_AVVISO: ControlloCaso[] = ["FORFAIT", "ASSENZE", "MALATTIA_LAVORATA", "COMPLIANCE", "TARIFFE", "TARIFFA_NUOVA", "AUMENTO", "TESSERA"];
/** Controlli che avvisano anche al primo caso di sempre: prima di quel caso non c'era niente da trovare in silenzio. */
const SUBITO: ControlloCaso[] = ["AUMENTO"];

const quanti = (n: number, uno: string, piu: string) => (n === 1 ? uno : `${n} ${piu}`);
/** Il titolo dell'avviso: cosa è successo, non come si chiama il controllo. Un caso delle tariffe è una riga di fattura, che può avere più rotte. */
const TITOLO_AVVISO: Partial<Record<ControlloCaso, (n: number) => string>> = {
  FORFAIT: (n) => `${quanti(n, "Una busta da contestare", "buste da contestare")}: straordinari pagati a chi ha il forfait`,
  ASSENZE: (n) => `${quanti(n, "Un'assenza non retribuita risulta pagata", "assenze non retribuite risultano pagate")}: da verificare`,
  MALATTIA_LAVORATA: (n) => `${quanti(n, "Una persona in malattia pagata", "persone in malattia pagate")} come se avesse${n === 1 ? "" : "ro"} lavorato`,
  COMPLIANCE: (n) => (n === 1 ? "Scaduto: un documento da mandare" : `Scaduti: ${n} documenti da mandare`),
  TARIFFE: (n) => `Amazon ha pagato meno del giusto: ${quanti(n, "una riga di fattura", "righe di fattura")}`,
  AUMENTO: (n) => `Aumento di gennaio: Amazon ha pagato meno del promesso, ${quanti(n, "un caso", "casi")}`,
  TESSERA: (n) => `Gasolio: ${quanti(n, "una tessera usata", "tessere usate")} in modo strano`,
  TARIFFA_NUOVA: (n) => `Amazon ha cambiato ${quanti(n, "una tariffa", "tariffe")}`,
};
export const titoloAvviso = (c: ControlloCaso, n: number): string => TITOLO_AVVISO[c]?.(n) ?? `${CONTROLLI_CASO[c]}: ${quanti(n, "un caso nuovo", "casi nuovi")}`;

export type Caso = { controllo: ControlloCaso; chiave: string; titolo: string; href: string };
export type StatoCaso = { controllo: string; chiave: string; stato: string; nota: string | null; vistoIl?: Date | string; gestitoDa?: string | null; gestitoIl?: Date | string | null };

const k = (c: { controllo: string; chiave: string }) => `${c.controllo}|${c.chiave}`;
export const chiaveCaso = {
  forfait: (x: { codice: string; mese: string }) => `${x.codice}|${x.mese}`,
  assenza: (x: { codice: string; famiglia: string }, anno: number) => `${x.codice}|${x.famiglia}|${anno}`,
  busta: (x: { mese: string; gruppo: string; station: string; codice: string }) => `${x.mese}|${x.gruppo}|${x.station}|${x.codice}`,
  carenza: (x: { codice: string }, anno: number) => `${x.codice}|${anno}`,
  /** un caso per driver e settimana Amazon in cui finiscono le 4 settimane guardate (fine = ultimo giorno caricato) */
  dnr: (x: { transporterId: string }, fine: string) => `${x.transporterId}|${settimanaAmazon(fine).etichetta}`,
};

/** Casi mai visti prima (non ancora salvati). */
export const casiNuovi = (attuali: Caso[], salvati: StatoCaso[]): Caso[] => { const s = new Set(salvati.map(k)); return attuali.filter((c) => !s.has(k(c))); };
/** Casi ancora aperti: quelli di oggi che il titolare non ha segnato come gestiti. */
export const casiAperti = (attuali: Caso[], salvati: StatoCaso[]): Caso[] => { const g = new Set(salvati.filter((x) => x.stato === "GESTITO").map(k)); return attuali.filter((c) => !g.has(k(c))); };
/** Stato di ogni caso per chiave (per le tabelle dei controlli). */
export const statoPerChiave = (salvati: StatoCaso[], controllo: ControlloCaso): Record<string, StatoCaso> => Object.fromEntries(salvati.filter((x) => x.controllo === controllo).map((x) => [x.chiave, x]));

/**
 * Per quali controlli avvisare e con quanti casi nuovi. Un controllo che non ha ancora nessun caso salvato è al primo
 * giro: i suoi casi si registrano in silenzio (non sono "nuovi", c'erano già).
 */
export function avvisiDaMandare(nuovi: Caso[], salvati: StatoCaso[]): { controllo: ControlloCaso; casi: Caso[] }[] {
  const conStoria = new Set(salvati.map((x) => x.controllo));
  return CASI_CON_AVVISO.map((c) => ({ controllo: c, casi: nuovi.filter((x) => x.controllo === c) })).filter((x) => x.casi.length > 0 && (conStoria.has(x.controllo) || SUBITO.includes(x.controllo)));
}

/**
 * Casi comparsi da `da` in poi, per le novità del Cruscotto. Il primo gruppo registrato di ogni controllo (entro
 * dieci minuti dal primo caso) è la fotografia di partenza, non una novità: resta fuori.
 */
export function casiComparsi(salvati: StatoCaso[], da: Date): StatoCaso[] {
  const t = (x: StatoCaso) => new Date(x.vistoIl ?? 0).getTime();
  const primo = new Map<string, number>();
  for (const x of salvati) primo.set(x.controllo, Math.min(primo.get(x.controllo) ?? Infinity, t(x)));
  return salvati.filter((x) => t(x) >= da.getTime() && t(x) > (primo.get(x.controllo) ?? 0) + 10 * 60 * 1000);
}
