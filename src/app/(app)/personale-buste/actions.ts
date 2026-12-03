"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireSuperAdmin } from "@/lib/auth";
import { audit } from "@/lib/audit";

const giorno = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const t = (n: number) => z.string().max(n).nullable();
const num = z.number().finite().nullable();
const contratto = z.object({
  contratto: z.string().min(1).max(40), matricola: z.string().max(40), cognome: z.string().max(120), nome: z.string().max(120),
  cliente: z.enum(["AMAZON", "GLS"]), station: t(40), stationFile: t(120), mansione: t(120), qualifica: t(60), livello: t(30), ftPt: t(10),
  pctPt: num, oreSettimana: num, dataInizio: giorno.nullable(), primaFine: giorno.nullable(), fineProroga: giorno.nullable(), dataRealeFine: giorno.nullable(),
  numProroghe: z.number().int().nullable(), numContratti: z.number().int().nullable(), motivoCessazione: t(200), tipoContratto: t(80), ccnl: t(200),
  tariffa: num, costoOrario: num, retribuzioneOraria: num,
});

/** Salva la "Query STD-SL" dell'agenzia (già filtrata e senza dati personali): ricaricare lo stesso file sostituisce quella data. */
export async function caricaQueryStd(input: { nomeFile: string; versione: string; righe: z.infer<typeof contratto>[] }): Promise<{ contratti: number }> {
  const user = await requireSuperAdmin();
  const versione = giorno.parse(input.versione);
  const righe = z.array(contratto).min(1).max(5000).parse(input.righe);
  const unici = [...new Map(righe.map((r) => [`${r.matricola}|${r.contratto}`, r])).values()];
  await db.$transaction([
    db.stdContratto.deleteMany({ where: { versione } }),
    db.stdContratto.createMany({ data: unici.map((r) => ({ ...r, versione })) }),
  ]);
  await audit({ userId: user.id, action: "personale.std", entity: "StdContratto", meta: { file: z.string().max(300).parse(input.nomeFile), versione, contratti: unici.length } });
  revalidatePath("/personale-buste");
  return { contratti: unici.length };
}
