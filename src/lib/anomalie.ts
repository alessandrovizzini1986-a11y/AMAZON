import "server-only";
import { unstable_cache } from "next/cache";
import { db } from "@/lib/db";
import { oggiRoma } from "@/lib/compliance/dati";
import { contoEconomico } from "@/lib/conto/dati";
import { contaRotte, dsAmazon } from "@/domain/fatture/fatturato";
import { CACHE_MAX_SECONDI, versioneDati } from "@/lib/versioneDati";
import { anomalie, type Anomalia, type Metrica, type Punto } from "@/domain/anomalie";

/**
 * Anomalie dei numeri per rotta (regole in src/domain/anomalie.ts), con il backtest degli ultimi mesi chiusi: per ognuno le
 * anomalie che il sito avrebbe segnalato con la storia di allora. Costi e ricavi dal Conto economico (stessa funzione della
 * pagina), rotte fatturate con la regola di Fatturato. Solo mesi completi. In cache finché non cambiano i dati.
 */
export type RisultatoAnomalie = { mesi: string[]; esclusi: { ds: string; mese: string; motivo: string }[]; perMese: Record<string, Anomalia[]> };

export async function anomalieRotte(oggi = oggiRoma()): Promise<RisultatoAnomalie> {
  const v = await versioneDati();
  return unstable_cache(() => calcola(oggi), ["anomalie", oggi, v], { revalidate: CACHE_MAX_SECONDI })();
}

async function calcola(oggi: string): Promise<RisultatoAnomalie> {
  const anno = Number(oggi.slice(0, 4));
  const da = `${anno - 1}-07`, a = oggi.slice(0, 7);
  const [conti, linee] = await Promise.all([
    contoEconomico(da, a),
    db.amazonInvoiceLine.groupBy({ by: ["ds", "data", "classe"], where: { data: { gte: new Date(`${da}-01T00:00:00Z`) } }, _sum: { quantita: true } }),
  ]);
  const per = new Map<string, { ds: string; classe: string; quantita: number; data: string }[]>();
  for (const l of linee) { const ds = dsAmazon(l.ds), data = l.data.toISOString().slice(0, 10), k = `${ds}|${data.slice(0, 7)}`; const x = per.get(k) ?? []; x.push({ ds, classe: l.classe, quantita: l._sum.quantita ?? 0, data }); per.set(k, x); }
  const punti: Punto[] = [], esclusi: RisultatoAnomalie["esclusi"] = [];
  for (const c of conti) for (const r of c.perStation) {
    const st = r.completezza?.stato;
    if (st === "parziale" || st === "mancante") { esclusi.push({ ds: r.chiave, mese: c.mese, motivo: st === "parziale" ? "mese non ancora fatturato tutto" : `manca: ${r.completezza!.mancanti.join(", ")}` }); continue; }
    const rotte = contaRotte(per.get(`${r.chiave}|${c.mese}`) ?? []);
    if (!rotte) continue;
    // stimata = la voce stessa è nella lista delle stime del mese («personale (stima)», «mezzi (canoni…)»)
    const stimata = (voce: string) => !!r.completezza?.stime.some((s) => s.startsWith(voce));
    const metti = (metrica: Metrica, num: number | null, voce: string) => { if (num !== null && num > 0) punti.push({ ds: r.chiave, mese: c.mese, metrica, num, rotte, stima: stimata(voce) }); };
    metti("ricavoRotta", r.ricavi.valore, "ricavi"); metti("personaleRotta", r.costi.personale.valore, "personale"); metti("mezziRotta", r.costi.mezzi.valore, "mezzi"); metti("carburanteRotta", r.costi.carburante.valore, "carburante");
  }
  // gli ultimi 4 mesi con punti: il più recente è «oggi», gli altri sono il backtest
  const mesi = [...new Set(punti.map((p) => p.mese))].sort().slice(-4);
  return { mesi, esclusi: esclusi.filter((e) => e.mese >= (mesi[0] ?? "")), perMese: Object.fromEntries(mesi.map((m) => [m, anomalie(punti, m)])) };
}
