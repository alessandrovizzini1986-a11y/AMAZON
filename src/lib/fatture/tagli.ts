import "server-only";
import { unstable_cache } from "next/cache";
import { db } from "@/lib/db";
import { versioneDati } from "@/lib/versioneDati";
import { dsAmazon } from "@/domain/fatture/fatturato";
import { CLASSE_TAGLIO, righeTagli, type GruppoFattura, type RigaTaglio } from "@/domain/fatture/tagli";

// Tagli della mattina dalle fatture: il database somma per giorno, station e classe (rotte e «AMZL Late Cancel»), il sito
// riceve solo quelle somme e le mette in fila per giorno e station. In cache finché le fatture non cambiano.

export type DatiTagli = { righe: RigaTaglio[]; anni: number[]; /** ultimo giorno in fattura nel periodo */ fino: string | null; /** fatturato netto dello stesso periodo e delle stesse station: la base per il peso dei tagli */ fatturato: number };

async function leggi(anno: number | null): Promise<DatiTagli> {
  const dove = anno ? { data: { gte: new Date(`${anno}-01-01T00:00:00Z`), lt: new Date(`${anno + 1}-01-01T00:00:00Z`) } } : {};
  const [gruppi, primo, ultimo, fatturato] = await Promise.all([
    db.amazonInvoiceLine.groupBy({ by: ["data", "ds", "classe"], where: { ...dove, OR: [{ classe: CLASSE_TAGLIO }, { classe: { startsWith: "ND_" } }, { classe: { startsWith: "SD_" } }] }, _sum: { quantita: true, avere: true } }),
    db.amazonInvoiceLine.aggregate({ where: { classe: CLASSE_TAGLIO }, _min: { data: true }, _max: { data: true } }),
    db.amazonInvoiceLine.aggregate({ where: dove, _max: { data: true } }),
    db.amazonInvoiceLine.groupBy({ by: ["ds"], where: dove, _sum: { avere: true } }),
  ]);
  const somme: GruppoFattura[] = gruppi.map((g) => ({ data: g.data.toISOString().slice(0, 10), ds: dsAmazon(g.ds), classe: g.classe, quantita: g._sum.quantita ?? 0, avere: Number(g._sum.avere ?? 0) }));
  const da = primo._min.data?.getUTCFullYear(), a = primo._max.data?.getUTCFullYear();
  return {
    righe: righeTagli(somme), anni: da && a ? Array.from({ length: a - da + 1 }, (_, i) => a - i) : [],
    fino: ultimo._max.data?.toISOString().slice(0, 10) ?? null, fatturato: fatturato.reduce((t, f) => t + Number(f._sum.avere ?? 0), 0),
  };
}

/** Tagli della mattina di un anno (o di tutti gli anni, con null). `solo` = la station di chi ne vede una sola. */
export async function datiTagli(anno: number | null, solo: string | null = null): Promise<DatiTagli> {
  const v = await versioneDati();
  const d = await unstable_cache(() => leggi(anno), ["tagli-mattina", "2", String(anno ?? "tutti"), v], { revalidate: 3600 })();
  if (!solo) return d;
  // chi ha una station vede la sua: il fatturato di base si rilegge solo per quella
  const dove = anno ? { data: { gte: new Date(`${anno}-01-01T00:00:00Z`), lt: new Date(`${anno + 1}-01-01T00:00:00Z`) } } : {};
  const f = await db.amazonInvoiceLine.groupBy({ by: ["ds"], where: dove, _sum: { avere: true } });
  return { ...d, righe: d.righe.filter((r) => r.ds === solo), fatturato: f.filter((x) => dsAmazon(x.ds) === solo).reduce((t, x) => t + Number(x._sum.avere ?? 0), 0) };
}
