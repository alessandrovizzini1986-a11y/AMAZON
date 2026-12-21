import "server-only";
import type { SessionUser } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { stationsOperations, type AccessoPresenze } from "@/domain/presenze/operations";

/**
 * Cosa può leggere un utente nelle presenze: l'ufficio tutto, un operations solo i tracking delle sue station,
 * gli altri niente (null). Ogni azione delle presenze passa da qui: il filtro per station è sul server, non nella pagina.
 */
export function accessoLettura(user: SessionUser): AccessoPresenze | null {
  if (can(user, "presenze.view") || can(user, "costi.run")) return { tutte: true };
  if (can(user, "presenze.station")) return { tutte: false, stations: stationsOperations(user.stazioni) };
  return null;
}

/** Cosa può caricare o cambiare: l'ufficio tutto, un operations solo le sue station. */
export function accessoScrittura(user: SessionUser): AccessoPresenze | null {
  if (can(user, "presenze.run") || can(user, "costi.run")) return { tutte: true };
  if (can(user, "presenze.station")) return { tutte: false, stations: stationsOperations(user.stazioni) };
  return null;
}

/** Vero se l'accesso copre quella station. */
export const copre = (a: AccessoPresenze | null, station: string | null | undefined): boolean => !!a && (a.tutte || (!!station && (a.stations as string[]).includes(station)));
