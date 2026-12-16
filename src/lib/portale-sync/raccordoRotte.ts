import "server-only";
import { db } from "@/lib/db";
import { raccordoHarmonyFattura, rotteFatturaPerGiorno, rottePagateHarmony, type RaccordoRotte } from "@/domain/harmonyRotte";

/**
 * Harmony contro fattura, per settimana e DS (titolare 16/12/2026: i dati devono essere collegati). Dice se Amazon ha pagato le
 * rotte che Harmony mostrava il giorno dopo. I gruppi li contano il database: qui arrivano poche righe.
 */
export async function raccordoRotteHarmony(giorni = 70): Promise<{ righe: RaccordoRotte[]; harmonyDal: string | null; harmonyAl: string | null }> {
  const dal = new Date(Date.now() - giorni * 86400000).toISOString().slice(0, 10);
  const h = await db.harmonyRotta.groupBy({ by: ["data", "stazione", "tipoServizio", "durataMin"], where: { data: { gte: dal }, daVerificare: false }, _count: { _all: true } });
  if (!h.length) return { righe: [], harmonyDal: null, harmonyAl: null };
  const date = h.map((x) => x.data).sort();
  const f = await db.amazonInvoiceLine.groupBy({
    by: ["ds", "data", "classe"], _sum: { quantita: true },
    where: { data: { gte: new Date(`${date[0]}T00:00:00Z`), lte: new Date(`${date[date.length - 1]}T23:59:59Z`) }, OR: [{ classe: { startsWith: "ND_" } }, { classe: { startsWith: "SD_" } }] },
  });
  const harmony = rottePagateHarmony(h.map((x) => ({ data: x.data, stazione: x.stazione, tipoServizio: x.tipoServizio, durataMin: x.durataMin, rotte: x._count._all })));
  const fattura = rotteFatturaPerGiorno(f.map((x) => ({ ds: x.ds, data: x.data.toISOString().slice(0, 10), classe: x.classe, quantita: x._sum.quantita ?? 0 })));
  return { righe: raccordoHarmonyFattura(harmony, fattura), harmonyDal: date[0], harmonyAl: date[date.length - 1] };
}
