"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { audit } from "@/lib/audit";

const data = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable();
const permesso = z.object({ ztl: z.string().max(80), targa: z.string().min(1).max(20), richiesta: data, dal: data, al: data, importo: z.number().min(0).max(100000).nullable() });

/** Sostituisce i permessi ZTL salvati con quelli del file appena letto. */
export async function caricaZtl(input: { nomeFile: string; permessi: z.infer<typeof permesso>[] }): Promise<{ permessi: number }> {
  const user = await requireUser();
  if (!can(user, "telepass.run") && !can(user, "costi.run")) throw new Error("Non hai i permessi per caricare il file ZTL");
  const nomeFile = z.string().min(1).max(300).parse(input.nomeFile);
  const permessi = z.array(permesso).min(1).max(20000).parse(input.permessi);
  await db.$transaction([
    db.ztlPermesso.deleteMany({}),
    db.ztlPermesso.createMany({ data: permessi.map((p) => ({ ...p, nomeFile, caricatoDa: user.name })) }),
  ]);
  await audit({ userId: user.id, action: "telepass.ztl", entity: "ZtlPermesso", meta: { file: nomeFile, permessi: permessi.length } });
  revalidatePath("/carburante-telepass/telepass"); revalidatePath("/costi/fine-mese");
  return { permessi: permessi.length };
}
