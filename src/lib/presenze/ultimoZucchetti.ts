import "server-only";
import { db } from "@/lib/db";
import { ultimoControllo, type UltimoControllo } from "@/domain/presenze/zucchettiOps";

/**
 * L'ultimo controllo con Zucchetti fatto da un operations, letto dal registro (`registraControlloZucchetti`) e filtrato qui
 * con le sue station: di quelle degli altri, e di chi l'ha fatto, al browser non arriva niente.
 */
export async function ultimoControlloZucchetti(stations: readonly string[]): Promise<UltimoControllo | null> {
  if (!stations.length) return null;
  const righe = await db.auditLog.findMany({
    where: { action: "presenze.zucchetti.controllo", entity: "PresenzeFileCondiviso", createdAt: { gte: new Date(Date.now() - 100 * 864e5) } },
    select: { createdAt: true, meta: true }, orderBy: { createdAt: "desc" }, take: 100,
  }).catch(() => []);
  return ultimoControllo(righe.map((r) => ({ il: r.createdAt.toISOString(), meta: r.meta })), stations);
}
