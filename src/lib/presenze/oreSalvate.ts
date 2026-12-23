import "server-only";
import { db } from "@/lib/db";
import { STATION_ORDINE } from "@/lib/costi/stimaPersonale";
import { statoOreSalvate, type OreSalvate } from "@/domain/presenze/oreSalvate";

export type OreSalvatePerMese = { /** primo mese letto (AAAA-MM): prima di questo non si sa */ da: string; perMese: Record<string, OreSalvate> };

/**
 * Per ogni mese da `da` in poi, quante delle 14 combinazioni station × popolazione hanno le ore salvate con Fine mese. Al sito
 * arrivano solo le combinazioni (al massimo 14 per mese). Null = il database non ha risposto: non è «nessuna».
 */
export async function oreSalvatePerMese(da: string): Promise<OreSalvatePerMese | null> {
  const righe = await db.trackingPersonaMese.groupBy({ by: ["mese", "station", "gruppo"], where: { mese: { gte: da } } }).catch(() => null);
  if (!righe) return null;
  const mesi = [...new Set(righe.map((r) => r.mese))];
  return { da, perMese: Object.fromEntries(mesi.map((m) => [m, statoOreSalvate(righe.filter((r) => r.mese === m), STATION_ORDINE)])) };
}
