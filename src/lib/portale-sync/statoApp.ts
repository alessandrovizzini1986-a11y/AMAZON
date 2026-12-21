import "server-only";
import { db } from "@/lib/db";
import { AZIONI_APP, statoDaRegistro, type StatoApp } from "@/domain/appAndroid";

export type { StatoApp };

/** A che punto è una persona con l'app Android del giro, per la versione che si scarica adesso (regola in `statoDaRegistro`). */
export async function statoApp(userId: string, versione = 1): Promise<StatoApp> {
  const righe = await db.auditLog.findMany({
    where: { userId, action: { in: [...AZIONI_APP] } }, orderBy: { createdAt: "desc" }, take: 200, select: { action: true, createdAt: true, meta: true },
  });
  return statoDaRegistro(righe.map((r) => ({ action: r.action, createdAt: r.createdAt, versione: Number((r.meta as { versione?: unknown } | null)?.versione) || 1 })), versione);
}
