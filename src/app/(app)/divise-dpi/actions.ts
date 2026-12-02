"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { assertCan } from "@/lib/rbac";
import { audit } from "@/lib/audit";
import { PRODOTTI, STATION_DPI } from "@/domain/dpi/dpi";

const giorno = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const inventario = z.object({ formId: z.number().int().positive(), station: z.enum(STATION_DPI), data: giorno, compilatoIl: z.string().max(40), compilatoDa: z.string().max(120), quantita: z.record(z.string().max(30), z.number().int().min(0).max(100000)) });

/** Aggiunge o aggiorna i form dell'export: la chiave è l'Id del form, quindi ricaricare lo stesso file non duplica nulla. */
export async function caricaForm(input: { nomeFile: string; inventari: z.infer<typeof inventario>[] }): Promise<{ nuovi: number; totale: number }> {
  const user = await requireUser();
  assertCan(user, "spedizioni.view");
  const nomeFile = z.string().min(1).max(300).parse(input.nomeFile);
  const inv = z.array(inventario).min(1).max(5000).parse(input.inventari);
  const gia = new Set((await db.dpiInventario.findMany({ select: { formId: true } })).map((x) => x.formId));
  await db.$transaction([
    db.dpiInventario.deleteMany({ where: { formId: { in: inv.map((x) => x.formId) } } }),
    db.dpiInventario.createMany({ data: inv.map((x) => ({ ...x, nomeFile, caricatoDa: user.name })) }),
  ]);
  const nuovi = inv.filter((x) => !gia.has(x.formId)).length;
  await audit({ userId: user.id, action: "dpi.form", entity: "DpiInventario", meta: { file: nomeFile, form: inv.length, nuovi } });
  revalidatePath("/divise-dpi");
  return { nuovi, totale: inv.length };
}

const riga = z.object({ articolo: z.string().min(1).max(160), prodotto: z.enum(PRODOTTI).nullable(), taglia: z.string().max(10), qta: z.number().int().positive().max(100000), codice: z.string().max(60), prezzo: z.number().min(0).max(100000) });
const ordine = z.object({ numero: z.string().max(60), data: giorno, destinazione: z.enum(STATION_DPI), fornitore: z.string().max(120), note: z.string().max(1000), righe: z.array(riga).min(1).max(500) });

export async function creaOrdine(input: z.infer<typeof ordine>): Promise<{ id: string }> {
  const user = await requireUser();
  assertCan(user, "spedizioni.view");
  const o = ordine.parse(input);
  const r = await db.dpiOrdine.create({ data: { ...o, stato: "RICHIESTO", creatoDa: user.name } });
  await audit({ userId: user.id, action: "dpi.ordine.crea", entity: "DpiOrdine", entityId: r.id, meta: { numero: o.numero, destinazione: o.destinazione, righe: o.righe.length } });
  revalidatePath("/divise-dpi");
  return { id: r.id };
}

/** Cambia lo stato di un ordine; ARRIVATO vuole la data di arrivo (da lì si somma alla giacenza fino al form successivo). */
export async function statoOrdine(input: { id: string; stato: string; arrivatoIl?: string | null }): Promise<void> {
  const user = await requireUser();
  assertCan(user, "spedizioni.view");
  const stato = z.enum(["RICHIESTO", "CONFERMATO", "ARRIVATO", "ANNULLATO"]).parse(input.stato);
  const arrivatoIl = stato === "ARRIVATO" ? giorno.parse(input.arrivatoIl) : null;
  await db.dpiOrdine.update({ where: { id: z.string().min(1).parse(input.id) }, data: { stato, arrivatoIl } });
  await audit({ userId: user.id, action: "dpi.ordine.stato", entity: "DpiOrdine", entityId: input.id, meta: { stato, arrivatoIl } });
  revalidatePath("/divise-dpi");
}
