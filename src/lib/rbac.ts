import type { Role } from "@prisma/client";
import type { SessionUser } from "./auth";

/**
 * Matrice permessi RBAC — fonte unica di verità.
 * Lo scoping per stazione (RESP_MEZZI vede solo la propria) è applicato
 * nelle query tramite stationScope(); qui si decide solo il "può fare".
 */
export type Action =
  | "vehicle.view"
  | "vehicle.manage"
  | "dashboard.station"
  | "dashboard.cluster"
  | "users.manage"
  | "config.manage"
  | "import.run"
  | "audit.viewFull"
  | "export.full"
  | "orders.view"
  | "vademecum.view"
  | "officine.view"
  | "presenze.view"
  | "presenze.run"
  | "presenze.config"
  | "telepass.view"
  | "telepass.run"
  | "telepass.anagrafiche"
  | "fatture.import"
  | "fatture.registro"
  | "fatture.allinea"
  | "fatture.storico"
  | "fatture.annulla"
  | "fatturato.view"
  | "forecast.import"
  | "forecast.view"
  | "costi.view"
  | "costi.run"
  | "costi.parametri"
  | "training.view"
  | "training.admin"
  | "home.view"
  | "telefoni.view"
  | "telefoni.manage"
  | "telefoni.codici"
  | "carte.pin"
  | "spedizioni.view"
  | "compliance.view" // vedere il registro, scaricare i fac-simile, spuntare "Caricato"
  | "compliance.manage" // stati, scadenze, anagrafica, genera mese, import, mail
  | "presenze.station" // operations: i tracking delle proprie station (caricare, verificare, cambiare lo stato di un errore)
  | "gls.penali" // chi segue le penali di GLS: controllo di ogni mattina, file di GLS, mandati e contestazioni (il titolare li apre comunque)
  | "gls.costi" // i costi di GLS: costo di un pacco e di una rotta (mai Amazon, mai le paghe delle persone)
  | "gls.assenze" // malattie e infortuni degli autisti GLS in numeri: mai i nomi, mai Amazon
  | "gls.telematica" // nella pagina di un autista GLS, la giornata vista dalla telematica
  | "segnala.invia"; // mandare una richiesta di modifica dalla sua pagina, senza assistente

const MATRIX: Record<Role, Action[]> = {
  DRIVER: [
    "vehicle.view",
  ],
  RESP_MEZZI: [
    "vehicle.view",
    "vehicle.manage",
    "dashboard.station",
    "vademecum.view",
    "officine.view",
    "fatturato.view", // solo la propria station (filtro nelle query)
  ],
  // stagista dei controlli: moduli Presenze e Telepass/carburante, vademecum
  CONTROLLO: [
    "home.view",
    "vademecum.view",
    "presenze.view",
    "presenze.run",
    "telepass.view",
    "telepass.run",
    "telepass.anagrafiche",
    "fatture.import",
    "fatture.registro",
    "costi.view",
    "costi.run",
    "costi.parametri",
  ],
  // chi fornisce i documenti del Compliance Tool: solo il registro
  COMPLIANCE: [
    "compliance.view",
  ],
  // operation supervisor: solo i tracking delle sue station (User.stazioni) e le richieste di modifica. Niente permessi
  // dell'ufficio (presenze.view, presenze.run): così nessuna azione del fine mese, del MOG o della configurazione gli risponde
  OPERATIONS: [
    "presenze.station",
    "segnala.invia",
  ],
  // chi segue le penali di GLS (src/domain/gls/accessoPenali.ts). Niente permessi dell'ufficio, come sopra
  GLS_PENALI: [
    "gls.penali",
    "segnala.invia",
  ],
  GLS_COMPLETO: [
    "gls.penali",
    "gls.costi",
    "gls.assenze",
    "gls.telematica",
    "segnala.invia",
  ],
  // stagista in training: solo il percorso e il vademecum
  STAGISTA: [
    "vademecum.view",
    "training.view",
  ],
  ADMIN: [
    "home.view",
    "segnala.invia", // dal 30/12/2026: una richiesta scritta a mano, oltre all'assistente
    "vehicle.view",
    "vehicle.manage",
    "dashboard.station",
    "dashboard.cluster",
    "users.manage",
    "config.manage",
    "import.run",
    "audit.viewFull",
    "export.full",
    "orders.view",
    "vademecum.view",
    "officine.view",
    "presenze.view",
    "presenze.run",
    "presenze.config",
    "telepass.view",
    "telepass.run",
    "telepass.anagrafiche",
    "fatture.import",
    "fatture.registro",
    "fatture.allinea",
    "fatture.storico",
    "fatture.annulla",
    "fatturato.view",
    "forecast.import",
    "forecast.view",
    "costi.view",
    "costi.run",
    "costi.parametri",
    "training.view",
    "training.admin",
    "telefoni.view",
    "telefoni.manage",
    "telefoni.codici",
    "carte.pin",
    "spedizioni.view",
    "compliance.view",
    "compliance.manage",
  ],
};

export function can(user: Pick<SessionUser, "role">, action: Action): boolean {
  return MATRIX[user.role].includes(action);
}

/** Lancia se l'utente non ha il permesso — da usare in testa a ogni server action. */
export function assertCan(user: Pick<SessionUser, "role">, action: Action) {
  if (!can(user, action)) {
    throw new Error(`Permesso negato: ${action} non consentito al ruolo ${user.role}`);
  }
}

/**
 * Filtro Prisma per lo scoping stazione.
 * ADMIN → nessun filtro (vista cluster); altri ruoli → solo propria stazione.
 */
export function stationScope(user: SessionUser): { stationId?: string } {
  if (user.role === "ADMIN") return {};
  if (!user.stationId) throw new Error("Utente senza stazione assegnata");
  return { stationId: user.stationId };
}
