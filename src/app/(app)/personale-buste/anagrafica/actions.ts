"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireSuperAdmin } from "@/lib/auth";
import { audit } from "@/lib/audit";

const scheda = z.object({
  cf: z.string().min(11).max(16), matricola: z.string().max(20), cognome: z.string().max(80), nome: z.string().max(80), station: z.string().max(8),
  dati: z.record(z.string().max(80), z.union([z.string().max(300), z.number()])),
});

/** Salva l'anagrafica HR completa di un mese (sostituisce quella dello stesso mese). Solo super admin. */
export async function salvaSchedeHr(input: { versione: string; nomeFile: string; schede: z.infer<typeof scheda>[] }) {
  const user = await requireSuperAdmin();
  const v = z.object({ versione: z.string().regex(/^20\d\d-(0[1-9]|1[0-2])$/), nomeFile: z.string().min(1).max(300), schede: z.array(scheda).min(1).max(3000) }).parse(input);
  const visti = new Set<string>();
  const righe = v.schede.filter((s) => (visti.has(s.cf) ? false : (visti.add(s.cf), true)));
  await db.$transaction([
    db.organicoScheda.deleteMany({ where: { versione: v.versione } }),
    db.organicoScheda.createMany({ data: righe.map((s) => ({ versione: v.versione, ...s })) }),
  ]);
  // nell'audit solo i numeri: nessun dato personale
  await audit({ userId: user.id, action: "organico.schedeHr", entity: "OrganicoScheda", meta: { versione: v.versione, file: v.nomeFile, persone: righe.length } });
  revalidatePath("/personale-buste/anagrafica");
  return { persone: righe.length };
}

/**
 * L'anagrafica HR con cui confrontare il file nuovo prima di salvarlo: lo stesso mese se c'è già, se no l'ultimo prima.
 * Solo conteggi per station e i codici fiscali (per contare chi entra e chi esce): nessun altro campo. Solo super admin.
 */
export async function schedeHrPrima(input: { versione: string }): Promise<{ versione: string; stesso: boolean; perStation: Record<string, number>; cf: string[] } | null> {
  await requireSuperAdmin();
  const v = z.string().regex(/^20\d\d-(0[1-9]|1[0-2])$/).parse(input.versione);
  const rif = (await db.organicoScheda.findFirst({ where: { versione: { lte: v } }, orderBy: { versione: "desc" }, select: { versione: true } }))?.versione;
  if (!rif) return null;
  const [g, cf] = await Promise.all([
    db.organicoScheda.groupBy({ by: ["station"], where: { versione: rif }, _count: { _all: true } }),
    db.organicoScheda.findMany({ where: { versione: rif }, select: { cf: true } }),
  ]);
  return { versione: rif, stesso: rif === v, perStation: Object.fromEntries(g.map((x) => [x.station || "(senza station)", x._count._all])), cf: cf.map((x) => x.cf) };
}
