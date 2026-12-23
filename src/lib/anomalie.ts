import "server-only";
import { unstable_cache } from "next/cache";
import { oggiRoma } from "@/lib/compliance/dati";
import { contoEconomico } from "@/lib/conto/dati";
import { rotteDsMese } from "@/lib/conto/perche";
import { CACHE_MAX_SECONDI, versioneDati } from "@/lib/versioneDati";
import { anomalie, stationGiudicate, type Anomalia, type Metrica, type Punto } from "@/domain/anomalie";

/**
 * Anomalie dei numeri per rotta (regole in src/domain/anomalie.ts), con il backtest degli ultimi mesi chiusi: per ognuno le
 * anomalie che il sito avrebbe segnalato con la storia di allora. Costi e ricavi dal Conto economico (stessa funzione della
 * pagina), rotte fatturate con la regola di Fatturato. Solo mesi completi. In cache finché non cambiano i dati.
 */
/** `giudicate`: per ogni mese le DS confrontate davvero (con troppe poche DS complete nessuna, e «niente fuori dal solito» non si può dire). */
export type RisultatoAnomalie = { mesi: string[]; esclusi: { ds: string; mese: string; motivo: string }[]; perMese: Record<string, Anomalia[]>; giudicate: Record<string, string[]> };

export async function anomalieRotte(oggi = oggiRoma()): Promise<RisultatoAnomalie> {
  const v = await versioneDati();
  return unstable_cache(() => calcola(oggi), ["anomalie-2", oggi, v], { revalidate: CACHE_MAX_SECONDI })();
}

async function calcola(oggi: string): Promise<RisultatoAnomalie> {
  const anno = Number(oggi.slice(0, 4));
  const da = `${anno - 1}-07`, a = oggi.slice(0, 7);
  const [conti, rottePer] = await Promise.all([
    contoEconomico(da, a),
    rotteDsMese(da, a),
  ]);
  const punti: Punto[] = [], esclusi: RisultatoAnomalie["esclusi"] = [];
  for (const c of conti) for (const r of c.perStation) {
    const st = r.completezza?.stato;
    if (st === "parziale" || st === "mancante") { esclusi.push({ ds: r.chiave, mese: c.mese, motivo: st === "parziale" ? "mese non ancora fatturato tutto" : `manca: ${r.completezza!.mancanti.join(", ")}` }); continue; }
    const rotte = rottePer.get(`${r.chiave}|${c.mese}`);
    if (!rotte) continue;
    // stimata = la voce stessa è nella lista delle stime del mese («personale (stima)», «mezzi (canoni…)»)
    const stimata = (voce: string) => !!r.completezza?.stime.some((s) => s.startsWith(voce));
    const metti = (metrica: Metrica, num: number | null, voce: string) => { if (num !== null && num > 0) punti.push({ ds: r.chiave, mese: c.mese, metrica, num, rotte, stima: stimata(voce) }); };
    metti("ricavoRotta", r.ricavi.valore, "ricavi"); metti("personaleRotta", r.costi.personale.valore, "personale"); metti("mezziRotta", r.costi.mezzi.valore, "mezzi"); metti("carburanteRotta", r.costi.carburante.valore, "carburante");
  }
  // gli ultimi 4 mesi con punti: il più recente è «oggi», gli altri sono il backtest
  const mesi = [...new Set(punti.map((p) => p.mese))].sort().slice(-4);
  return { mesi, esclusi: esclusi.filter((e) => e.mese >= (mesi[0] ?? "")), perMese: Object.fromEntries(mesi.map((m) => [m, anomalie(punti, m)])), giudicate: Object.fromEntries(mesi.map((m) => [m, stationGiudicate(punti, m)])) };
}
