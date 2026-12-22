"use server";

import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { accessoScrittura, copre } from "@/lib/presenze/accesso";
import { STATIONS } from "@/domain/presenze/regole";

const riga = z.object({
  station: z.enum(STATIONS), torna: z.boolean().nullable(),
  giorniDiversi: z.number().int().min(0).max(100000), soloTracking: z.number().int().min(0).max(10000), soloZucchetti: z.number().int().min(0).max(10000),
});

/**
 * Resta scritto nel registro che il controllo con Zucchetti è stato fatto, per quale mese e com'è andato: solo conteggi
 * per station, niente nomi. Un operations lo registra solo per le sue station (il filtro è qui, non nella pagina).
 */
export async function registraControlloZucchetti(input: { mese: string; stations: z.infer<typeof riga>[] }): Promise<{ ok: number }> {
  const user = await requireUser();
  const accesso = accessoScrittura(user);
  if (!accesso) throw new Error("Permesso negato");
  const mese = z.string().regex(/^\d{4}-\d{2}$/).parse(input.mese);
  const stations = z.array(riga).max(STATIONS.length).parse(input.stations).filter((r) => copre(accesso, r.station));
  if (!stations.length) return { ok: 0 };
  await audit({ userId: user.id, action: "presenze.zucchetti.controllo", entity: "PresenzeFileCondiviso", entityId: mese, meta: { mese, stations } });
  return { ok: stations.length };
}
