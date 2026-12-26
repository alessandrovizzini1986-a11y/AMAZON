/**
 * Nome in italiano di un'operazione del registro attività (campo `action` di AuditLog, es. "costi.payroll").
 * Prima parte = sezione del sito, il resto = cosa è stato fatto. Se una parola non è nota resta com'è.
 * Usato da Uso del sito e dal Registro attività, così le due pagine chiamano le operazioni allo stesso modo.
 */
const AREE: Record<string, string> = {
  archivio: "Archivio file", assistente: "Assistente", auth: "Accesso", carburante: "Gasolio", carte: "Carte carburante",
  compliance: "Compliance", config: "Configurazione", consuntivo: "Dati della contabilità", controlli: "Controlli", corsi: "Corsi",
  costi: "Costo del personale", dpi: "DPI", export: "Esportazione", fatture: "Fatture", flotta: "Flotta", forecast: "Rotte previste",
  import: "Import", lavori: "Lavori del mese", officine: "Officine", orders: "Ordini", organico: "Organico", personale: "Personale", portali: "Portali",
  presenze: "Presenze", richiesta: "Richieste di modifica", segnalibri: "Segnalibri", spedizioni: "Spedire un pacco con GLS",
  telefoni: "Telefoni", telematica: "Telematica", telepass: "Telepass", training: "Training", user: "Utenti", vehicle: "Furgoni",
};

const PAROLE: Record<string, string> = {
  import: "caricamento file", carica: "caricamento", caricaCompleto: "caricamento completo", commit: "conferma caricamento",
  elimina: "eliminazione", delete: "eliminazione", togli: "tolto", salva: "salvataggio", update: "modifica", aggiorna: "aggiornamento",
  crea: "creazione", create: "creazione", add: "aggiunta", stato: "cambio stato", mostra: "password mostrata", negato: "negata",
  login: "entrata", logout: "uscita", condividi: "condivisione", condiviso: "condivisione", riservati: "file riservati",
  giustifica: "giustificazione", riapri: "riapertura", domanda: "domanda", modifica: "modifica", caso: "caso segnato",
  lezione: "lezione fatta", run: "elaborazione", storico: "storico", file: "file", password: "password", accesso: "accesso",
  bollettino: "bollettino", changePassword: "cambio password", resetPassword: "reset password", setPassword: "password impostata",
  role: "ruolo e stazione", menu: "voci di menu", monthly: "mensile", generaMese: "mese generato", template: "modello",
  festivo: "festivi", parametro: "parametro", parametri: "parametri", payroll: "payroll Amazon", payrollGls: "payroll GLS",
  riconciliazione: "riconciliazione", stima: "stima", tariffa: "tariffa", anagrafica: "anagrafica", adit: "tariffe ADIT",
  aumenti: "aumenti", variazione: "variazione", ordine: "ordine", form: "modulo", allinea: "allineamento", annulla: "annullamento",
  esporta: "esportazione", mappa: "abbinamento", schedeHr: "anagrafica HR", std: "somministrati", sviluppo: "nuova richiesta",
  testi: "testi", censimento: "censimento", codici: "codici", situazione: "situazione", luogo: "luogo", notte: "notte", sosta: "sosta del giro",
  prova: "prova", scarica: "scaricamento", areac: "Area C", rmpp: "RMPP", ztl: "ZTL", carta: "carta", dispositivo: "dispositivo",
  extra: "corso extra", dispatcher: "dispatcher", esitoOps: "esito Ops", giustificativo: "giustificativo",
  mog: "MOG", oreTracking: "ore tracking", referenti: "referenti", richieste: "richieste", verifica: "verifica", pin: "PIN",
  gls: "GLS", zucchetti: "Zucchetti", metaMese: "foglio di metà mese scaricato", invio: "tracking mandati",
};

export function nomeAzione(action: string): string {
  const [area, ...resto] = action.split(".");
  const nomeArea = AREE[area];
  if (!nomeArea) return action;
  if (resto.length === 0) return nomeArea;
  return `${nomeArea}: ${resto.map((p) => PAROLE[p] ?? p).join(", ")}`;
}
