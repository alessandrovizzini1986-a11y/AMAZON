import "server-only";
import { db } from "./db";
import type { InfoImpostazione } from "@/domain/impostazioni";

/**
 * Configurazione applicativa — ZERO valori hardcoded nel codice.
 * Tutte le soglie/coefficienti vivono in AppConfig, modificabili da Admin.
 * I DEFAULTS servono solo per il primo bootstrap del DB (seed) e come
 * fallback se una chiave viene cancellata per errore.
 * `nome` e `gruppo` servono alla pagina Configurazione: una chiave nuova deve averli.
 */
export const CONFIG_DEFAULTS: Record<
  string,
  InfoImpostazione & { value: string; type: "number" | "number[]" | "string" | "string[]" | "boolean"; description: string }
> = {
  "appalto.nonAmazon.stationCodes": {
    nome: "Station che non sono di Amazon", gruppo: "GLS e gli altri appalti",
    value: "[\"GLS\"]",
    type: "string[]",
    description: "Station che non sono di Amazon, per esempio GLS: i totali si dividono così",
  },
  "archivio.riservati.utenti": {
    nome: "Chi vede i file riservati dell'archivio", gruppo: "Chi fa cosa",
    value: "[]",
    type: "string[]",
    description: "Chi, oltre al titolare, vede i file riservati dell'archivio: buste, costi del personale, telefoni, GLS",
  },
  "carenza.sedi.attive": {
    nome: "Station dove la carenza di malattia si riduce", gruppo: "Malattia",
    value: "[\"DER1\"]",
    type: "string[]",
    description: "I primi giorni di malattia (la carenza) pagati meno dalla quarta malattia breve dell'anno accanto a un riposo (contratto Logistica, art. 54 bis): le station dove l'ufficio paghe lo fa già, dopo la verifica con i sindacati. Lì un pagamento pieno è un caso da verificare; nelle altre il sito dice solo quanto varrebbe",
  },
  "fatture.aumento.2027": {
    nome: "Prezzi nuovi scritti da Amazon, dal 1° gennaio 2027", gruppo: "Tariffe di Amazon",
    value: "[\"Standard Parcel - Block of 7 Hours 48 Minutes=284,47\"]",
    type: "string[]",
    description: "Il nome della rotta come è scritto in fattura, uguale, il prezzo senza IVA. Il sito controlla che dal 1° gennaio Amazon paghi questi prezzi, arretrato compreso",
  },
  "flotta.targhe.corrette": {
    nome: "Targhe scritte male nella Lista Targhe", gruppo: "Lista Targhe",
    value: "[]",
    type: "string[]",
    description: "Come vanno lette le targhe che nella Lista Targhe sono scritte male, così il sito non crea un doppione. Prima la targa sbagliata, poi quella giusta: [\"AA000AA=AA111AA\"]",
  },
  "flotta.riconsegne.destinatario": {
    nome: "Il nome nel saluto del messaggio", gruppo: "Riconsegne dei furgoni",
    value: "",
    type: "string",
    description: "Il nome di chi segue le restituzioni, nel saluto del messaggio WhatsApp («Ciao …») di Furgoni da restituire. Vuoto = saluto senza nome",
  },
  "flotta.riconsegne.whatsapp": {
    nome: "Il numero WhatsApp di chi segue le restituzioni", gruppo: "Riconsegne dei furgoni",
    value: "",
    type: "string",
    description: "Il numero WhatsApp di chi segue le restituzioni, con il prefisso e senza spazi, per esempio 39333… Vuoto = la chat la scegli tu ogni volta",
  },
  "forecast.promemoria.utenti": {
    nome: "Promemoria delle rotte previste, ogni venerdì", gruppo: "Chi riceve gli avvisi",
    value: "[]",
    type: "string[]",
    description: "Chi riceve ogni venerdì l'avviso di scaricare i forecast Next e Same, salvarli su SharePoint e caricarli in Amazon → Rotte previste",
  },
  "telematica.case.station": {
    nome: "Station controllate", gruppo: "Furgoni la notte a casa",
    value: "[\"DER2\",\"GLS\"]",
    type: "string[]",
    description: "Station dove si controlla se i furgoni passano la notte a casa di un lavoratore. Via e comune vengono dalle buste",
  },
  "telematica.case.raggioMetri": {
    nome: "Quanto è vicina una «via vicina», in metri", gruppo: "Furgoni la notte a casa",
    value: "100",
    type: "number",
    description: "Conta anche una via vicina a quella di casa, entro questi metri (0 = solo la stessa via). Le vie si cercano sulla mappa solo come via e comune",
  },
  "telematica.soste.station": {
    nome: "Station controllate durante il giro", gruppo: "Soste del giro",
    value: "[\"GLS\"]",
    type: "string[]",
    description: "Station dove si cercano le soste durante il giro (Mezzi → Dove sono i furgoni → Soste del giro). Solo per GLS si sa chi guidava, dal log giornaliero: per una station Amazon escono solo le soste lunghe, senza autista",
  },
  "telematica.soste.casaMinuti": {
    nome: "Sosta vicino a casa: da quanti minuti", gruppo: "Soste del giro",
    value: "20",
    type: "number",
    description: "Da quanti minuti conta una sosta nella via di casa di chi guidava (o in una via vicina)",
  },
  "telematica.soste.casaMetri": {
    nome: "Sosta vicino a casa: entro quanti metri", gruppo: "Soste del giro",
    value: "100",
    type: "number",
    description: "Conta anche una via vicina a quella di casa entro questi metri (0 = solo la stessa via). Valgono solo le vie già cercate sulla mappa",
  },
  "telematica.soste.lungaMinuti": {
    nome: "Sosta lunga: da quanti minuti", gruppo: "Soste del giro",
    value: "75",
    type: "number",
    description: "Da quanti minuti una sosta lontano da casa, dal deposito, dai parcheggi e dalle officine è «lunga»",
  },
  "telefoni.censimento.utenti": {
    nome: "Censimento delle SIM", gruppo: "Chi riceve gli avvisi",
    value: "[]",
    type: "string[]",
    description: "Chi, oltre al titolare, riceve ogni 6 mesi (14 dicembre e 14 giugno) l'avviso di rifare il censimento delle SIM con le station",
  },
  "portale.utenti": {
    nome: "Chi fa il giro", gruppo: "Giro del portale Amazon",
    value: "[]",
    type: "string[]",
    description: "Chi, oltre al titolare, fa il giro del portale (pagina Rotte fatte) e riceve il promemoria",
  },
  "portale.orarioGiro": {
    nome: "Ora del promemoria", gruppo: "Giro del portale Amazon",
    value: "14:00",
    type: "string",
    description: "A che ora il sito ricorda di fare il giro del portale. Scrivila così: 14:00",
  },
  "portale.budgetChiamate": {
    nome: "Quante letture al massimo per giro", gruppo: "Giro del portale Amazon",
    value: "300",
    type: "number",
    description: "Quante letture al massimo in un giro, una ogni secondo e mezzo: 300 = circa 8 minuti. Il resto va al giro dopo",
  },
  "portale.sogliaPacchi": {
    nome: "Da quanti pacchi una rotta conta", gruppo: "Giro del portale Amazon",
    value: "10",
    type: "number",
    description: "Una rotta Next conta tra quelle fatte se ha più di questi pacchi consegnati, come le paga Amazon",
  },
  "portale.harmony": {
    nome: "Rotte e km pagati (Harmony) nel giro", gruppo: "Giro del portale Amazon",
    value: "prova",
    type: "string",
    description: "Le rotte e i km pagati, dallo ZIP dell'Esportazione settimanale. prova = il giro li legge e li mostra in Rotte fatte senza salvarli; attivo = li salva da solo; spento = non li legge, e lo ZIP si carica a mano",
  },
  "portale.stazioni": {
    nome: "Station da scaricare", gruppo: "Giro del portale Amazon",
    value: "[]",
    type: "string[]",
    description: "Le station da scaricare nel giro. Vuoto = quelle con pacchi negli ultimi 60 giorni",
  },
  "completezza.responsabili": {
    nome: "Chi deve dare ogni dato", gruppo: "Chi fa cosa",
    value: "[]",
    type: "string[]",
    description: "Chi deve dare ogni dato, una riga per dato scritta «id: nome» (id: presenze-sic, presenze-std, presenze-gls, buste-sic, buste-std, fatturato, portale, carburante, pedaggi, telematica, consuntivo, adit, payroll, harmony, incentivi, certificati, ore-adecco, mandati-gls, file-gls). Il giro del portale, se manca, tocca a chi lo fa",
  },
  "presenze.solleciti.utenti": {
    nome: "Solleciti del tracking", gruppo: "Chi riceve gli avvisi",
    value: "[]",
    type: "string[]",
    description: "Chi, oltre al titolare, riceve i solleciti del tracking: dal 1° al 5 del mese per il mese scorso, dal 20 per il file di metà mese",
  },
  "tour.novita.utenti": {
    nome: "Visita guidata delle novità", gruppo: "Chi riceve gli avvisi",
    value: "[]",
    type: "string[]",
    description: "A chi, oltre al titolare e a chi fa il giro del portale, il giro delle novità parte da solo al prossimo accesso. Tutti lo possono rifare da Aiuto → Tour del sito",
  },
  "richieste.utenti": {
    nome: "Chi può chiedere modifiche al sito", gruppo: "Chi fa cosa",
    value: "[]",
    type: "string[]",
    description: "Chi, oltre al titolare, può chiedere modifiche al sito da «Chiedi», in alto. Le sue richieste aspettano il sì del titolare",
  },
  "gls.rotte.pdaFuori": {
    nome: "Palmari che non contano come rotte", gruppo: "GLS e gli altri appalti",
    value: "[770,775,780]",
    type: "number[]",
    description: "I codici dei palmari (PDA) che nei mandati non contano come rotte: di solito le motrici di terzi. Il PDA 0 è fuori comunque. Cambia le rotte di «Com'è andata GLS» e i costi per rotta di GLS",
  },
  "gls.rotte.pdaStessoCamion": {
    nome: "Palmari di un camion già uscito", gruppo: "GLS e gli altri appalti",
    value: "[900,950]",
    type: "number[]",
    description: "I codici dei palmari (PDA) dedicati a un cliente, usati da un camion già uscito con il suo palmare: dal 1° gennaio 2027 non contano come un'altra rotta, ma i loro ritiri restano nei totali. Oggi 900 (Spandex) e 950 (Top Paraf)",
  },
  "gls.mezzi.furgoni": {
    nome: "Targhe da contare come furgoni", gruppo: "GLS e gli altri appalti",
    value: "[]",
    type: "string[]",
    description: "Targhe uscite con un palmare di GLS che non sono tra i mezzi del sito: il titolare ha detto di contarle come furgoni in «Com'è andata GLS»",
  },
  "gls.zone.titolare": {
    nome: "Titolare di una zona GLS: quante giornate", gruppo: "GLS e gli altri appalti",
    value: "50",
    type: "number",
    description: "Chi fa almeno questa percentuale delle giornate di una zona ne è il titolare, in «Zone di GLS». Servono anche dieci giornate",
  },
  "gls.zone.sostituto": {
    nome: "Sostituto di una zona GLS: quante giornate", gruppo: "GLS e gli altri appalti",
    value: "15",
    type: "number",
    description: "Il secondo che va di più in una zona ne è il sostituto se fa almeno questa percentuale delle giornate",
  },
  "gls.zone.jolly": {
    nome: "Jolly di GLS: quante giornate nella stessa zona", gruppo: "GLS e gli altri appalti",
    value: "40",
    type: "number",
    description: "Un jolly va in almeno quattro zone, e in nessuna passa più di questa percentuale delle sue giornate",
  },
  "gasolio.tessere.utenti": {
    nome: "Operations che aprono le tessere del gasolio", gruppo: "Chi fa cosa",
    value: "[]",
    type: "string[]",
    description: "Gli Operations che aprono anche «Tessere del gasolio da controllare»: vedono e caricano i fogli dei giri di tutte le station. Togli il nome per richiuderla",
  },
  "gls.tariffa.utenti": {
    nome: "Chi vede la proposta di tariffa GLS", gruppo: "GLS e gli altri appalti",
    value: "[]",
    type: "string[]",
    description: "Chi, oltre al titolare, apre la pagina «Proposta di tariffa GLS» e scarica il suo Excel. Vale solo per chi segue GLS e vede i costi. Gli altri file della trattativa restano chiusi",
  },
  "gls.file.utenti": {
    nome: "Chi carica i file di GLS", gruppo: "GLS e gli altri appalti",
    value: "[]",
    type: "string[]",
    description: "Chi, oltre al titolare, carica ogni giorno i file di GLS (mandato, consegne, ritiri, log, report) in GLS → Carica i file GLS",
  },
  "widget.attivo": {
    nome: "Riquadro acceso o spento", gruppo: "Widget del telefono",
    value: "true",
    type: "boolean",
    description: "Mostra i conteggi dei furgoni nel riquadro del telefono, a chiunque abbia l'indirizzo: quanti ci sono, si muovono, sono in officina, sono senza segnale. Mai targhe, posizioni, persone o importi. true = acceso, false = spento",
  },
};

export async function getConfigRaw(key: string): Promise<string> {
  const row = await db.appConfig.findUnique({ where: { key } });
  if (row) return row.value;
  const def = CONFIG_DEFAULTS[key];
  if (!def) throw new Error(`Chiave di configurazione sconosciuta: ${key}`);
  return def.value;
}

export async function getConfigNumber(key: string): Promise<number> {
  const v = Number(await getConfigRaw(key));
  if (Number.isNaN(v)) throw new Error(`Config ${key} non è un numero valido`);
  return v;
}

export async function getConfigNumberArray(key: string): Promise<number[]> {
  const parsed = JSON.parse(await getConfigRaw(key));
  if (!Array.isArray(parsed) || parsed.some((n) => typeof n !== "number")) {
    throw new Error(`Config ${key} non è un array di numeri valido`);
  }
  return parsed;
}

export async function getConfigStringArray(key: string): Promise<string[]> {
  const parsed = JSON.parse(await getConfigRaw(key));
  if (!Array.isArray(parsed) || parsed.some((s) => typeof s !== "string")) {
    throw new Error(`Config ${key} non è un array di stringhe valido`);
  }
  return parsed;
}

/** Inserisce le chiavi mancanti con i default (bootstrap/seed). */
export async function ensureConfigDefaults() {
  // legge le chiavi presenti e crea solo quelle che mancano, in una sola scrittura
  const presenti = new Set((await db.appConfig.findMany({ select: { key: true } })).map((c) => c.key));
  const mancanti = Object.entries(CONFIG_DEFAULTS).filter(([key]) => !presenti.has(key));
  if (mancanti.length === 0) return;
  await db.appConfig.createMany({
    data: mancanti.map(([key, def]) => ({ key, value: def.value, type: def.type, description: def.description })),
    skipDuplicates: true,
  });
}
