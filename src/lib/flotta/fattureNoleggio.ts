import "server-only";
import { db } from "@/lib/db";
import type { FatturaMese } from "@/domain/flotta/fattureNoleggio";

/** Fatture mensili dei noleggiatori salvate (costo vero del mese), sommate per mese, fornitore, station e appalto. */
export async function fattureNoleggio(): Promise<FatturaMese[]> {
  const r = await db.noleggioFatturaRiga.groupBy({ by: ["mese", "fornitore", "station", "appalto"], _sum: { importo: true } }).catch(() => []);
  return r.map((x) => ({ mese: x.mese, fornitore: x.fornitore, station: x.station, appalto: x.appalto, importo: Number(x._sum.importo ?? 0) }));
}
