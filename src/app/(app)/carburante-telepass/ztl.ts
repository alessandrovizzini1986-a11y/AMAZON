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

const rigaRmpp = z.object({
  data, rapporto: z.string().max(40), targa: z.string().min(1).max(20), dsFile: z.string().max(80), station: z.string().max(40).nullable(), classe: z.string().max(10),
  entrata: z.string().max(80), oraEntrata: z.string().max(8), uscita: z.string().max(80), oraUscita: z.string().max(8),
  importo: z.number(), versato: z.number(), speseFisse: z.number(), speseVisura: z.number(), dovuto: z.number(), progressivo: z.string().max(40),
});
const DS_NOSTRE = ["DER1", "DER2", "DLO2", "DLO4", "DLO5", "DLZ2", "DVN1"];

/** Salva i rapporti RMPP di un mese (sostituisce quelli già salvati per quel mese). Dove la DS del file non si capisce, prova con la station del mezzo nel sito. */
export async function caricaRmpp(input: { mese: string; nomeFile: string; righe: z.infer<typeof rigaRmpp>[] }): Promise<{ righe: (z.infer<typeof rigaRmpp>)[] }> {
  const user = await requireUser();
  if (!can(user, "telepass.run") && !can(user, "costi.run")) throw new Error("Non hai i permessi per caricare il file RMPP");
  const mese = z.string().regex(/^\d{4}-\d{2}$/).parse(input.mese);
  const nomeFile = z.string().min(1).max(300).parse(input.nomeFile);
  let righe = z.array(rigaRmpp).min(1).max(5000).parse(input.righe);
  const senza = [...new Set(righe.filter((r) => !r.station).map((r) => r.targa))];
  if (senza.length) {
    const mezzi = await db.vehicle.findMany({ where: { targa: { in: senza } }, select: { targa: true, station: { select: { code: true } } } });
    const st = new Map(mezzi.map((m) => [m.targa, m.station?.code === "GLS" ? "GLS - CASTEL MAGGIORE" : m.station?.code && DS_NOSTRE.includes(m.station.code) ? m.station.code : null]));
    righe = righe.map((r) => (r.station ? r : { ...r, station: st.get(r.targa) ?? null }));
  }
  await db.$transaction([
    db.rmppRiga.deleteMany({ where: { mese } }),
    db.rmppRiga.createMany({ data: righe.map((r, ordine) => ({ ...r, mese, ordine, nomeFile, caricatoDa: user.name })) }),
  ]);
  await audit({ userId: user.id, action: "telepass.rmpp", entity: "RmppRiga", meta: { file: nomeFile, mese, righe: righe.length } });
  revalidatePath("/carburante-telepass/telepass");
  return { righe };
}
