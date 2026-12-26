/**
 * Anomalie trasparenti (prompt «sito intelligente», fase 3): un numero per rotta di una DS in un mese è un'anomalia solo se si
 * allontana, nello stesso verso, sia dalla sua storia (mediana degli ultimi mesi della stessa DS) sia dalle altre DS dello
 * stesso mese (mediana), oltre soglie dichiarate. Il perché in una riga: è cambiato il numeratore (costo o ricavo) o le rotte.
 * Si guardano solo i mesi con dati completi (non parziali né con voci mancanti). Regole pure, niente scatole nere.
 */

export type Metrica = "ricavoRotta" | "personaleRotta" | "mezziRotta" | "carburanteRotta";
export const NOME_METRICA: Record<Metrica, string> = { ricavoRotta: "Ricavo per rotta", personaleRotta: "Costo del personale per rotta", mezziRotta: "Costo dei furgoni per rotta", carburanteRotta: "Carburante per rotta" };
const NUMERATORE: Record<Metrica, string> = { ricavoRotta: "il fatturato", personaleRotta: "il costo del personale", mezziRotta: "il costo dei furgoni", carburanteRotta: "il carburante" };

/** Soglie proposte (da confermare dal titolare): scostamento dalla storia della DS e dalle altre DS dello stesso mese. */
export const SOGLIE_ANOMALIA = { storico: 0.15, station: 0.15, mesiStorico: 3, finestra: 6 } as const;

export type Punto = { ds: string; mese: string; metrica: Metrica; num: number; rotte: number; stima: boolean };
export type Anomalia = { ds: string; mese: string; metrica: Metrica; rotte: number; impattoMese: number; valore: number; storico: number; altre: number; scostStorico: number; scostAltre: number; stima: boolean; perche: string };

const mediana = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b), n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : NaN; };
const pct = (x: number) => `${x > 0 ? "+" : ""}${Math.round(x * 100)}%`;
const eur = (x: number) => `${Math.round(x).toLocaleString("it-IT", { useGrouping: "always" })} €`;
const val = (p: Punto) => p.num / p.rotte;

/**
 * Con cosa si confronta un numero: la storia della sua DS e le altre DS dello stesso mese. Null = non si può giudicare (poca
 * storia o meno di 3 altre DS con il dato): non vuol dire che è nel solito.
 */
function confronto(punti: Punto[], p: Punto, soglie: typeof SOGLIE_ANOMALIA): { storia: Punto[]; altre: Punto[] } | null {
  const storia = punti.filter((x) => x.ds === p.ds && x.metrica === p.metrica && x.mese < p.mese && x.rotte > 0).sort((a, b) => b.mese.localeCompare(a.mese)).slice(0, soglie.finestra);
  const altre = punti.filter((x) => x.mese === p.mese && x.metrica === p.metrica && x.ds !== p.ds && x.rotte > 0);
  return storia.length < soglie.mesiStorico || altre.length < 3 ? null : { storia, altre };
}

/** Le DS del mese con almeno un numero confrontato davvero (la stessa condizione di `anomalie`). */
export function stationGiudicate(punti: Punto[], mese: string, soglie = SOGLIE_ANOMALIA): string[] {
  return [...new Set(punti.filter((p) => p.mese === mese && p.rotte > 0 && confronto(punti, p, soglie)).map((p) => p.ds))].sort();
}

/** Le anomalie del mese `mese`, ognuna con i dati che la reggono e il perché. */
export function anomalie(punti: Punto[], mese: string, soglie = SOGLIE_ANOMALIA): Anomalia[] {
  const out: Anomalia[] = [];
  for (const p of punti.filter((x) => x.mese === mese && x.rotte > 0)) {
    const c = confronto(punti, p, soglie);
    if (!c) continue;
    const { storia, altre } = c;
    const v = val(p), mS = mediana(storia.map(val)), mA = mediana(altre.map(val));
    if (!(mS > 0) || !(mA > 0)) continue;
    const dS = (v - mS) / mS, dA = (v - mA) / mA;
    if (Math.abs(dS) < soglie.storico || Math.abs(dA) < soglie.station || Math.sign(dS) !== Math.sign(dA)) continue;
    // perché: quanto si sono mossi il numeratore e le rotte rispetto alla mediana degli ultimi mesi della DS
    const numS = mediana(storia.map((x) => x.num)), rotteS = mediana(storia.map((x) => x.rotte));
    const dNum = numS ? (p.num - numS) / numS : 0, dRotte = rotteS ? (p.rotte - rotteS) / rotteS : 0;
    const ass = (x: number) => `${Math.abs(Math.round(x * 100))}%`;
    const num = `${NUMERATORE[p.metrica]} è ${dNum >= 0 ? "salito" : "sceso"} del ${ass(dNum)}`, rot = `le rotte sono ${dRotte >= 0 ? "salite" : "scese"} del ${ass(dRotte)}`;
    const motore = Math.abs(dNum) >= Math.abs(dRotte) ? `${num} mentre ${rot}` : `${rot} mentre ${num}`;
    // impatto del mese: quanto vale la differenza dal solito su tutte le rotte del mese (costo in più o ricavo in meno)
    out.push({ ds: p.ds, mese, metrica: p.metrica, rotte: p.rotte, impattoMese: Math.round(Math.abs(v - mS) * p.rotte), valore: Math.round(v * 100) / 100, storico: Math.round(mS * 100) / 100, altre: Math.round(mA * 100) / 100, scostStorico: dS, scostAltre: dA, stima: p.stima,
      perche: `${eur(v)} a rotta contro ${eur(mS)} dei suoi ultimi ${storia.length} mesi (${pct(dS)}) e ${eur(mA)} delle altre DS (${pct(dA)}): ${motore} rispetto al solito${p.stima ? ". Attenzione: questa voce nel mese è stimata, non contabile" : ""}.` });
  }
  return out.sort((a, b) => Math.abs(b.scostStorico) - Math.abs(a.scostStorico));
}
