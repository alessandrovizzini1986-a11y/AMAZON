/**
 * Registro attività in parole (prompt «sito intelligente», fase 5): il tipo di dato e i dettagli di ogni operazione
 * detti in italiano, al posto dei nomi del programma e del JSON. Il JSON resta in fondo, per chi lo vuole.
 * Una chiave che non è qui resta com'è: niente si nasconde.
 */
export const NOME_DATO: Record<string, string> = {
  User: "Utente", PresenzeRichiesta: "Richiesta delle presenze", TelematicaGiorno: "Telematica di un giorno", PresenzeFile: "File delle presenze",
  ForecastFile: "File del forecast", PresenzeRisultato: "Risultato delle presenze", PresenzeFileCondiviso: "File delle presenze condiviso",
  Assistente: "Assistente", CorsoProgresso: "Avanzamento di un corso", FileCondiviso: "File condiviso", AmazonInvoice: "Fattura Amazon",
  Vehicle: "Mezzo", TelematicaProva: "Prova della telematica", GattinoCensimento: "Gattino del censimento", AmazonInvoiceLine: "Riga di fattura Amazon",
  TrackingPersonaMese: "Tracking del mese", Sim: "SIM", StimaCosti: "Stima dei costi", ControlloCaso: "Caso di un controllo", PortaleCredenziale: "Credenziale di un portale",
  RichiestaSviluppo: "Richiesta di modifica", ComplianceRiga: "Documento Compliance", CartaCarburante: "Carta carburante", PortaleImport: "Giro del portale Amazon",
  FleetOrder: "Ordine", Export: "Esportazione", Riconciliazione: "Riconciliazione", GlsBollettino: "Bollettino GLS", TelepassRun: "Elaborazione Telepass",
  TelepassDispositivo: "Dispositivo Telepass", Assignment: "Assegnazione", SimCensimento: "Censimento delle SIM", AditRiga: "Riga ADIT", AditGlsRiga: "Riga ADIT di GLS", ForecastClasseMap: "Classi del forecast",
  Parametro: "Parametro dei costi", PresenzeRun: "Elaborazione delle presenze", Q8Run: "Elaborazione Q8", AzioneAssistente: "Azione dell'assistente",
  AnagraficaCDL: "Anagrafica CDL", Pagina: "Pagina", ReplacementCase: "Sostituzione di un mezzo", NotteFuoriBase: "Notte fuori base", SostaGiro: "Sosta del giro", FlottaCostoMese: "Costo della flotta del mese",
  CorsoBlocco: "Blocco di un corso", MogEsito: "Esito MOG", Damage: "Danno", MogVariazione: "Variazione MOG", TelematicaLuogo: "Luogo della telematica", MogContratto: "Contratto MOG",
  Festivo: "Festivo", PresenzeReferente: "Referente delle presenze", PayrollRiga: "Riga del payroll", Q8Transazione: "Rifornimento Q8", Telefono: "Telefono",
  AppConfig: "Impostazione", Segnalibro: "Segnalibro", DecisioneCoda: "Decisione della coda", NoleggioFatturaRiga: "Riga di fattura del noleggio",
  ConsuntivoRiga: "Riga della contabilità", StdContratto: "Contratto STD", OrganicoScheda: "Scheda HR", BustaCedolino: "Cedolino", ConnettoreClaude: "Connettore per Claude",
  LavoroDelMese: "Lavoro del mese", MandatoSanzione: "Penali di GLS", GlsGiornata: "Controllo di ogni mattina GLS", TariffaFile: "File della tariffa GLS", TariffaNota: "Appunto sulla tariffa GLS", TariffaProva: "Prova del simulatore GLS",
};

const ETICHETTA: Record<string, string> = {
  righe: "righe", stati: "stati", nome: "nome", file: "file", errori: "errori", giorno: "giorno", mezzi: "mezzi", fonte: "fonte", linea: "linea",
  mese: "mese", pagina: "pagina", nota: "nota", esito: "esito", originale: "nome originale", station: "station", size: "dimensione", mesi: "mesi",
  sostituiti: "sostituiti", nuove: "nuove", kind: "tipo di file", stations: "station", sparite: "sparite", riaperte: "riaperte", trovate: "trovate",
  ms: "durata (millisecondi)", tokenUscita: "parole scritte dall'assistente", giri: "giri", tokenEntrata: "parole lette dall'assistente", modello: "modello",
  tentativi: "tentativi", riservato: "riservato", dimensione: "dimensione", sezione: "sezione", nonMappate: "non abbinate", settimane: "settimane",
  giaPresenti: "già presenti", fatture: "fatture", nuovi: "nuovi", totali: "totali", riuscite: "riuscite", totale: "totale", popolazione: "popolazione",
  registrate: "registrate", email: "email", stato: "stato", sostituite: "sostituite", blocchi: "blocchi", accesa: "accesa", numero: "numero",
  trovati: "trovati", numeri: "numeri", esportateNonPresenti: "esportate ma non presenti", righeNumeroVuoto: "righe senza numero", crea: "creati",
  aggiorna: "aggiornati", before: "prima", scartate: "scartate", riattiva: "riattivati", after: "dopo", daVerificare: "da verificare", titolo: "titolo",
  fontePdf: "PDF di origine", foglio: "foglio", senzaNumero: "senza numero", portale: "portale", tipo: "tipo", dismetti: "dismessi", allegati: "allegati",
  anomalie: "anomalie", aggiornati: "aggiornati", azione: "azione", giorni: "giorni", codice: "codice", messaggio: "messaggio", dove: "dove", anno: "anno",
  versione: "versione", valore: "valore", chiave: "chiave", motivo: "motivo",
  finoA: "fino al", persone: "persone", badgebox: "persone nel controllo Badgebox", orari: "orari scritti", controlli: "cosa si è potuto controllare", malattie: "malattie", timbrature: "timbrature", orario: "orario di contratto",
  guardaCome: "guardando il sito come un'altra persona", quante: "quante", formato: "formato", mancano: "file che mancavano", destinatario: "a chi", segnato: "segnato", cosa: "cosa", gruppo: "gruppo", fatto: "fatto", cause: "cause", ticket: "ticket",
};

const ISO = /^\d{4}-\d{2}-\d{2}(T[\d:.]+Z?)?$/;
const it = (d: string) => (d.length > 10 ? new Date(d).toLocaleString("it-IT", { timeZone: "Europe/Rome", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }) : `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`);

/** Un valore in parole: numeri all'italiana, sì/no, date in gg/mm/aaaa, elenchi contati con i primi tre. */
export function valoreLeggibile(v: unknown): string {
  if (v === null || v === undefined || v === "") return "—";
  if (typeof v === "boolean") return v ? "sì" : "no";
  if (typeof v === "number") return v.toLocaleString("it-IT", { useGrouping: "always" });
  if (typeof v === "string") return ISO.test(v) ? it(v) : v;
  if (Array.isArray(v)) {
    if (!v.length) return "nessuno";
    const semplici = v.every((x) => typeof x !== "object" || x === null);
    return semplici ? `${v.length}: ${v.slice(0, 3).map(valoreLeggibile).join(", ")}${v.length > 3 ? "…" : ""}` : `${v.length} elementi`;
  }
  if (typeof v === "object") {
    const e = Object.entries(v as Record<string, unknown>);
    return e.slice(0, 4).map(([k, x]) => `${ETICHETTA[k] ?? k} ${typeof x === "object" && x !== null ? "…" : valoreLeggibile(x)}`).join(", ") + (e.length > 4 ? "…" : "");
  }
  return String(v);
}

/** I dettagli di un'operazione, una riga per voce. */
export function descriviMeta(meta: unknown): { etichetta: string; valore: string }[] {
  if (meta === null || meta === undefined) return [];
  if (typeof meta !== "object" || Array.isArray(meta)) return [{ etichetta: "dettagli", valore: valoreLeggibile(meta) }];
  return Object.entries(meta as Record<string, unknown>).map(([k, v]) => ({ etichetta: ETICHETTA[k] ?? k, valore: valoreLeggibile(v) }));
}
