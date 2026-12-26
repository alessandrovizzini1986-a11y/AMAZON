"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { assertCan } from "@/lib/rbac";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { parseAyvensCentri } from "@/lib/officine/ayvens";
import { countCentri } from "@/domain/officine";

async function leggiFile(formData: FormData) {
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) throw new Error("Prima scegli il file di Ayvens.");
  if (!/\.(xlsm|xlsx)$/i.test(file.name)) throw new Error("Questo file non va: serve la «Lista centri autorizzati» di Ayvens, .xlsm o .xlsx.");
  return { nome: file.name, centri: await parseAyvensCentri(Buffer.from(await file.arrayBuffer())) };
}

/** Legge il file senza salvare niente: quanti centri e quante righe ha, per il confronto prima della conferma. */
export async function anteprimaCentri(formData: FormData): Promise<{ centri: number; righe: number } | { errore: string }> {
  const user = await requireUser();
  assertCan(user, "import.run");
  try {
    const { centri } = await leggiFile(formData);
    return { centri: countCentri(centri), righe: centri.length };
  } catch (e) {
    return { errore: e instanceof Error && e.name === "Error" ? e.message : "Non riesco a leggere il file: riprova." };
  }
}

/** Carica il nuovo file Ayvens: sostituisce l'elenco centri intero. */
export async function uploadCentriAction(formData: FormData) {
  const user = await requireUser();
  assertCan(user, "import.run");

  let msg: string;
  try {
    const { nome, centri } = await leggiFile(formData);
    const prima = await db.serviceCenter.count();
    await db.$transaction([
      db.serviceCenter.deleteMany({}),
      db.serviceCenter.createMany({ data: centri.map((c) => ({ ...c, fonte: nome })) }),
    ]);
    await audit({
      userId: user.id,
      action: "officine.import",
      entity: "ServiceCenter",
      meta: { fileName: nome, righe: centri.length, righePrima: prima },
    });
    msg = `ok=${centri.length}`;
  } catch (e) {
    msg = `error=${encodeURIComponent(e instanceof Error && e.name === "Error" ? e.message : "Qualcosa non ha funzionato: guarda se l'elenco è cambiato, poi riprova.")}`;
  }
  revalidatePath("/officine");
  redirect(`/officine?${msg}`);
}
