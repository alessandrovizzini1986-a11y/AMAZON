"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireSuperAdmin } from "@/lib/auth";
import { audit } from "@/lib/audit";

/**
 * Il titolare decide su una richiesta di modifica fatta da un altro utente: approvata diventa NUOVA (la lavora Claude Code
 * alla prossima sessione), scartata resta con il motivo. Chi l'ha chiesta riceve un avviso sul sito.
 */
export async function decidiRichiesta(input: { id: string; approva: boolean; motivo?: string }): Promise<void> {
  const user = await requireSuperAdmin();
  const id = z.string().min(10).max(40).parse(input.id);
  const motivo = z.string().max(1000).optional().parse(input.motivo)?.trim();
  const r = await db.richiestaSviluppo.findUnique({ where: { id }, select: { numero: true, titolo: true, stato: true, creatoDaId: true } });
  if (!r || r.stato !== "DA_APPROVARE") throw new Error("Su questa richiesta è già stato deciso: ricarica la pagina.");
  await db.$transaction([
    db.richiestaSviluppo.update({ where: { id }, data: input.approva ? { stato: "NUOVA", ...(motivo ? { risposta: `Approvata: ${motivo}` } : {}) } : { stato: "SCARTATA", risposta: motivo || "Scartata dal titolare." } }),
    db.notificaUtente.create({
      data: {
        userId: r.creatoDaId, creataDa: user.name,
        titolo: input.approva ? `Richiesta n. ${r.numero} approvata` : `Richiesta n. ${r.numero} non approvata`,
        testo: input.approva ? `"${r.titolo}" è approvata: verrà fatta alla prossima sessione di sviluppo.${motivo ? ` Nota: ${motivo}` : ""}` : `"${r.titolo}" non verrà fatta.${motivo ? ` Motivo: ${motivo}` : ""}`,
      },
    }),
  ]);
  await audit({ userId: user.id, action: input.approva ? "richiesta.approvata" : "richiesta.scartata", entity: "RichiestaSviluppo", entityId: String(r.numero), meta: { motivo: motivo ?? null } });
  revalidatePath("/richieste");
}
