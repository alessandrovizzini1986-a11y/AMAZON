import "server-only";
import { db } from "@/lib/db";
import { giornoUltimaLista } from "@/domain/flotta/ultimaLista";

/**
 * Quando è stata applicata al sito l'ultima Lista Targhe, dalla pagina «Aggiorna da Lista Targhe» o dalla sessione
 * (`scripts/riconcilia-flotta-neon.mts`). Dal registro delle attività: poche righe, le più recenti.
 */
export async function ultimaListaTarghe(): Promise<Date | null> {
  return giornoUltimaLista(await db.auditLog.findMany({ where: { entity: "Vehicle", action: { in: ["flotta.aggiorna", "flotta.riconciliazione"] } }, orderBy: { createdAt: "desc" }, take: 5, select: { action: true, meta: true, createdAt: true } }));
}
