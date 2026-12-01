"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { assertCan } from "@/lib/rbac";
import { audit } from "@/lib/audit";

const riga = z.object({ targa: z.string().min(1).max(20), attiva: z.boolean(), statoDispositivo: z.string().max(40), dispositivo: z.string().min(1).max(40), centroCosto: z.string().max(60), modello: z.string().max(120) });

/** Sostituisce la fotografia dell'Area C con lo scarico appena letto: del file restano solo queste righe. */
export async function caricaAreaC(input: { nomeFile: string; righe: z.infer<typeof riga>[] }): Promise<{ righe: number }> {
  const user = await requireUser();
  assertCan(user, "telepass.anagrafiche");
  const nomeFile = z.string().min(1).max(300).parse(input.nomeFile);
  const righe = z.array(riga).min(1).max(20000).parse(input.righe);
  const per = new Map(righe.map((r) => [r.dispositivo, r])); // un dispositivo, una riga
  await db.$transaction([
    db.telepassAreaC.deleteMany({}),
    db.telepassAreaC.createMany({ data: [...per.values()].map((r) => ({ ...r, nomeFile, caricatoDa: user.name })) }),
  ]);
  await audit({ userId: user.id, action: "telepass.areac", entity: "TelepassAreaC", meta: { file: nomeFile, righe: per.size } });
  revalidatePath("/carburante-telepass/area-c");
  return { righe: per.size };
}
