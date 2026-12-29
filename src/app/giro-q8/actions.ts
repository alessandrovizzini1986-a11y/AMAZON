"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { assertCan } from "@/lib/rbac";
import { audit } from "@/lib/audit";
import { bloccato } from "@/components/navModel";
import { eNostra, pianoCarte, type CartaQ8 } from "@/domain/q8/carte";
import { censimento } from "@/app/(app)/carburante-telepass/dati";

const t = (max: number) => z.string().max(max).nullable();
const cartaQ8 = z.object({
  pan: z.string().regex(/^\d{12,24}$/), numeroCarta: t(40), identificativo: z.string().min(3).max(40), targa: t(40), centroCosto: t(40),
  bloccata: z.boolean(), dataBlocco: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
});

export type EsitoCarte = { nuove: number; senzaStation: number; bloccate: number; sbloccate: number; cambiate: number; censimento: Awaited<ReturnType<typeof censimento>> } | { errore: string };

/**
 * Porta nel sito l'elenco delle carte attive letto dal portale Q8: carte nuove, bloccate, tornate attive, punzonatura,
 * targa e centro di costo. Station, appalto, note e PIN delle carte che ci sono già non si toccano. Solo carte AMZ e GLS.
 */
export async function aggiornaCarteDaQ8(input: unknown): Promise<EsitoCarte> {
  const user = await requireUser();
  assertCan(user, "telepass.run");
  assertCan(user, "telepass.anagrafiche");
  if (bloccato("/carburante-telepass/q8", user.nascosti ?? [])) return { errore: "Pagina non disponibile per il tuo utente" };
  const p = z.object({ righe: z.array(cartaQ8).max(20000) }).safeParse(input);
  if (!p.success) return { errore: "l'elenco delle carte non è nel formato atteso" };
  const q8 = p.data.righe.filter((c) => eNostra(c.identificativo)) as CartaQ8[];
  const sito = await db.cartaCarburante.findMany({ select: { pan: true, identificativo: true, targa: true, centroCosto: true, bloccata: true, ds: true, ordine: true } });
  const oggi = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Rome" }).format(new Date());
  const piano = pianoCarte(sito, q8, oggi);
  if ("errore" in piano) return piano;
  const giorno = (g: string) => new Date(`${g}T00:00:00Z`);
  let ordine = sito.reduce((m, c) => Math.max(m, c.ordine), 0);
  await db.$transaction(async (tx) => {
    if (piano.nuove.length) await tx.cartaCarburante.createMany({
      data: piano.nuove.map((c) => ({ pan: c.pan, numeroCarta: c.numeroCarta, identificativo: c.identificativo, targa: c.targa, centroCosto: c.centroCosto, appalto: c.appalto, ds: c.ds, bloccata: c.bloccata ? "SI" : "NO", dataBlocco: c.bloccata ? giorno(c.dataBlocco ?? oggi) : null, ordine: ++ordine, note: `aggiunta dal portale Q8 il ${oggi}`, aggiornatoDa: user.name })),
      skipDuplicates: true,
    });
    for (const g of new Set(piano.bloccate.map((b) => b.dataBlocco))) {
      await tx.cartaCarburante.updateMany({ where: { pan: { in: piano.bloccate.filter((b) => b.dataBlocco === g).map((b) => b.pan) } }, data: { bloccata: "SI", dataBlocco: giorno(g), aggiornatoDa: user.name } });
    }
    if (piano.sbloccate.length) await tx.cartaCarburante.updateMany({ where: { pan: { in: piano.sbloccate.map((b) => b.pan) } }, data: { bloccata: "NO", dataBlocco: null, aggiornatoDa: user.name } });
    for (const c of piano.cambiate) await tx.cartaCarburante.update({ where: { pan: c.pan }, data: { identificativo: c.identificativo, targa: c.targa, centroCosto: c.centroCosto, aggiornatoDa: user.name } });
  }, { timeout: 60_000 });
  const conti = { nuove: piano.nuove.length, senzaStation: piano.nuove.filter((c) => !c.ds).length, bloccate: piano.bloccate.length, sbloccate: piano.sbloccate.length, cambiate: piano.cambiate.length };
  if (conti.nuove + conti.bloccate + conti.sbloccate + conti.cambiate > 0) {
    // nel registro le punzonature, mai i numeri di carta
    await audit({ userId: user.id, action: "q8.carte", entity: "CartaCarburante", meta: { ...conti, carteQ8: q8.length, nuove_: piano.nuove.map((c) => c.identificativo).slice(0, 200), bloccate_: piano.bloccate.map((c) => c.identificativo).slice(0, 200), sbloccate_: piano.sbloccate.map((c) => c.identificativo).slice(0, 200) } });
    revalidatePath("/carburante-telepass", "layout");
  }
  return { ...conti, censimento: await censimento() };
}
