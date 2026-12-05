"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireSuperAdmin } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { registraNotti } from "@/lib/telematica/notti";

/** Giustifica o conferma una notte a casa (con una nota). */
export async function segnaNotte(input: { id: string; stato: "DA_VERIFICARE" | "GIUSTIFICATO" | "CONFERMATO"; nota?: string }) {
  const user = await requireSuperAdmin();
  const x = z.object({ id: z.string().min(10).max(40), stato: z.enum(["DA_VERIFICARE", "GIUSTIFICATO", "CONFERMATO"]), nota: z.string().max(500).optional() }).parse(input);
  await db.notteFuoriBase.update({ where: { id: x.id }, data: { stato: x.stato, nota: x.nota?.trim() || null, aggiornatoDa: user.name } });
  await audit({ userId: user.id, action: "telematica.notte", entity: "NotteFuoriBase", entityId: x.id, meta: { stato: x.stato } });
  revalidatePath("/telematica/furgoni-casa");
}

/** Ricalcola le notti di alcuni giorni (il browser li manda a gruppi per non superare il tempo di una chiamata). */
export async function ricalcolaNotti(giorni: string[]): Promise<number> {
  await requireSuperAdmin();
  const g = z.array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).max(10).parse(giorni);
  let n = 0;
  for (const d of g) n += await registraNotti(d);
  return n;
}
