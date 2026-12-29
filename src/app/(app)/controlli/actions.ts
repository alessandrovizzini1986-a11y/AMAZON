"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireSuperAdmin } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { CONTROLLI_CASO } from "@/domain/casi";

/** Segna un caso come gestito (con una nota) o lo riapre. Il caso resta nel controllo: cambia solo se conta tra gli aperti. */
export async function segnaCaso(input: { controllo: string; chiave: string; titolo: string; stato: "APERTO" | "GESTITO"; nota?: string }) {
  const user = await requireSuperAdmin();
  const x = z.object({ controllo: z.enum(Object.keys(CONTROLLI_CASO) as [string, ...string[]]), chiave: z.string().min(1).max(200), titolo: z.string().max(200), stato: z.enum(["APERTO", "GESTITO"]), nota: z.string().max(500).optional() }).parse(input);
  const gestito = x.stato === "GESTITO";
  const dati = { stato: x.stato, nota: gestito ? x.nota?.trim() || null : null, gestitoDa: gestito ? user.name : null, gestitoIl: gestito ? new Date() : null };
  await db.controlloCaso.upsert({ where: { controllo_chiave: { controllo: x.controllo, chiave: x.chiave } }, update: dati, create: { controllo: x.controllo, chiave: x.chiave, titolo: x.titolo, ...dati } });
  await audit({ userId: user.id, action: "controlli.caso", entity: "ControlloCaso", entityId: `${x.controllo}|${x.chiave}`.slice(0, 190), meta: { stato: x.stato } });
  revalidateTag("semafori"); revalidatePath("/controlli"); revalidatePath("/personale-buste/controlli"); revalidatePath("/costo-pacco/driver"); revalidatePath("/fatture-amazon/contestare"); revalidatePath("/fatture-amazon/tariffe"); revalidatePath("/costi/gls/mandati/contesta"); revalidatePath("/carburante-telepass/tessere");
}
