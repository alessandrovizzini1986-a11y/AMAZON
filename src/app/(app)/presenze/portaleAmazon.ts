"use server";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { db } from "@/lib/db";
import type { FlexRow } from "@/domain/presenze/flex";
import { STATIONS_CSV, type StationCsv } from "@/domain/presenze/regole";

/**
 * Le stesse righe del CSV Amazon "Addetti alla consegna" (driver, giorno, pacchi consegnati e spediti), prese dal portale
 * Amazon caricato in Costo per pacco → Importa. Le Presenze le usano per i giorni e le station senza CSV.
 */
async function righe(where: { data: { gte: string; lte: string }; stazione?: string }): Promise<FlexRow[]> {
  const user = await requireUser();
  if (!can(user, "presenze.view")) return [];
  const [v, t] = await Promise.all([
    db.volumeDriverGiorno.findMany({ where, select: { data: true, stazione: true, transporterId: true, spediti: true, consegnati: true } }),
    db.transporterAmazon.findMany({ select: { transporterId: true, nomeAmazon: true } }),
  ]);
  const nomi = new Map(t.map((x) => [x.transporterId, x.nomeAmazon]));
  return v.filter((r) => STATIONS_CSV.includes(r.stazione as StationCsv)).map((r) => ({ station: r.stazione as StationCsv, data: r.data, nome: nomi.get(r.transporterId) ?? "", driverId: r.transporterId.toUpperCase(), pacchi: r.consegnati, spediti: r.spediti }));
}

export async function righeAmazonPortaleMese(mese: string): Promise<FlexRow[]> {
  if (!/^\d{4}-\d{2}$/.test(mese)) return [];
  return righe({ data: { gte: `${mese}-01`, lte: `${mese}-31` } });
}

export async function righeAmazonPortaleGiorno(station: string, giorno: string): Promise<FlexRow[]> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(giorno)) return [];
  return righe({ data: { gte: giorno, lte: giorno }, stazione: station });
}
