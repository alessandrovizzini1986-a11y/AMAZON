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
    description: "Codici stazione che appartengono ad appalti diversi da Amazon (es. GLS) — usato per separare i subtotali per appalto in dashboard",
  },
  "archivio.riservati.utenti": {
    nome: "Chi vede i file riservati dell'archivio", gruppo: "Chi fa cosa",
    value: "[]",
    type: "string[]",
    description: "Utenti (id) che, oltre al super admin, vedono i file riservati dell'archivio condiviso (buste, costi del personale, telefoni, GLS)",
  },
  "carenza.sedi.attive": {
    nome: "Station dove la carenza di malattia si riduce", gruppo: "Malattia",
    value: "[\"DER1\"]",
    type: "string[]",
    description: "Carenza di malattia (CCNL Logistica, art. 54 bis): le station dove la riduzione dal quarto evento è applicata (serve la verifica con i sindacati del territorio). Lì un pagamento pieno è un caso da verificare; nelle altre il sito dice solo quanto varrebbe attivarla",
  },
  "flotta.riconsegne.destinatario": {
    nome: "Il nome nel saluto del messaggio", gruppo: "Riconsegne dei furgoni",
    value: "",
    type: "string",
    description: "Riconsegne dei furgoni (Mezzi → Furgoni da restituire): il nome di chi segue le restituzioni, messo nel saluto del messaggio WhatsApp («Ciao …»). Vuoto = saluto senza nome",
  },
  "flotta.riconsegne.whatsapp": {
    nome: "Il numero WhatsApp di chi segue le restituzioni", gruppo: "Riconsegne dei furgoni",
    value: "",
    type: "string",
    description: "Riconsegne dei furgoni: numero WhatsApp di chi segue le restituzioni, con il prefisso e senza spazi (es. 39333…). Vuoto = «Apri WhatsApp» fa scegliere la chat",
  },
  "forecast.promemoria.utenti": {
    nome: "Promemoria del forecast, ogni venerdì", gruppo: "Chi riceve gli avvisi",
    value: "[]",
    type: "string[]",
    description: "Utenti (id) che ogni venerdì ricevono l'avviso di scaricare i forecast Next e Same, salvarli su SharePoint e caricarli in Amazon → Rotte previste",
  },
  "telematica.case.station": {
    nome: "Station controllate", gruppo: "Furgoni la notte a casa",
    value: "[\"DER2\",\"GLS\"]",
    type: "string[]",
    description: "Station dove si controlla se i furgoni passano la notte a casa di un lavoratore (indirizzi da via e comune delle buste)",
  },
  "telematica.case.raggioMetri": {
    nome: "Quanto è vicina una «via vicina», in metri", gruppo: "Furgoni la notte a casa",
    value: "100",
    type: "number",
    description: "Furgoni la notte a casa: conta anche una via vicina a quella di casa entro questi metri (0 = solo la stessa via). Le vie si cercano sulla mappa solo come via e comune",
  },
  "telematica.soste.station": {
    nome: "Station controllate durante il giro", gruppo: "Soste del giro",
    value: "[\"GLS\"]",
    type: "string[]",
    description: "Station dove si cercano le soste durante il giro (Mezzi → Dove sono i furgoni → Soste del giro). Solo per GLS si sa chi guidava, dal log giornaliero: per una station Amazon si trovano solo le soste lunghe, senza autista",
  },
  "telematica.soste.casaMinuti": {
    nome: "Sosta vicino a casa: da quanti minuti", gruppo: "Soste del giro",
    value: "20",
    type: "number",
    description: "Soste durante il giro: da quanti minuti conta una sosta nella via di casa di chi guidava (o in una via vicina)",
  },
  "telematica.soste.casaMetri": {
    nome: "Sosta vicino a casa: entro quanti metri", gruppo: "Soste del giro",
    value: "100",
    type: "number",
    description: "Soste durante il giro: conta anche una via vicina a quella di casa entro questi metri (0 = solo la stessa via). Valgono solo le vie già cercate sulla mappa",
  },
  "telematica.soste.lungaMinuti": {
    nome: "Sosta lunga: da quanti minuti", gruppo: "Soste del giro",
    value: "75",
    type: "number",
    description: "Soste durante il giro: da quanti minuti una sosta lontano da casa, dal deposito, dai parcheggi e dalle officine è «lunga»",
  },
  "telefoni.censimento.utenti": {
    nome: "Censimento delle SIM", gruppo: "Chi riceve gli avvisi",
    value: "[]",
    type: "string[]",
    description: "Utenti (id) che, oltre al super admin, ricevono ogni 6 mesi (14 dicembre e 14 giugno) l'avviso di rifare il censimento delle SIM con le station",
  },
  "portale.utenti": {
    nome: "Chi fa il giro", gruppo: "Giro del portale Amazon",
    value: "[]",
    type: "string[]",
    description: "Utenti (id) che, oltre al super admin, fanno il giro del portale Amazon dal sito (pagina Rotte fatte) e ricevono il promemoria",
  },
  "portale.orarioGiro": {
    nome: "Ora del promemoria", gruppo: "Giro del portale Amazon",
    value: "14:00",
    type: "string",
    description: "Ora (italiana, HH:MM) in cui il sito ricorda di fare il giro del portale Amazon: rotte di oggi contro il forecast e dati mancanti",
  },
  "portale.budgetChiamate": {
    nome: "Quante letture al massimo per giro", gruppo: "Giro del portale Amazon",
    value: "300",
    type: "number",
    description: "Giro del portale Amazon: quante chiamate al massimo per giro (una ogni 1,5 secondi: 300 = circa 8 minuti). Il resto va al giro dopo",
  },
  "portale.sogliaPacchi": {
    nome: "Da quanti pacchi una rotta conta", gruppo: "Giro del portale Amazon",
    value: "10",
    type: "number",
    description: "Rotte contro forecast: una rotta next day conta se ha più di questi pacchi consegnati (come le paga Amazon)",
  },
  "portale.harmony": {
    nome: "Rotte e km pagati (Harmony) nel giro", gruppo: "Giro del portale Amazon",
    value: "prova",
    type: "string",
    description: "Harmony nel giro del portale Amazon (ZIP dell'Esportazione settimanale, rotte e km pagati): prova = il giro lo legge e mostra i numeri in Rotte fatte senza salvarli; attivo = li salva da solo; spento = non lo legge (resta il caricamento a mano)",
  },
  "portale.stazioni": {
    nome: "Station da scaricare", gruppo: "Giro del portale Amazon",
    value: "[]",
    type: "string[]",
    description: "Station del portale Amazon da scaricare nel giro (vuoto = quelle con volumi negli ultimi 60 giorni)",
  },
  "completezza.responsabili": {
    nome: "Chi deve dare ogni dato", gruppo: "Chi fa cosa",
    value: "[]",
    type: "string[]",
    description: "Registro di completezza: chi deve dare ogni dato, una riga «id: nome» (id: presenze-sic, presenze-std, presenze-gls, buste-sic, buste-std, fatturato, portale, carburante, pedaggi, telematica, consuntivo, adit, payroll, harmony, incentivi, certificati, ore-adecco, mandati-gls, file-gls). Il giro del portale, se manca, è di chi è in portale.utenti",
  },
  "presenze.solleciti.utenti": {
    nome: "Solleciti del tracking", gruppo: "Chi riceve gli avvisi",
    value: "[]",
    type: "string[]",
    description: "Utenti (id) che, oltre al super admin, ricevono i solleciti a gradini del tracking delle presenze (dal 1° al 5 del mese per il mese scorso, dal 20 per il file di metà mese)",
  },
  "tour.novita.utenti": {
    nome: "Giro delle novità del sito", gruppo: "Chi riceve gli avvisi",
    value: "[]",
    type: "string[]",
    description: "Utenti (id) a cui il giro delle novità del sito parte da solo al prossimo accesso, oltre al super admin e a chi fa il giro del portale (portale.utenti). Tutti lo possono rifare da Aiuto → Tour del sito",
  },
  "richieste.utenti": {
    nome: "Chi può chiedere modifiche al sito", gruppo: "Chi fa cosa",
    value: "[]",
    type: "string[]",
    description: "Utenti (id) che, oltre al super admin, possono chiedere modifiche al sito dalla chat dell'assistente: le loro richieste aspettano l'approvazione del super admin",
  },
  "gls.rotte.pdaFuori": {
    nome: "Palmari che non contano come rotte", gruppo: "GLS e gli altri appalti",
    value: "[770,775,780]",
    type: "number[]",
    description: "Rotte GLS dai mandati: i PDA (codici dei palmari) che non contano come rotte. Di base le motrici di terzi; il PDA 0 è fuori comunque. Cambia le rotte di «Com'è andata GLS» e i costi per rotta di GLS",
  },
  "gls.mezzi.furgoni": {
    nome: "Targhe da contare come furgoni", gruppo: "GLS e gli altri appalti",
    value: "[]",
    type: "string[]",
    description: "Targhe uscite con un palmare di GLS che non sono nell'anagrafica dei mezzi e che il titolare ha detto di contare come furgoni («Com'è andata GLS», divisione per mezzo)",
  },
  "gls.file.utenti": {
    nome: "Chi carica i file di GLS", gruppo: "GLS e gli altri appalti",
    value: "[]",
    type: "string[]",
    description: "Utenti (id) che, oltre al super admin, caricano ogni giorno i file di GLS (mandato, consegne, ritiri, log, report) in GLS → Carica i file GLS",
  },
  "widget.attivo": {
    nome: "Widget acceso o spento", gruppo: "Widget del telefono",
    value: "true",
    type: "boolean",
    description: "Widget del telefono: true = /api/widget/flotta dà, senza login, quanti furgoni ci sono, si muovono, sono in officina o senza segnale per station (mai targhe, posizioni, persone o importi); false = spento",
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
