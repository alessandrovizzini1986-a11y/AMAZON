"use server";

import { z } from "zod";
import { db } from "@/lib/db";
import { requireSuperAdmin } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { oggiRoma } from "@/lib/portale-sync/server";
import { inizioSettimana } from "@/domain/forecast/settimane";

/** Le decisioni della riunione: si scrivono, si segnano fatte o lasciate, si riaprono. Niente si cancella e nessun altro dato cambia. La pagina si
 * rilegge da sola (`router.refresh`): niente `revalidatePath`, che butterebbe via le copie dei conti pesanti di tutto il sito. */
type Esito = { ok: true } | { errore: string };
export async function scriviDecisione(input: { appalto: "AMAZON" | "GLS"; testo: string; chi?: string; entro?: string }): Promise<Esito> {
  const user = await requireSuperAdmin();
  const x = z.object({ appalto: z.enum(["AMAZON", "GLS"]), testo: z.string().trim().min(1).max(1000), chi: z.string().trim().max(120).optional(), entro: z.string().regex(/^(\d{4}-\d{2}-\d{2})?$/).optional() }).safeParse(input);
  if (!x.success) return { errore: "Scrivi cosa avete deciso (al massimo mille lettere)." };
  const { appalto, testo, chi, entro } = x.data;
  const d = await db.decisioneRiunione.create({ data: { appalto, testo, chi: chi || null, entro: entro || null, settimana: inizioSettimana(oggiRoma()), creatoDa: user.name, creatoDaId: user.id } });
  await audit({ userId: user.id, action: "riunione.decisione", entity: "DecisioneRiunione", entityId: d.id, meta: { appalto } });
  return { ok: true };
}
export async function segnaDecisione(id: string, stato: "APERTA" | "FATTA" | "LASCIATA"): Promise<Esito> {
  const user = await requireSuperAdmin();
  if (!["APERTA", "FATTA", "LASCIATA"].includes(stato)) return { errore: "Non ho capito cosa segnare: ricarica la pagina e riprova." };
  const r = await db.decisioneRiunione.updateMany({ where: { id: String(id) }, data: { stato, chiusaIl: stato === "APERTA" ? null : new Date(), chiusaDa: stato === "APERTA" ? null : user.name } });
  if (!r.count) return { errore: "Questa decisione non c'è più: ricarica la pagina." };
  await audit({ userId: user.id, action: "riunione.decisione.stato", entity: "DecisioneRiunione", entityId: String(id), meta: { stato } });
  return { ok: true };
}
