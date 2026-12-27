/**
 * La giornata di prova del controllo di ogni mattina di GLS (titolare 27/12/2026: «fammi un tour di questa parte del sito, con anche
 * degli esempi pratici, in modo che capisca ognuno di noi come funziona»). **Tutto inventato**: numeri, spedizioni, palmari, penali,
 * risposte della sede. La pagina è quella vera (`Mattina.tsx`) con questi dati e azioni che non arrivano al sito.
 * I conti non si scrivono a mano: escono dalle stesse funzioni della pagina vera, e un test controlla che le frasi dicano quei numeri.
 */
import { NOME_TIPO } from "@/domain/gls/fileGls";
import { MOTIVI_CONSEGNE, inFila, type Conteggi } from "@/domain/gls/motivi";
import { cosaManca, conDeposito, controSolito, daChiudere, giornataVuota, giornoFerme, palmariSotto, spuntato, stampaDi, type Giornata, type IdGruppo, type RigaAperta, type Situazione, type Voce } from "@/domain/gls/mattina";
import type { IdRegola } from "@/content/regoleGls";
import type { Props } from "@/app/(app)/gls/mattina/Mattina";

export const PROVA_HREF = "/corsi/mattina-gls";
export const GIORNO_PROVA = "2027-01-12", MESE_PROVA = "gennaio 2027";
/** I giorni lavorati del mese inventato: pacchi usciti, consegnati, rimasti in deposito, previsti. */
export const GIORNI_PROVA: readonly { data: string; affidate: number; consegnate: number; deposito: number; previsti: number }[] = [
  { data: "2027-01-04", affidate: 950, consegnate: 870, deposito: 20, previsti: 940 }, { data: "2027-01-05", affidate: 980, consegnate: 900, deposito: 15, previsti: 990 },
  { data: "2027-01-07", affidate: 1010, consegnate: 915, deposito: 30, previsti: 1000 }, { data: "2027-01-08", affidate: 970, consegnate: 890, deposito: 20, previsti: 960 },
  { data: "2027-01-11", affidate: 1040, consegnate: 950, deposito: 35, previsti: 1020 }, { data: GIORNO_PROVA, affidate: 1000, consegnate: 900, deposito: 40, previsti: 960 },
];
const PALMARI = Array.from({ length: 20 }, (_, i) => 101 + i), oggi = GIORNI_PROVA.at(-1)!;
const parte = (n: number, i: number) => Math.floor(n / PALMARI.length) + (i < n % PALMARI.length ? 1 : 0);
/** Il palmare 118 il giorno della prova: il furgone si è fermato, e tanti negozi li ha trovati chiusi. */
export const PALMARE_GIU = { pda: 118, consegnate: 26 };
export const PALMARI_PROVA = GIORNI_PROVA.flatMap((g) => PALMARI.map((pda, i) => ({ data: g.data, pda, esiti: parte(g.affidate, i), consegnate: g.data !== GIORNO_PROVA ? parte(g.consegnate, i) : pda === PALMARE_GIU.pda ? PALMARE_GIU.consegnate : 46 })));
const DEL_GIORNO: Conteggi = { assente1: 52, chiuso: 18, assente2: 8, indirizzo: 7, rifiutato: 6, concordata: 3, senzaMotivo: 3, distribuzione: 2, senzaEsito: 1 };
/** I motivi di un giorno: sommati danno le consegne non riuscite. */
export const motiviDi = (g: (typeof GIORNI_PROVA)[number]): Conteggi => { const no = g.affidate - g.consegnate; return g.data === GIORNO_PROVA ? DEL_GIORNO : { chiuso: 10, assente2: 9, indirizzo: 6, rifiutato: 5, senzaMotivo: 2, assente1: no - 32 }; };

const riga = (x: Partial<RigaAperta> & Pick<RigaAperta, "genere" | "riga" | "chiave" | "motivo">): RigaAperta => ({ data: GIORNO_PROVA, pda: null, zona: null, giacenza: false, ora: null, rivista: null, rivistaFatto: null, ...x });
export const RIGHE_PROVA: readonly RigaAperta[] = [
  riga({ genere: "RITIRO", riga: 12, chiave: "E3 9000000012", zona: "B1", motivo: "senzaEsito" }), riga({ genere: "RITIRO", riga: 31, chiave: "E3 9000000031", zona: "C2", motivo: "distribuzione", ora: 1010 }),
  riga({ genere: "RITIRO", riga: 44, chiave: "E3 9000000044", zona: "B4", motivo: "niente", ora: 955 }),
  riga({ genere: "CONSEGNA", riga: 118, chiave: "E3 90000118", pda: 104, motivo: "rifiutato", giacenza: true, ora: 650 }), riga({ genere: "CONSEGNA", riga: 240, chiave: "E3 90000240", pda: 107, motivo: "rifiutato", giacenza: true, ora: 702 }), riga({ genere: "CONSEGNA", riga: 377, chiave: "E3 90000377", pda: 112, motivo: "indirizzo", giacenza: true, ora: 815 }),
  riga({ genere: "CONSEGNA", riga: 121, chiave: "E3 90000121", pda: 104, motivo: "senzaMotivo", ora: 668 }), riga({ genere: "CONSEGNA", riga: 133, chiave: "E3 90000133", pda: 104, motivo: "senzaMotivo", ora: 731 }), riga({ genere: "CONSEGNA", riga: 351, chiave: "E3 90000351", pda: 111, motivo: "senzaEsito" }),
  riga({ genere: "CONSEGNA", riga: 502, chiave: "E3 90000502", pda: 118, motivo: "senzaMotivo", ora: 1015 }), riga({ genere: "CONSEGNA", riga: 507, chiave: "E3 90000507", pda: 118, motivo: "distribuzione", ora: 1022 }), riga({ genere: "CONSEGNA", riga: 511, chiave: "E3 90000511", pda: 118, motivo: "distribuzione", ora: 1024 }),
  riga({ data: "2027-01-07", genere: "CONSEGNA", riga: 88, chiave: "E3 90000088", pda: 103, motivo: "assente1", ora: 690 }), riga({ data: "2027-01-07", genere: "CONSEGNA", riga: 295, chiave: "E3 90000295", pda: 109, motivo: "assente1", ora: 1002 }),
];
export const FERME_DEL = giornoFerme(GIORNO_PROVA, GIORNI_PROVA.map((g) => g.data));
const GRUPPI = daChiudere(GIORNO_PROVA, RIGHE_PROVA, RIGHE_PROVA.filter((r) => r.data === FERME_DEL));
const STAMPE = { CONSEGNA: "consegne-prova", RITIRO: "ritiri-prova" };

/** Com'è la giornata: all'inizio manca un file, poi si fa finta di caricarlo. */
export const situazioneProva = (caricato: boolean): Situazione => ({
  data: GIORNO_PROVA, mancano: caricato ? [] : [NOME_TIPO.RITIRI_PANNELLO], affidate: oggi.affidate, consegnate: oggi.consegnate, deposito: oggi.deposito, stampe: STAMPE,
  aperte: Object.fromEntries(Object.entries(GRUPPI).map(([k, v]) => [k, v.length])) as Situazione["aperte"], nonLette: false, senzaMandato: false,
});
const prima = GIORNI_PROVA.slice(0, -1), voce = (nome: string, valore: number, solito: readonly number[]): Voce => ({ nome, c: controSolito(valore, solito)! });
/** I dati della pagina vera, tranne la giornata scritta (`g`) e la situazione (`s`), che cambiano mentre si prova. */
export const DATI_PROVA: Omit<Props, "g" | "s"> = {
  righe: GRUPPI, risolte: 0, quasi: 1, recente: true, fermeDel: FERME_DEL, nonCe: [], nonPrevisti: [], fermo: false,
  mese: { mese: GIORNO_PROVA.slice(0, 7), nome: MESE_PROVA, affidate: GIORNI_PROVA.reduce((a, g) => a + g.affidate, 0), consegnate: GIORNI_PROVA.reduce((a, g) => a + g.consegnate, 0), conDeposito: conDeposito(GIORNI_PROVA), senzaMandato: 0 },
  delGiorno: conDeposito([oggi]),
  motivi: inFila(DEL_GIORNO, MOTIVI_CONSEGNE).map((m) => ({ ...m, solito: controSolito(m.quanti, prima.map((g) => motiviDi(g)[m.id] ?? 0))?.solito ?? null })),
  voci: [voce("Pacchi affidati", oggi.affidate, prima.map((g) => g.affidate)), voce("Rotte", 20, [20, 20, 20, 20, 20]), voce("Pacchi per rotta", oggi.affidate / 20, prima.map((g) => g.affidate / 20)), voce("Merce rimasta in deposito", oggi.deposito, prima.map((g) => g.deposito))],
  palmari: palmariSotto(PALMARI_PROVA.filter((p) => p.data === GIORNO_PROVA), PALMARI_PROVA.filter((p) => p.data < GIORNO_PROVA)), previsti: oggi.previsti,
  penali: { daContestare: 1, entro: "2027-01-30", senzaProva: 0, daArrivare: null, alGiorno: null, ultimo: { nome: "dicembre 2026", quante: 3, euro: 70, per: [{ id: "orario", nome: "Consegne a orario fatte tardi", quante: 1, euro: 30, causali: ["Express 12"] }, { id: "nap", nome: "Prova del passaggio che manca (NAP)", quante: 1, euro: 25, causali: ["NAP"] }, { id: "ritiro", nome: "Ritiri non fatti o chiusi male", quante: 1, euro: 15, causali: ["Ritiro senza esito"] }] } },
};

// ------------------------------------------------------------------------------------------------ LA GUIDA
export type StatoProva = { g: Giornata; caricato: boolean };
export type PassoProva = {
  id: string; /** il punto della pagina, che viene in vista */ dove: string; titolo: string; testo: string; /** quello che la sede risponde, inventato */ sede?: string;
  /** cosa toccare; senza, il passo è solo da leggere */ fai?: string;
  fatto?: (x: StatoProva) => boolean; /** «Fallo tu per me» */ perMe?: (x: StatoProva) => StatoProva;
};
export const IO = "Tu, per prova";
export const TICKET_PROVA = "INC0000123", RISPOSTA_PROVA = "Express 12 consegnato alle 12:20: traffico.";
type ConSpunta = Exclude<IdGruppo, "tempo">;
/** La spunta di un gruppo, scritta come la scrive il sito. */
export function spunta(g: Giornata, id: ConSpunta, si: boolean): Giornata {
  const s = situazioneProva(true), f = { ...g.fatti }; delete f[id];
  if (si) f[id] = { da: IO, il: "2027-01-13T08:30:00.000Z", quante: s.aperte[id] ?? 0, file: stampaDi(s, id) };
  return { ...g, fatti: f };
}
const gruppo = (id: ConSpunta, x: Pick<PassoProva, "titolo" | "testo" | "sede" | "fai">): PassoProva => ({ id, dove: `g-${id}`, ...x, fatto: (y) => spuntato(situazioneProva(true), y.g, id), perMe: (y) => ({ ...y, g: spunta(y.g, id, true) }) });
export const PASSI_PROVA: readonly PassoProva[] = [
  { id: "inizio", dove: "risposta", titolo: "Si comincia sempre da qui", testo: "Fai finta che sia mercoledì 13 gennaio: controlli martedì 12. Il riquadro dice com'è andata e qual è la prima cosa da fare." },
  { id: "resa", dove: "resa", titolo: "Perché 86,5% e non 90%", testo: "Gli autisti sono usciti con 1.000 pacchi e ne hanno consegnati 900: il 90%. Il contratto conta anche i 40 rimasti in deposito. Quindi 900 diviso 1.040: circa 86,5%. È una nostra stima: il numero vero lo calcola GLS, sul mese. Accanto c'è il mese: il contratto chiede il 95%, e sotto il 92% GLS può togliere fatturato." },
  { id: "file", dove: "passo-1", titolo: "Manca un file", testo: "Senza tutti i file la giornata non si chiude. Nella pagina vera li carica chi segue i file GLS, e il sito li riconosce da solo.", fai: "Premi «Fai finta di caricarlo».", fatto: (x) => x.caricato, perMe: (x) => ({ ...x, caricato: true }) },
  { id: "messaggio", dove: "passo-2", titolo: "Un messaggio solo per la sede", testo: "La sede è il deposito GLS di Castel Maggiore, dove lavoriamo. Il sito ha già scritto cosa chiederle, con i numeri da chiudere. Aprilo con «Leggi il messaggio». Nella pagina vera lo copi e lo mandi. Qui le risposte le trovi nelle prossime tappe." },
  gruppo("ritiri", { titolo: "Due ritiri da chiarire", testo: "Uno non ha l'esito: può costare 15 €. Se nessuno ci è andato e non c'è un motivo, sono 100 € più 25,82 € del contratto. L'altro dice «problemi in distribuzione»: vuole il ticket, cioè la segnalazione a GLS.", sede: "Zona B1: fatto alle 16:40, l'autista non aveva messo l'esito. Lo mettiamo adesso. Zona C2: strada chiusa, ticket aperto ieri. Lo rifacciamo oggi.", fai: "La sede ha sistemato: metti la spunta «Esiti messi a posto»." }),
  gruppo("giacenze", { titolo: "Tre giacenze da aprire", testo: "Il cliente ha rifiutato il pacco, o l'indirizzo è sbagliato. Va aperta la giacenza, così chi ha spedito dice cosa fare. Se nessuno la apre: 25 € l'una.", sede: "Aperte tutte e tre. Una era già aperta, ma la stampa era di prima.", fai: "Metti la spunta «Giacenze aperte»." }),
  gruppo("consegne", { titolo: "Sei consegne da spiegare", testo: "Tre non hanno un motivo e una non ha l'esito. Due dicono «problemi in distribuzione»: per quelle serve il ticket. Tocca «Vedi quali»: il numero del palmare dice quale giro è.", sede: "Palmare 118: furgone guasto dalle 11 alle 14, ticket aperto ieri. Palmare 104: due indirizzi senza citofono. Palmare 111: consegnata, l'esito non era partito.", fai: "Metti la spunta «Motivi chiesti»." }),
  gruppo("ferme", { titolo: "Due spedizioni ferme da tre giorni", testo: "Sono uscite giovedì 7, nessuno era in casa, e da allora non si sono più viste. Dove si consegna in 24 ore, al terzo giorno costano 5 € l'una. Poi 2,50 € per ogni giorno in più. C'è una piccola tolleranza nel mese.", sede: "Trovate in fondo al deposito. Sono sui furgoni di stamattina, e si consegnano per prime.", fai: "Metti la spunta «Cercate e fatte uscire»." }),
  gruppo("nap", { titolo: "Un ritiro a vuoto", testo: "L'autista è andato, ma non c'era niente da ritirare. La prova è il foglio firmato dal cliente, il NAP. Se manca sono 25 €. Vale anche per chi non c'era o non era pronto. Con il preavviso telefonico non serve.", sede: "Il foglio c'è, firmato e leggibile.", fai: "Metti la spunta «Fogli controllati»." }),
  { id: "tempo", dove: "g-tempo", titolo: "Quello che nei file non si vede", testo: "Alcuni pacchi hanno un orario o un documento da riportare: nei file non si distinguono, quindi si chiede. L'Express 12 va consegnato entro le 12. In ritardo conta come non riuscito. Se è andato tutto bene si scrive zero.", sede: "Un Express 12 consegnato alle 12:20, per il traffico. Gli altri servizi tutti a posto.", fai: "Scrivi 1, scrivi cosa ha risposto la sede e salva.", fatto: (x) => x.g.tempo !== null && (x.g.tempo === 0 || !!x.g.risposta), perMe: (x) => ({ ...x, g: { ...x.g, tempo: 1, risposta: RISPOSTA_PROVA } }) },
  { id: "causa", dove: "causa", titolo: "Perché è andata così", testo: "Sotto il 95% la causa è obbligatoria. La merce arrivata tardi non dipende da noi. GLS ne tiene conto nelle multe per resa e ritardi, ma solo con il ticket. Un furgone che manca già la mattina invece è colpa nostra.", sede: `L'ultimo camion della merce era previsto alle 7:00 ed è arrivato alle 8:05. Il ticket è ${TICKET_PROVA}, aperto ieri. E il furgone del 118 si è fermato tre ore.`, fai: `Scegli «Merce arrivata tardi» e «Furgoni fermi». Poi scrivi il ticket ${TICKET_PROVA} e salva.`, fatto: (x) => x.g.cause.includes("linea") && x.g.cause.includes("furgoni") && !!x.g.ticket && cosaManca(situazioneProva(true), x.g).every((m) => m.passo !== 3), perMe: (x) => ({ ...x, g: { ...x.g, nota: x.g.nota || (x.g.cause.includes("altro") ? "Esempio: strada chiusa per una frana." : ""), cause: [...new Set([...x.g.cause, "linea", "furgoni"])], ticket: TICKET_PROVA } }) },
  { id: "penali", dove: "passo-4", titolo: "Una penale che non torna", testo: "Nel mandato di dicembre GLS ha messo 30 € per un Express 12 del 20 ottobre. Con quel numero lo ritroviamo nel nostro file: consegnato alle 12:08. Sono 8 minuti di ritardo, quindi 15 €: gli altri 15 si chiedono indietro. C'è tempo fino al 30 gennaio: la giornata si chiude lo stesso." },
  { id: "chiudi", dove: "passo-5", titolo: "Chiudi la giornata", testo: "Il pulsante si accende solo se non manca niente. Resta scritto chi ha chiuso e quando. Se poi arriva una stampa con altre righe, il sito riapre la giornata e lo dice.", fai: "Premi «Chiudi martedì 12 gennaio».", fatto: (x) => !!x.g.chiusaIl, perMe: (x) => { const y = tuttiPrima(x); return { ...y, g: chiudi(y.g) }; } },
];
/** Chi chiede di chiudere al posto suo si ritrova fatti anche i passi rimasti indietro. */
const tuttiPrima = (x: StatoProva): StatoProva => PASSI_PROVA.filter((p) => p.id !== "chiudi" && p.perMe && !p.fatto!(x)).reduce((y, p) => p.perMe!(y), x);
export const chiudi = (g: Giornata): Giornata => (cosaManca(situazioneProva(true), g).length ? g : { ...g, chiusaDa: IO, chiusaIl: "2027-01-13T09:00:00.000Z", foto: { affidate: oggi.affidate, consegnate: oggi.consegnate } });
/** Come sul sito vero: gli spazi in fondo non si salvano, altrimenti un testo risulterebbe sempre «non ancora salvato». */
export const pulito = <T extends object>(x: T): T => Object.fromEntries(Object.entries(x).map(([k, v]) => [k, typeof v === "string" ? v.trim() : v])) as T;
export const INIZIO_PROVA: StatoProva = { g: giornataVuota(GIORNO_PROVA), caricato: false };

// ------------------------------------------------------------------------------------------------ I CASI
export type Caso = { id: string; titolo: string; storia: string; domanda: string; opzioni: readonly [string, string, string]; giusta: 0 | 1 | 2; /** il conto, in una riga */ conto?: string; perche: string; /** cosa si fa sul sito o in sede */ fai: string; regole: readonly IdRegola[] };
export const CASI: readonly Caso[] = [
  { id: "express12", titolo: "L'Express 12 delle 12:08", storia: "Un pacco Express 12 va consegnato entro le 12:00. L'autista lo consegna alle 12:08.", domanda: "Quanto costa?", opzioni: ["Niente: sono pochi minuti", "15 €", "30 €"], giusta: 1, conto: "8 minuti di ritardo: tra 6 e 30 minuti sono 15 €.", perche: "Fino a 5 minuti non si paga niente. Da 31 minuti in poi sono 30 €. Anche se non è stato fatto, senza un buon motivo.", fai: "Al passo 2 scrivi 1 tra i servizi non riusciti, con l'ora e il perché.", regole: ["sa13"] },
  { id: "ritiro", titolo: "Il ritiro dimenticato", storia: "Alle 20 un ritiro è ancora senza esito. La sede chiama l'autista: non ci è mai andato, e non c'è un motivo.", domanda: "Quanto può costare?", opzioni: ["15 €", "100 €", "125,82 €"], giusta: 2, conto: "100 € di GLS + 25,82 € del contratto = 125,82 €.", perche: "Se il ritiro era stato fatto e mancava solo l'esito, erano 15 €. Per questo si chiede subito cosa è successo.", fai: "Al passo 2, «Ritiri da chiarire»: fai rifare il ritiro e mettere l'esito giusto.", regole: ["os07", "ritiroContratto", "os03"] },
  { id: "giacenza", titolo: "Il pacco rifiutato", storia: "Il cliente rifiuta il pacco. L'autista lo riporta in sede e nessuno fa altro.", domanda: "Cosa manca?", opzioni: ["Niente: l'esito «rifiutata» basta", "Aprire la giacenza", "Riportarlo al cliente il giorno dopo"], giusta: 1, conto: "Giacenza non aperta: 25 €.", perche: "Senza giacenza chi ha spedito non sa niente e non può dire cosa fare del pacco.", fai: "Al passo 2, «Giacenze da aprire»: falla aprire oggi e metti la spunta.", regole: ["os01", "giacenza"] },
  { id: "motivo", titolo: "Sei consegne senza motivo", storia: "Un autista chiude sei consegne come «non consegnata» e basta.", domanda: "Quanto vale la penale del contratto?", opzioni: ["Niente: può succedere", "2,58 € in tutto", "15,48 €"], giusta: 2, conto: "6 × 2,58 € = 15,48 €.", perche: "Conta ogni consegna. Con il motivo vero e l'avviso lasciato al cliente non c'è niente da pagare.", fai: "Al passo 2, «Consegne non riuscite da spiegare»: chiedi il motivo all'autista di quel palmare.", regole: ["consegnaContratto"] },
  { id: "nap", titolo: "Il ritiro a vuoto", storia: "L'autista arriva e il cliente dice che non c'è niente da ritirare. L'autista mette l'esito e va via.", domanda: "Cosa doveva farsi dare?", opzioni: ["Un foglio firmato dal cliente, il NAP", "Una foto del portone", "Niente, l'esito basta"], giusta: 0, conto: "Foglio che manca, o senza firma leggibile: 25 €.", perche: "Il foglio prova che ci siamo andati. Serve anche se il cliente non c'è o la merce non è pronta. Con il preavviso telefonico no.", fai: "Al passo 2, «Ritiri a vuoto»: chiedi alla sede se il foglio c'è.", regole: ["nap", "os08"] },
  { id: "ferma", titolo: "Il pacco dimenticato in deposito", storia: "Un pacco doveva essere consegnato giovedì. Nessuno in casa, torna in sede e nessuno lo ricarica. Siamo a martedì, terzo giorno di lavoro.", domanda: "Quanto costa, se è già finita la tolleranza del mese?", opzioni: ["2,50 €", "5 €, e 2,50 € per ogni giorno in più", "Niente fino a dieci giorni"], giusta: 1, conto: "Terzo giorno 5 €. Al quinto: 5 + 2,50 + 2,50 = 10 €.", perche: "Vale per le località servite in 24 ore. Quella merce esce per prima: prima il vecchio.", fai: "Al passo 2, «Spedizioni uscite una volta e ferme da tre giorni»: falla cercare e uscire oggi.", regole: ["fifo", "sa03", "fifoAlert"] },
  { id: "resa", titolo: "La resa che conta davvero", storia: "In un mese escono 1.000 pacchi e ne vengono consegnati 960. Altri 80 sono rimasti in deposito.", domanda: "Siamo sopra il 95% del contratto?", opzioni: ["Sì: 96%", "No: 88,9%", "No: 80%"], giusta: 1, conto: "960 ÷ (1.000 + 80) = 88,9%.", perche: "Il contratto conta anche la merce rimasta in deposito. La nostra è una stima: il numero vero lo calcola GLS.", fai: "Guarda il numero grande in testa, non solo i pacchi usciti. E fai uscire per prima la merce rimasta.", regole: ["performance"] },
  { id: "malus", titolo: "Il mese chiuso all'88%", storia: "Il mese finisce con la resa del contratto all'88%. Mettiamo che il fatturato sia di 100.000 €.", domanda: "Quanto può toglierci GLS?", opzioni: ["800 €", "3.200 €", "12.000 €"], giusta: 1, conto: "92 − 88 = 4 punti. 4 × 0,8% = 3,2%. Su 100.000 € sono 3.200 €.", perche: "Il malus parte sotto il 92%. Tra il 92% e il 95% non si perde fatturato, ma il contratto non è rispettato.", fai: "Guarda ogni mattina la resa dal primo del mese. Se scende sotto il 92%, scrivi la causa e cosa cambiate.", regole: ["malus"] },
  { id: "ticket", titolo: "La merce arrivata alle 8:05", storia: "L'ultimo camion della merce era previsto alle 7:00 ed è arrivato alle 8:05. Molti pacchi non sono usciti. In sede lo sanno tutti.", domanda: "GLS ne tiene conto nelle multe per la resa?", opzioni: ["Sì, è evidente", "Solo se c'è il ticket su ServiceNow", "No, mai"], giusta: 1, conto: "Dalle 7:00 alle 8:05 sono 65 minuti. Per GLS è un ritardo sopra i 45.", perche: "Quello che non è segnalato, per GLS non è successo. Il ticket si apre il giorno stesso.", fai: "La sede segna quei pacchi con i codici del ritardo, 9010 e 17, e fa aprire il ticket. Al passo 3 scegli «Merce arrivata tardi» e scrivi il numero.", regole: ["ticket"] },
  { id: "contesta", titolo: "La multa più alta del dovuto", storia: "Nel mandato di dicembre c'è una penale di 30 € per un Express 12. La nostra stampa dice: consegnato alle 12:08.", domanda: "Cosa facciamo?", opzioni: ["Paghiamo: il ritardo c'è stato", "Chiediamo indietro 30 €", "Chiediamo indietro 15 €, entro 30 giorni"], giusta: 2, conto: "8 minuti = 15 €. GLS ne ha messi 30: 30 − 15 = 15 €.", perche: "Si contesta solo quello che si può provare. Va mandata per PEC o raccomandata.", fai: "Al passo 4 tocca «Prepara la contestazione»: la lettera è già scritta, con la riga della stampa.", regole: ["sa13", "contestare"] },
];
