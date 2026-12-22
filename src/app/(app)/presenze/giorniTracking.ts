"use server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { db } from "@/lib/db";
import { STATIONS } from "@/domain/presenze/regole";
import { GIORNI_VALIDI, type PersonaGiorni } from "@/domain/personale/malattiaTracking";
import { personeFidate } from "@/domain/presenze/verificaMalattia";
import { accessoScrittura, copre } from "@/lib/presenze/accesso";
import { cfDelleStation } from "@/lib/presenze/verificaMalattia";
import { controlloGiorniMese, sintesiGiorni, type SintesiGiorni } from "@/lib/personale/certificati";

const Giorni = z.object({
  mese: z.string().regex(/^\d{4}-\d{2}$/), station: z.enum(STATIONS), hash: z.string().regex(/^[0-9a-f]{64}$/), nomeFile: z.string().max(200),
  finoAl: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(), senzaCf: z.number().int().min(0).max(2000),
  persone: z.array(z.object({ cf: z.string().regex(/^[A-Z0-9]{16}$/), nome: z.string().max(120), matricola: z.string().max(40), giorni: z.string().regex(GIORNI_VALIDI) }).strict()).max(1500),
}).strict();

/**
 * I giorni del tracking SIC di un mese, station per station, come li ha letti il browser dai file dell'archivio delle
 * presenze (una lettera per persona e giorno: il file resta nel browser). Il sito li tiene per incrociarli con i
 * certificati di malattia, giorno per giorno. Li manda chi può fare i controlli delle presenze (l'ufficio per tutte le
 * station, un operations per le sue); per gli altri non fa niente. Una riga uguale a quella già salvata non si riscrive.
 */
export async function registraGiorniTracking(input: z.input<typeof Giorni>[]): Promise<{ salvate: number }> {
  const user = await requireUser();
  // l'ufficio per tutte le station; un operations solo per le sue (servono alle righe di malattia della sua verifica)
  const accesso = can(user, "presenze.run") ? ({ tutte: true } as const) : can(user, "presenze.station") ? accessoScrittura(user) : null;
  if (!accesso) return { salvate: 0 };
  const righe = z.array(Giorni).max(STATIONS.length).parse(input).filter((r) => copre(accesso, r.station));
  // da un operations il sito accetta solo le persone che conosce nelle sue station: i giorni si incrociano con i
  // certificati, e nessuno deve poter chiedere di una persona che non è sua
  const fidati = accesso.tutte ? null : await cfDelleStation(accesso.stations);
  let salvate = 0;
  for (const r of righe) {
    const gia = await db.trackingGiorni.findUnique({ where: { mese_station: { mese: r.mese, station: r.station } }, select: { hash: true, finoAl: true, ...(fidati ? { persone: true } : {}) } });
    if (gia && gia.hash === r.hash && gia.finoAl === r.finoAl) continue;
    const persone = fidati ? personeFidate(r.persone, ((gia as { persone?: unknown } | null)?.persone as PersonaGiorni[] | undefined) ?? [], fidati) : r.persone;
    const dati = { hash: r.hash, nomeFile: r.nomeFile, finoAl: r.finoAl, persone, senzaCf: r.senzaCf, aggiornatoDa: user.id, aggiornatoIl: new Date() };
    await db.trackingGiorni.upsert({ where: { mese_station: { mese: r.mese, station: r.station } }, create: { mese: r.mese, station: r.station, ...dati }, update: dati });
    salvate++;
  }
  return { salvate };
}

/**
 * Il confronto del mese tra tracking e certificati di malattia in pochi numeri, per il riquadro di Fine mese. I certificati
 * sono dati sulla salute: lo vede solo il super admin (per gli altri null, e il riquadro non compare).
 */
export async function malattieDelMese(mese: string): Promise<SintesiGiorni | null> {
  const user = await requireUser();
  if (!user.superAdmin || !/^\d{4}-\d{2}$/.test(mese)) return null;
  const c = await controlloGiorniMese(mese);
  return c ? sintesiGiorni(c) : null;
}
