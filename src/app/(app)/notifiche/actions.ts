"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { z } from "zod";
import { ruoloChiuso } from "@/domain/ruoli";
import { chiaviPush, inviaPush } from "@/lib/push";

/** "Ho letto": l'avviso non compare più. Ognuno chiude solo i propri. */
export async function segnaLetta(id: string): Promise<void> {
  const user = await requireUser();
  await db.notificaUtente.updateMany({ where: { id, userId: user.id, lettaIl: null }, data: { lettaIl: new Date() } });
  revalidatePath("/", "layout");
}

/** Chiave pubblica per iscrivere il browser alle notifiche. */
export async function chiavePubblicaPush(): Promise<string> {
  await requireUser();
  return (await chiaviPush()).pubblica;
}

const iscr = z.object({ endpoint: z.string().url().max(1000), keys: z.object({ p256dh: z.string().min(10).max(300), auth: z.string().min(5).max(100) }), dove: z.string().max(200) });

/** Iscrive questo browser (telefono o PC) alle notifiche dell'utente e manda una notifica di prova. */
export async function iscriviPush(input: z.infer<typeof iscr>) {
  const user = await requireUser();
  const x = iscr.parse(input);
  await db.pushIscrizione.upsert({ where: { endpoint: x.endpoint }, create: { userId: user.id, endpoint: x.endpoint, p256dh: x.keys.p256dh, auth: x.keys.auth, dove: x.dove }, update: { userId: user.id, p256dh: x.keys.p256dh, auth: x.keys.auth, dove: x.dove } });
  const ops = user.role === "OPERATIONS", chiuso = ruoloChiuso(user.role);
  await inviaPush([user.id], { titolo: "Notifiche attive", testo: ops ? "Da ora i promemoria delle scadenze dei tracking arrivano anche qui." : "Da ora gli avvisi urgenti del sito arrivano anche qui.", url: ops ? "/presenze/archivio" : chiuso ? "/" : "/cruscotto", tag: "prova" });
}

export async function disiscriviPush(endpoint: string) {
  const user = await requireUser();
  await db.pushIscrizione.deleteMany({ where: { endpoint: z.string().max(1000).parse(endpoint), userId: user.id } });
}
