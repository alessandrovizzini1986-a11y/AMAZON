"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireSuperAdmin } from "@/lib/auth";
import { audit } from "@/lib/audit";

const IN_PAROLE = { DA_VERIFICARE: "da verificare", GIUSTIFICATO: "giustificata", CONFERMATO: "confermata" } as const;

/** Giustifica, conferma o riapre una sosta durante il giro (con una nota). Nel registro: giorno, targa e stato, niente nomi. */
export async function segnaSosta(input: { id: string; stato: keyof typeof IN_PAROLE; nota?: string }) {
  const user = await requireSuperAdmin();
  const x = z.object({ id: z.string().min(10).max(40), stato: z.enum(["DA_VERIFICARE", "GIUSTIFICATO", "CONFERMATO"]), nota: z.string().max(500).optional() }).parse(input);
  const s = await db.sostaGiro.update({ where: { id: x.id }, data: { stato: x.stato, nota: x.nota?.trim() || null, aggiornatoDa: user.name }, select: { giorno: true, targa: true, dalle: true } });
  await audit({ userId: user.id, action: "telematica.sosta", entity: "SostaGiro", entityId: x.id, meta: { giorno: s.giorno, targa: s.targa, dalle: s.dalle, stato: IN_PAROLE[x.stato] } });
  revalidatePath("/telematica/soste");
}
