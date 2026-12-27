/**
 * Com'è andata la giornata di GLS (titolare 24/12/2026: «con i file consegne e ritiri vedi cosa abbiamo combinato»): perché una
 * spedizione non è stata consegnata e perché un ritiro non è stato fatto, dalle stampe «PDX Autista» e «Ritiri del Giorno».
 *
 * La colonna dell'esito delle consegne porta anche il nome di chi ha firmato: per questo vale **un elenco chiuso** di motivi e
 * tutto il resto diventa «altro». Un testo che non è nell'elenco non si salva e non si mostra mai.
 */
export type Motivo = {
  id: string; /** come si dice a una persona */ nome: string;
  /** dipende da chi consegna, o non è spiegato: va guardato. Gli altri dipendono dal cliente o dall'indirizzo. */ daGuardare?: true;
};

/** Consegne: testo del file (maiuscolo, com'è stampato: 35 caratteri al massimo) → motivo. */
const TESTI_CONSEGNE: Record<string, string> = {
  "ASSENTE AL PRIMO PASSAGGIO": "assente1", "ASSENTE AL SECONDO PASSAGGIO": "assente2", "SCONOSCIUTO / INDIRIZZO ERRATO": "indirizzo", "SCONOSCIUTO/MANCATO CONTATTO TELEF": "contatto",
  "RIFIUTATO": "rifiutato", "CHIUSO PER TURNO": "chiuso", "CHIUSO PER FERIE": "ferie", "CHIUSURA ESERCIZIO": "ferie", "IMPORTO NON DISPONIBILE 1' PASSAGG": "importo", "IMPORTO NON DISPONIBILE 2' PASSAGG": "importo",
  "SPEDIZIONE NON CONSEGNATA": "senzaMotivo", "PROBLEMI IN DISTRIBUZIONE": "distribuzione", "TRASFERITO / CONSEGNA AD ALTRO IND": "trasferito", "RENDIRIZZAMENTO VERSO BACKUP": "backup",
  "RICHIESTO FERMO DEPOSITO": "fermo", "CONSEGNA CONCORDATA": "concordata", "EXCHANGE NON EFFETTUABILE": "exchange", "ESITO SCONOSCIUTO": "senzaMotivo",
};
export const MOTIVI_CONSEGNE: readonly Motivo[] = [
  { id: "assente1", nome: "Nessuno in casa, primo passaggio" }, { id: "assente2", nome: "Nessuno in casa, secondo passaggio" }, { id: "indirizzo", nome: "Indirizzo sbagliato o persona sconosciuta" },
  { id: "contatto", nome: "Non risponde al telefono" }, { id: "rifiutato", nome: "Rifiutata" }, { id: "chiuso", nome: "Chiuso per turno" }, { id: "ferie", nome: "Chiuso per ferie o per sempre" },
  { id: "importo", nome: "Non aveva i soldi del contrassegno" }, { id: "trasferito", nome: "Trasferito, altro indirizzo" }, { id: "backup", nome: "Mandata a un punto di appoggio" }, { id: "fermo", nome: "Vuole ritirarla in deposito" },
  { id: "concordata", nome: "Consegna concordata per un altro giorno" }, { id: "exchange", nome: "Cambio merce non possibile" },
  { id: "senzaMotivo", nome: "Non consegnata, senza un motivo", daGuardare: true }, { id: "distribuzione", nome: "Problemi in distribuzione", daGuardare: true }, { id: "senzaEsito", nome: "Senza esito", daGuardare: true },
  { id: "altro", nome: "Altri motivi" },
];
export function motivoConsegna(testo: string): string {
  const t = testo.trim().toUpperCase().replace(/\s+/g, " ");
  return t ? TESTI_CONSEGNE[t] ?? "altro" : "senzaEsito";
}

/**
 * Gli esiti dopo i quali va aperta la giacenza: è l'elenco della procedura PO.11 di GLS, punto 5.3.2 (`giacenza` in
 * src/content/regoleGls.ts), con i testi come li scrive la stampa. Riscontro sulle stampe di giugno–dicembre 2026: con quasi tutti
 * il numero della giacenza c'è in almeno 95 righe su 100 («chiuso per ferie» 74, «fermo deposito» 90). L'Exchange resta fuori: vale solo al 2° passaggio, e la stampa non lo dice.
 */
const VOGLIONO_GIACENZA: ReadonlySet<string> = new Set(["ASSENTE AL SECONDO PASSAGGIO", "SCONOSCIUTO / INDIRIZZO ERRATO", "SCONOSCIUTO/MANCATO CONTATTO TELEF", "RIFIUTATO", "CESSATA ATTIVITA'", "PIN ERRATO", "SCONDIZIONATO", "FERMO DEPOSITO NON RITIRATO", "CHIUSO PER FERIE", "RICHIESTO FERMO DEPOSITO", "TRASFERITO / CONSEGNA AD ALTRO IND", "IMPORTO NON DISPONIBILE 2' PASSAGG"]);
export const vuoleGiacenza = (testo: string): boolean => VOGLIONO_GIACENZA.has(testo.trim().toUpperCase().replace(/\s+/g, " "));

/** Ritiri: codice della stampa (colonna «Cod») → motivo. Il testo accanto è tagliato a 15 caratteri: non si usa. */
const CODICI_RITIRI: Record<string, string> = {
  "01": "assente", "02": "indirizzo", "21": "indirizzo", "03": "niente", "04": "volume", "05": "zona", "19": "zona", "06": "annullato", "07": "conforme", "08": "senzaMotivo", "09": "pronto", "10": "chiuso", "14": "distribuzione",
  "15": "ferie", "16": "trasferito", "17": "gia", "18": "gia", "20": "concordato",
};
export const MOTIVI_RITIRI: readonly Motivo[] = [
  { id: "niente", nome: "Non c'era niente da ritirare" }, { id: "assente", nome: "Nessuno sul posto" }, { id: "annullato", nome: "Annullato" }, { id: "concordato", nome: "Concordato per un altro giorno" }, { id: "pronto", nome: "Merce non pronta" },
  { id: "gia", nome: "Già fatto" }, { id: "indirizzo", nome: "Indirizzo sbagliato o cliente sconosciuto" }, { id: "chiuso", nome: "Chiuso per turno" }, { id: "ferie", nome: "Chiuso per ferie" }, { id: "conforme", nome: "Merce non conforme" },
  { id: "volume", nome: "Merce troppo grande" }, { id: "zona", nome: "Località servita ogni due o tre giorni" }, { id: "trasferito", nome: "Trasferito" },
  { id: "senzaEsito", nome: "Senza esito: da chiudere", daGuardare: true }, { id: "distribuzione", nome: "Problemi in distribuzione", daGuardare: true }, { id: "senzaMotivo", nome: "Nessuna giustificazione", daGuardare: true },
  { id: "altro", nome: "Altri motivi" },
];
/**
 * I codici per cui GLS vuole il NAP, il foglio firmato (IO.40 punto 5.23, `nap` in src/content/regoleGls.ts): assente, niente da
 * ritirare, non pronto, ferie, trasferito, già effettuato, contatto sconosciuto. Il 02 (indirizzo errato) solo se la ricerca non
 * trova niente: nella stampa non si vede, e resta fuori.
 */
const CON_NAP: ReadonlySet<string> = new Set(["01", "03", "09", "15", "16", "17", "21"]);
export const vuoleNap = (esito: string, cod: string): boolean => esito.trim() === "N" && CON_NAP.has(cod.trim());
/** `esito` = la colonna S/N della stampa: vuota vuol dire che nessuno ha chiuso il ritiro. */
export const motivoRitiro = (esito: string, cod: string): string => (esito.trim() === "" ? "senzaEsito" : CODICI_RITIRI[cod.trim()] ?? "altro");

export type Conteggi = Record<string, number>;
export function sommaMotivi(xs: readonly (Conteggi | null | undefined)[]): Conteggi {
  const o: Conteggi = {};
  for (const x of xs) for (const [k, v] of Object.entries(x ?? {})) o[k] = (o[k] ?? 0) + v;
  return o;
}
/** Dal più frequente; «altri motivi» sempre in fondo. Un id che non è nell'elenco finisce negli altri. */
export function inFila(c: Conteggi, elenco: readonly Motivo[]): { id: string; nome: string; quanti: number; daGuardare: boolean }[] {
  const noti = new Set(elenco.map((m) => m.id));
  const altro = Object.entries(c).reduce((a, [k, v]) => a + (k === "altro" || !noti.has(k) ? v : 0), 0);
  const righe = elenco.filter((m) => m.id !== "altro" && c[m.id]).map((m) => ({ id: m.id, nome: m.nome, quanti: c[m.id], daGuardare: !!m.daGuardare })).sort((a, b) => b.quanti - a.quanti);
  return altro ? [...righe, { id: "altro", nome: "Altri motivi", quanti: altro, daGuardare: false }] : righe;
}
