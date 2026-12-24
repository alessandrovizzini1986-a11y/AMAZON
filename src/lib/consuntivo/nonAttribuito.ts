import "server-only";
import { db } from "@/lib/db";

/**
 * Righe della contabilità Amazon (CDC 5569) senza DS: «non attribuito» (titolare 15/12/2026: visibili, nessuna assegnazione
 * d'ufficio). Un mese con righe che si annullano resta, a zero: dentro ci possono essere personale e furgoni con il segno opposto. Agicom non c'è: è già divisa in parti uguali sulle 7 station alla lettura del file. Somme fatte dal database.
 * null = la lettura non è riuscita: non vuol dire che non ci sono righe.
 */
export type NonAttribuito = { mese: string; importo: number; righe: number; tipologie: string[] };

export async function nonAttribuito(anno: number): Promise<NonAttribuito[] | null> {
  const r = await db.consuntivoRiga.groupBy({
    by: ["mese", "tipologia"], where: { anno, cdc: "5569", ds: "", categoria: { not: "RICAVO" }, NOT: { fornitore: { contains: "AGICOM", mode: "insensitive" } } },
    _sum: { accantonato: true, effettivo: true }, _count: { _all: true },
  }).catch((e) => { console.error("[non attribuito]", e); return null; });
  if (!r) return null;
  const per = new Map<string, NonAttribuito>();
  for (const x of r) {
    const m = `${anno}-${String(x.mese).padStart(2, "0")}`;
    const y = per.get(m) ?? { mese: m, importo: 0, righe: 0, tipologie: [] };
    y.importo += Number(x._sum.accantonato ?? 0) + Number(x._sum.effettivo ?? 0);
    y.righe += x._count._all;
    if (x.tipologia && !y.tipologie.includes(x.tipologia)) y.tipologie.push(x.tipologia);
    per.set(m, y);
  }
  return [...per.values()].map((x) => ({ ...x, importo: Math.round(x.importo * 100) / 100 })).sort((a, b) => a.mese.localeCompare(b.mese));
}
