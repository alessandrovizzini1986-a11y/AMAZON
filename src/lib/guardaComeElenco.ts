import "server-only";
import { db } from "./db";
import type { SessionUser } from "./auth";
import { siPuoGuardare } from "@/domain/guardaCome";

/** Le persone che il titolare può guardare. Per tutti gli altri l'elenco è vuoto e i pulsanti non ci sono. */
export async function personeDaGuardare(user: Pick<SessionUser, "superAdmin">): Promise<{ id: string; nome: string }[]> {
  if (!user.superAdmin) return [];
  try {
    const u = await db.user.findMany({ where: { active: true, role: { in: ["GLS_PENALI", "GLS_COMPLETO"] } }, orderBy: [{ firstName: "asc" }, { lastName: "asc" }], select: { id: true, firstName: true, lastName: true, role: true, active: true, superAdmin: true } });
    const p = u.filter(siPuoGuardare);
    // il cognome solo se due persone hanno lo stesso nome
    return p.map((x) => ({ id: x.id, nome: p.filter((y) => y.firstName === x.firstName).length > 1 ? `${x.firstName} ${x.lastName}` : x.firstName }));
  } catch { return []; }
}
