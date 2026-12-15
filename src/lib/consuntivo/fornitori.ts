import "server-only";
import { db } from "@/lib/db";

/**
 * Costi per fornitore dal consuntivo contabile (`ConsuntivoRiga`, file "Outsourcing SOLITO" / "FO PER VALERIO").
 * Costo = accantonato + effettivo, come nel Cruscotto e nel Conto economico; i ricavi (categoria RICAVO) non sono fornitori.
 * Le somme le fa il database: al sito arrivano solo i totali (regola del traffico, CLAUDE.md).
 */
export const CLIENTE: Record<string, string> = { "5569": "Amazon", "5565": "GLS" };
export const SENZA_FORNITORE = "(senza fornitore: costo del lavoro)";

export type RigaFornitore = { fornitore: string; cdc: string; tipologie: string[]; perAnno: Record<number, number>; righe: number };

/** Elenco dei fornitori con il totale per anno e cliente (CDC); `cerca` filtra per nome (maiuscole e minuscole uguali). */
export async function elencoFornitori(cerca = ""): Promise<{ righe: RigaFornitore[]; anni: number[]; mesiPerAnno: Record<number, number> }> {
  const dove = { categoria: { not: "RICAVO" }, ...(cerca ? { fornitore: { contains: cerca, mode: "insensitive" as const } } : {}) };
  const [somme, tip, ultimi] = await Promise.all([
    db.consuntivoRiga.groupBy({ by: ["fornitore", "cdc", "anno"], where: dove, _sum: { accantonato: true, effettivo: true }, _count: { _all: true } }),
    db.consuntivoRiga.groupBy({ by: ["fornitore", "cdc", "tipologia"], where: dove }),
    db.consuntivoRiga.groupBy({ by: ["anno"], _max: { mese: true } }),
  ]);
  const per = new Map<string, RigaFornitore>();
  for (const s of somme) {
    const k = `${s.fornitore}|${s.cdc}`;
    const x = per.get(k) ?? { fornitore: s.fornitore, cdc: s.cdc, tipologie: [], perAnno: {}, righe: 0 };
    x.perAnno[s.anno] = (x.perAnno[s.anno] ?? 0) + Number(s._sum.accantonato ?? 0) + Number(s._sum.effettivo ?? 0);
    x.righe += s._count._all;
    per.set(k, x);
  }
  for (const t of tip) per.get(`${t.fornitore}|${t.cdc}`)?.tipologie.push(t.tipologia);
  const anni = [...new Set(somme.map((s) => s.anno))].sort();
  const ultimo = anni[anni.length - 1];
  const righe = [...per.values()].sort((a, b) => (b.perAnno[ultimo] ?? 0) - (a.perAnno[ultimo] ?? 0) || a.fornitore.localeCompare(b.fornitore));
  return { righe, anni, mesiPerAnno: Object.fromEntries(ultimi.map((u) => [u.anno, u._max.mese ?? 0])) };
}

/** Un fornitore mese per mese e per DS (ds vuota = costo non ripartito su una DS), con le tipologie di costo. */
export async function dettaglioFornitore(fornitore: string, cdc: string) {
  const righe = await db.consuntivoRiga.groupBy({
    by: ["anno", "mese", "ds", "tipologia"], where: { fornitore, cdc, categoria: { not: "RICAVO" } }, _sum: { accantonato: true, effettivo: true },
  });
  return righe.map((r) => ({ mese: `${r.anno}-${String(r.mese).padStart(2, "0")}`, ds: r.ds, tipologia: r.tipologia, importo: Number(r._sum.accantonato ?? 0) + Number(r._sum.effettivo ?? 0) }));
}

/** Ricavi GLS (CDC 5565) per mese dallo stesso consuntivo: per GLS non ci sono fatture nel sito, la base della percentuale è questa. */
export async function ricaviGlsMese(): Promise<Record<string, number>> {
  const r = await db.consuntivoRiga.groupBy({ by: ["anno", "mese"], where: { cdc: "5565", categoria: "RICAVO" }, _sum: { fatturato: true } });
  return Object.fromEntries(r.map((x) => [`${x.anno}-${String(x.mese).padStart(2, "0")}`, Number(x._sum.fatturato ?? 0)]));
}
