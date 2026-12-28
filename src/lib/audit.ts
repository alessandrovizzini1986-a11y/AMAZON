import "server-only";
import { db } from "./db";
import type { Prisma } from "@prisma/client";
import { guardaAdesso } from "./auth";

/**
 * Audit trail obbligatorio: ogni server action che muta dati chiama audit().
 * Non è opzionale — logica di controllo interno.
 */
export async function audit(params: {
  userId: string | null;
  action: string; // es. "fine.create", "replacement.send"
  entity: string;
  entityId?: string;
  meta?: Prisma.InputJsonValue; // before/after o payload sintetico
}) {
  // «Guarda come»: uno scarico fatto dal titolare mentre guarda resta scritto a nome suo, mai a nome dell'altra persona
  const g = params.userId ? await guardaAdesso() : null, suo = !!g && params.userId === g.come;
  await db.auditLog.create({
    data: {
      userId: suo ? g.titolare : params.userId,
      action: params.action,
      entity: params.entity,
      entityId: params.entityId,
      meta: suo ? { ...(params.meta && typeof params.meta === "object" && !Array.isArray(params.meta) ? params.meta : {}), guardaCome: true } : params.meta,
    },
  });
}
