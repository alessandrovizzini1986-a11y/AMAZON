"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireSuperAdmin } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { DS_FATTURATO } from "@/domain/fatture/fatturato";
import { erroreContestazione } from "@/domain/fatture/contestazioni";

/** Segna a mano una contestazione (solo il titolare). Non si cancella: si chiude con «Segna gestito». */
export async function segnaContestazione(input: { ds: string; giorno: string; titolo: string; cosa: string; testo: string; importo: string; chiestaDa: string }): Promise<{ ok: true } | { errore: string }> {
  const user = await requireSuperAdmin();
  const x = z.object({ ds: z.string().max(10), giorno: z.string().max(10), titolo: z.string().max(200), cosa: z.string().max(4000), testo: z.string().max(4000), importo: z.string().max(20), chiestaDa: z.string().max(120) }).parse(input);
  const scritto = x.importo.trim().replace(/\./g, "").replace(",", ".");
  const importo = scritto === "" ? null : Number(scritto);
  if (importo !== null && !Number.isFinite(importo)) return { errore: "L'importo non è un numero: scrivilo così, 420,90." };
  const nuova = { ds: x.ds.trim().toUpperCase(), giorno: x.giorno.trim(), titolo: x.titolo.trim(), cosa: x.cosa.trim(), testo: x.testo.trim(), importo, chiestaDa: x.chiestaDa.trim() || null };
  const errore = erroreContestazione(nuova, DS_FATTURATO, new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" }));
  if (errore) return { errore };
  const r = await db.contestazioneFattura.create({ data: { ...nuova, creataDa: user.name } });
  await audit({ userId: user.id, action: "fatture.contestazione", entity: "ContestazioneFattura", entityId: r.id, meta: { ds: nuova.ds, giorno: nuova.giorno } });
  revalidateTag("semafori"); revalidatePath("/fatture-amazon/contestare"); revalidatePath("/controlli");
  return { ok: true };
}
