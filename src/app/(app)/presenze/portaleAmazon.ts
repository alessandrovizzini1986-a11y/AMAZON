"use server";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { db } from "@/lib/db";
import type { FlexRow } from "@/domain/presenze/flex";
import { STATIONS_CSV, type StationCsv } from "@/domain/presenze/regole";
import { codiciOperations, pacchiPerOperations } from "@/domain/presenze/operations";
import { accessoLettura } from "@/lib/presenze/accesso";

/**
 * Le stesse righe del CSV Amazon "Addetti alla consegna" (driver, giorno, pacchi consegnati e spediti), prese dal portale
 * Amazon caricato in Costo per pacco → Importa. Le Presenze le usano per i giorni e le station senza CSV.
 */
async function righe(where: { data: { gte: string; lte: string }; stazione?: string }): Promise<FlexRow[]> {
  const user = await requireUser();
  const accesso = can(user, "presenze.view") ? ({ tutte: true } as const) : can(user, "presenze.station") ? accessoLettura(user) : null;
  if (!accesso) return [];
  const [v, t] = await Promise.all([
    db.volumeDriverGiorno.findMany({ where, select: { data: true, stazione: true, transporterId: true, spediti: true, consegnati: true } }),
    db.transporterAmazon.findMany({ select: { transporterId: true, nomeAmazon: true } }),
  ]);
  const nomi = new Map(t.map((x) => [x.transporterId, x.nomeAmazon]));
  const tutte = v.filter((r) => STATIONS_CSV.includes(r.stazione as StationCsv)).map((r) => ({ station: r.stazione as StationCsv, data: r.data, nome: nomi.get(r.transporterId) ?? "", driverId: r.transporterId.toUpperCase(), pacchi: r.consegnati, spediti: r.spediti }));
  if (accesso.tutte) return tutte;
  // a un operations: le sue station, e delle altre solo le persone che nell'ultimo anno hanno lavorato anche nelle sue
  // (servono a riconoscere un prestito). Le altre persone non arrivano al suo browser
  const daUnAnno = new Date(Date.now() - 366 * 86_400_000).toISOString().slice(0, 10);
  const suoi = await db.volumeDriverGiorno.findMany({ where: { stazione: { in: codiciOperations(accesso.stations) }, data: { gte: daUnAnno } }, distinct: ["transporterId"], select: { transporterId: true } });
  return pacchiPerOperations(tutte, accesso.stations, new Set(suoi.map((x) => x.transporterId.toUpperCase())));
}

export async function righeAmazonPortaleMese(mese: string): Promise<FlexRow[]> {
  if (!/^\d{4}-\d{2}$/.test(mese)) return [];
  return righe({ data: { gte: `${mese}-01`, lte: `${mese}-31` } });
}

export async function righeAmazonPortaleGiorno(station: string, giorno: string): Promise<FlexRow[]> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(giorno)) return [];
  return righe({ data: { gte: giorno, lte: giorno }, stazione: station });
}
