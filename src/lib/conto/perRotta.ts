import "server-only";
import { contoEconomico } from "@/lib/conto/dati";
import { rotteDsMese } from "@/lib/conto/perche";
import { rotteGls } from "@/lib/gls/mandati";
import { DS_FATTURATO } from "@/domain/fatture/fatturato";
import { divisioneNota, meseIntero, type RotteMese } from "@/domain/gls/rotte";
import type { MeseCosti } from "@/domain/conto/perRotta";

export type Cliente = "amazon" | "gls";
export type CostiPerRotta = { cliente: Cliente; ds: string | null; anno: string; mesi: MeseCosti[]; /** GLS: le rotte dei mandati, mese per mese */ rotteGls: RotteMese[] };

/**
 * I costi del Conto economico e le rotte dello stesso mese, per Amazon (tutta, o una station) o per GLS: i conti li fa
 * `src/domain/conto/perRotta.ts`. Stesse letture del Conto economico più le rotte: niente di nuovo dal database.
 */
export async function costiPerRotta(cliente: Cliente, anno: string, ds: string | null = null): Promise<CostiPerRotta> {
  const da = `${anno}-01`, a = `${anno}-12`;
  const conti = await contoEconomico(da, a);
  if (cliente === "gls") {
    const rotte = await rotteGls(da, a);
    const per = new Map(rotte.map((r) => [r.mese, r])), ultimo = rotte.reduce((m, r) => (r.ultimo > m ? r.ultimo : m), "");
    const mesi = conti.map((c): MeseCosti | null => {
      const g = c.gls, r = per.get(c.mese);
      if (!r && g.ricavi.valore === null && g.totaleCosti === 0) return null;
      const el = c.glsElettricita, nota = !!r && divisioneNota(r);
      const voce = (k: "personale" | "carburante" | "pedaggi" | "parcheggi" | "altri") => g.costi[k].valore;
      const mancanti = [
        r ? "" : "rotte (il mandato del mese non è caricato)",
        ...(["personale", "mezzi", "carburante", "pedaggi"] as const).filter((k) => g.costi[k].valore === null).map((k) => (k === "mezzi" ? "furgoni" : k)),
      ].filter(Boolean);
      return {
        mese: c.mese, rotte: r?.rotte ?? null, intero: !!r && meseIntero(c.mese, r.ultimo, ultimo), ricavi: g.ricavi.valore,
        // con la contabilità l'energia (Gewiss, JoinOn) si toglie dai furgoni e si mostra a parte; senza, non è separata
        costi: {
          personale: voce("personale"), furgoni: g.costi.mezzi.valore === null ? null : Math.round((g.costi.mezzi.valore - (el ?? 0)) * 100) / 100, carburante: voce("carburante"),
          ...(el === null ? {} : { elettricita: el }), pedaggi: voce("pedaggi"), parcheggi: voce("parcheggi"), ...(g.costi.altri.valore === null ? {} : { altri: g.costi.altri.valore }),
        },
        elettriche: nota ? r!.elettriche : null, normali: nota ? r!.rotte - r!.elettriche : null,
        mancanti, stime: g.completezza?.stime.filter((s) => !s.startsWith("ricavi")) ?? [],
      };
    }).filter((m): m is MeseCosti => m !== null);
    return { cliente, ds: null, anno, mesi, rotteGls: rotte };
  }
  const rotte = await rotteDsMese(da, a);
  const mesi = conti.map((c): MeseCosti | null => {
    const riga = ds ? c.perStation.find((x) => x.chiave === ds) : c.amazon;
    if (!riga) return null;
    const rr = ds ? rotte.get(`${ds}|${c.mese}`) ?? 0 : DS_FATTURATO.reduce((s, d) => s + (rotte.get(`${d}|${c.mese}`) ?? 0), 0);
    if (riga.ricavi.valore === null && !rr) return null;
    const k = riga.completezza;
    return {
      mese: c.mese, rotte: rr || null, intero: riga.ricavi.valore !== null && k?.stato !== "parziale" && !k?.ricaviFinoAl, ricavi: riga.ricavi.valore,
      costi: { personale: riga.costi.personale.valore, furgoni: riga.costi.mezzi.valore, carburante: riga.costi.carburante.valore, pedaggi: riga.costi.pedaggi.valore, parcheggi: riga.costi.parcheggi.valore },
      elettriche: null, normali: null,
      mancanti: [...(k?.mancanti ?? []), ...(k?.ricaviFinoAl ? [`fatture solo fino al ${k.ricaviFinoAl.split("-").reverse().join("/")}`] : [])], stime: k?.stime ?? [],
    };
  }).filter((m): m is MeseCosti => m !== null);
  return { cliente, ds, anno, mesi, rotteGls: [] };
}
