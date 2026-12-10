import "server-only";
import { unstable_cache } from "next/cache";
import { db } from "@/lib/db";
import { dsAmazon } from "@/domain/fatture/fatturato";

/**
 * Fatturato Amazon per «AAAA-MM|DS»: imponibile (AVERE) delle righe di fattura, con il mese e le DS accorpate come i
 * ricavi del Conto economico (src/lib/conto/dati.ts). È la base delle percentuali «del fatturato» (docs/ux-guida/PROMPT_percentuali.md).
 * `completi`: i mesi di una DS già fatturati fino alla fine (la DS ha righe di fattura del mese dopo). In un mese ancora
 * aperto il fatturato è parziale e una percentuale sarebbe gonfiata: le pagine non la mostrano.
 */
export const ricaviPerDsMese = unstable_cache(async (anni: number[]) => {
  const [righe, ultimi] = await Promise.all([
    db.amazonInvoiceLine.groupBy({ by: ["anno", "mese", "ds"], where: { anno: { in: anni } }, _sum: { avere: true } }),
    db.amazonInvoiceLine.groupBy({ by: ["ds"], _max: { data: true } }),
  ]);
  const ultimo: Record<string, string> = {};
  for (const u of ultimi) { const ds = dsAmazon(u.ds), d = u._max.data?.toISOString().slice(0, 10) ?? ""; if (d > (ultimo[ds] ?? "")) ultimo[ds] = d; }
  const valori: Record<string, number> = {};
  for (const r of righe) { const k = `${r.anno}-${String(r.mese).padStart(2, "0")}|${dsAmazon(r.ds)}`; valori[k] = (valori[k] ?? 0) + Number(r._sum.avere ?? 0); }
  const dopo = (m: string) => { const [a, b] = m.split("-").map(Number); return b === 12 ? `${a + 1}-01-01` : `${a}-${String(b + 1).padStart(2, "0")}-01`; };
  const completi = Object.keys(valori).filter((k) => { const [m, ds] = k.split("|"); return (ultimo[ds] ?? "") >= dopo(m); });
  return { valori, completi };
}, ["ricavi-per-ds-mese"], { revalidate: 600, tags: ["fatture"] });

export type RicaviMese = Awaited<ReturnType<typeof ricaviPerDsMese>>;

/** Fatturato del mese per le DS indicate (tutte quelle con fatturato se `ds` è vuoto); null se una delle DS non ha il mese completo. */
export function ricavoMese(r: RicaviMese, mese: string, ds?: string | string[] | null): number | null {
  const lista = ds ? (Array.isArray(ds) ? ds : [ds]) : [...new Set(Object.keys(r.valori).filter((k) => k.startsWith(`${mese}|`)).map((k) => k.split("|")[1]))];
  if (!lista.length) return null;
  const completi = new Set(r.completi);
  let tot = 0;
  for (const d of lista) { const k = `${mese}|${d}`; if (!(k in r.valori)) continue; if (!completi.has(k)) return null; tot += r.valori[k]; }
  return tot || null;
}
