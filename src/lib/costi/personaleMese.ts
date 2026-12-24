import "server-only";
import { db } from "@/lib/db";
import { dsAmazon } from "@/domain/fatture/fatturato";
import { gruppoDi } from "@/domain/consuntivo/completo";
import { MARCA_SIC_MESE } from "@/domain/costi/sic";
import { costoPersonaleMesi, type CostoPersonaleMese } from "@/domain/costi/personaleMese";
import { mesiTra, meseSpostato } from "@/lib/mesi";

/**
 * Costo del personale Amazon (SIC e STD) per mese e DS, da `da` ad `a` (AAAA-MM): contabilità, poi consuntivo
 * riconciliato, poi stima di Costi. Regola in src/domain/costi/personaleMese.ts; la usano Conto economico e Cruscotto.
 */
export async function costoPersonaleAmazon(da: string, a: string, opz: { /** true = un errore di lettura si rilancia: senza, una fonte che non si legge lascia il posto a quella dopo (la stima) senza dirlo */ rilancia?: boolean } = {}): Promise<CostoPersonaleMese[]> {
  const seFallisce = (e: unknown): never[] => { if (opz.rilancia) throw e; return []; };
  const prima = meseSpostato(da, -1);
  const anni = [...new Set(mesiTra(da, a).map((m) => Number(m.slice(0, 4))))];
  const [stime, ric, cons] = await Promise.all([
    db.stimaCosti.findMany({ where: { mese: { gte: prima, lte: a }, voce: "TOTALE", popolazione: { in: ["STD", "SIC"] } }, select: { mese: true, popolazione: true, station: true, importo: true, creataIl: true, versioneParametri: true } }).catch(seFallisce),
    db.riconciliazione.findMany({ where: { mese: { gte: prima, lte: a }, voce: "TOTALE", popolazione: { in: ["STD", "SIC"] } }, select: { mese: true, popolazione: true, station: true, consuntivo: true, creataIl: true } }).catch(seFallisce),
    db.consuntivoRiga.groupBy({ by: ["anno", "mese", "ds", "categoria", "tipologia", "fornitore"], where: { anno: { in: anni }, cdc: "5569", categoria: { not: "RICAVO" } }, _sum: { accantonato: true, effettivo: true } }).catch(seFallisce),
  ]);
  return costoPersonaleMesi(mesiTra(da, a), {
    stime: stime.map((s) => ({ mese: s.mese, pop: s.popolazione as "SIC" | "STD", station: s.station, importo: Number(s.importo), creataIl: s.creataIl.getTime(), regolaNuova: !!s.versioneParametri?.includes(MARCA_SIC_MESE) })),
    ric: ric.map((r) => ({ mese: r.mese, pop: r.popolazione as "SIC" | "STD", station: r.station, importo: Number(r.consuntivo), creataIl: r.creataIl.getTime() })),
    contabilita: cons.map((c) => ({ mese: `${c.anno}-${String(c.mese).padStart(2, "0")}`, ds: c.ds, gruppo: gruppoDi(c.categoria, c.tipologia, c.fornitore), importo: Number(c._sum.accantonato ?? 0) + Number(c._sum.effettivo ?? 0) })),
  }, dsAmazon);
}
