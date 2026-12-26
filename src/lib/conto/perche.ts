import "server-only";
import { db } from "@/lib/db";
import { meseSpostato } from "@/lib/mesi";
import { contaRotte, dsAmazon } from "@/domain/fatture/fatturato";
import { VOCI_COSTO } from "@/domain/conto/economico";
import { spiegaMargine, type Spiegazione } from "@/domain/conto/perche";
import type { ContoMese } from "@/lib/conto/dati";

/** Rotte fatturate per DS e mese (regola di Fatturato, come le anomalie): somme fatte dal database, poche righe. */
export async function rotteDsMese(da: string, a: string): Promise<Map<string, number>> {
  const linee = await db.amazonInvoiceLine.groupBy({ by: ["ds", "data", "classe"], where: { data: { gte: new Date(`${da}-01T00:00:00Z`), lt: new Date(`${meseSpostato(a, 1)}-01T00:00:00Z`) } }, _sum: { quantita: true } });
  const per = new Map<string, { ds: string; classe: string; quantita: number; data: string }[]>();
  for (const l of linee) { const ds = dsAmazon(l.ds), data = l.data.toISOString().slice(0, 10), k = `${ds}|${data.slice(0, 7)}`; const x = per.get(k) ?? []; x.push({ ds, classe: l.classe, quantita: l._sum.quantita ?? 0, data }); per.set(k, x); }
  return new Map([...per].map(([k, r]) => [k, contaRotte(r)]));
}

export type PercheDs = { ds: string; stima: boolean; spiegazione: Spiegazione | null; motivo: string | null };

/**
 * Perché si muove il margine di ogni DS dal mese prima a `mese` (regola in src/domain/conto/perche.ts), con i conti del
 * Conto economico (stessi numeri della pagina). Solo mesi completi da tutte e due le parti: con un mese parziale o una voce
 * mancante la frase non si scrive e si dice perché.
 */
export async function percheMargine(conti: ContoMese[], mese: string, nomi: Record<string, string>): Promise<PercheDs[]> {
  const prima = meseSpostato(mese, -1);
  const cP = conti.find((c) => c.mese === prima), cD = conti.find((c) => c.mese === mese);
  if (!cP || !cD) return [];
  const rotte = await rotteDsMese(prima, mese).catch(() => new Map<string, number>());
  const out: PercheDs[] = [];
  for (const d of cD.perStation) {
    if (d.chiave === "GLS") continue;
    const p = cP.perStation.find((x) => x.chiave === d.chiave);
    const incompleto = [d, p].find((x) => !x || x.completezza?.stato === "parziale" || x.completezza?.stato === "mancante");
    if (incompleto !== undefined) { out.push({ ds: d.chiave, stima: false, spiegazione: null, motivo: !p ? "manca il mese prima" : `${incompleto === d ? "questo mese" : "il mese prima"} non è completo${incompleto?.completezza?.mancanti.length ? ` (manca: ${incompleto.completezza.mancanti.join(", ")})` : " (fatture non ancora tutte)"}` }); continue; }
    const conto = (r: typeof d, m: string) => ({ ricavi: r.ricavi.valore ?? 0, costi: Object.fromEntries(VOCI_COSTO.map((v) => [v, r.costi[v].valore ?? 0])), rotte: rotte.get(`${r.chiave}|${m}`) ?? 0 });
    const s = spiegaMargine(d.chiave, conto(p!, prima), conto(d, mese), nomi);
    out.push({ ds: d.chiave, stima: d.completezza?.stato === "stima" || p!.completezza?.stato === "stima", spiegazione: s, motivo: s ? null : "in uno dei due mesi non ci sono rotte in fattura" });
  }
  return out.sort((a, b) => Math.abs(b.spiegazione?.delta ?? 0) - Math.abs(a.spiegazione?.delta ?? 0));
}
