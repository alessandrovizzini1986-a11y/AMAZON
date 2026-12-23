import "server-only";
import { db } from "@/lib/db";
import { contoEconomico } from "@/lib/conto/dati";
import { gruppoDi, gruppoGls } from "@/domain/consuntivo/completo";
import { rotteDsMese } from "@/lib/conto/perche";
import { rotteGls } from "@/lib/gls/mandati";
import { DS_FATTURATO, dsAmazon } from "@/domain/fatture/fatturato";
import { divisioneNota, meseIntero, type RotteMese } from "@/domain/gls/rotte";
import type { MeseCosti } from "@/domain/conto/perRotta";

export type Cliente = "amazon" | "gls";
/** Di cosa è fatta una voce in un mese: nome (la tipologia di costo della contabilità) ed euro. */
export type DentroVoce = { nome: string; euro: number };
export type CostiPerRotta = { cliente: Cliente; ds: string | null; anno: string; mesi: MeseCosti[]; /** GLS: le rotte dei mandati, mese per mese */ rotteGls: RotteMese[]; /** di cosa sono fatti gli «altri costi» di ogni mese con la contabilità (AAAA-MM) */ altri: Record<string, DentroVoce[]> };

/** «ALBERGHI» → «Alberghi»; le sigle corte restano maiuscole («PC», «DPI»). */
const nomeTipologia = (s: string) => { const t = s.trim(); return !t ? "Senza tipologia" : t.length <= 3 ? t.toUpperCase() : t.charAt(0).toUpperCase() + t.slice(1).toLowerCase(); };
/**
 * Gli «altri costi» mese per mese, divisi per tipologia di costo della contabilità (alberghi, software, DPI…): le stesse righe
 * e la stessa regola del Conto economico (`gruppoGls` per GLS; `gruppoDi` per Amazon, tutte le 7 station o una, senza le righe
 * senza DS), quindi sommate danno la voce «Altri costi» del mese. La somma la fa il database; niente nomi di fornitori (si
 * vedono in Costo del personale → Consuntivo). Un mese senza contabilità non ha il dettaglio (per Amazon lì la voce è una stima).
 */
async function altriCostiDentro(cliente: Cliente, anno: string, ds: string | null): Promise<Record<string, DentroVoce[]>> {
  const righe = await db.consuntivoRiga.groupBy({ by: ["mese", "ds", "categoria", "tipologia", "fornitore"], where: { anno: Number(anno), cdc: cliente === "gls" ? "5565" : "5569", categoria: { not: "RICAVO" } }, _sum: { accantonato: true, effettivo: true } }).catch(() => []);
  const per = new Map<string, Map<string, number>>();
  for (const r of righe) {
    if (cliente === "gls") { if (gruppoGls(r.categoria, r.tipologia, r.fornitore) !== "ALTRO") continue; }
    else { const d = dsAmazon(r.ds); if (gruppoDi(r.categoria, r.tipologia, r.fornitore) !== "ALTRO" || !(ds ? d === ds : DS_FATTURATO.includes(d))) continue; }
    const m = `${anno}-${String(r.mese).padStart(2, "0")}`, nome = /BEEDEEZ/i.test(r.fornitore) ? "Corsi di formazione" : nomeTipologia(r.tipologia || r.categoria); // Beedeez è scritto tra i pedaggi, ma sono corsi
    const x = per.get(m) ?? per.set(m, new Map()).get(m)!;
    x.set(nome, (x.get(nome) ?? 0) + Number(r._sum.accantonato ?? 0) + Number(r._sum.effettivo ?? 0));
  }
  return Object.fromEntries([...per].map(([m, x]) => [m, [...x].map(([nome, euro]) => ({ nome, euro: Math.round(euro * 100) / 100 })).filter((d) => d.euro !== 0).sort((a, b) => b.euro - a.euro)]));
}

/**
 * I costi del Conto economico e le rotte dello stesso mese, per Amazon (tutta, o una station) o per GLS: i conti li fa
 * `src/domain/conto/perRotta.ts`. Stesse letture del Conto economico più le rotte: niente di nuovo dal database.
 */
export async function costiPerRotta(cliente: Cliente, anno: string, ds: string | null = null): Promise<CostiPerRotta> {
  const da = `${anno}-01`, a = `${anno}-12`;
  const conti = await contoEconomico(da, a);
  if (cliente === "gls") {
    const [rotte, altri] = await Promise.all([rotteGls(da, a), altriCostiDentro("gls", anno, null)]);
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
    return { cliente, ds: null, anno, mesi, rotteGls: rotte, altri };
  }
  const [rotte, altri] = await Promise.all([rotteDsMese(da, a), altriCostiDentro("amazon", anno, ds)]);
  const mesi = conti.map((c): MeseCosti | null => {
    const riga = ds ? c.perStation.find((x) => x.chiave === ds) : c.amazon;
    if (!riga) return null;
    const rr = ds ? rotte.get(`${ds}|${c.mese}`) ?? 0 : DS_FATTURATO.reduce((s, d) => s + (rotte.get(`${d}|${c.mese}`) ?? 0), 0);
    if (riga.ricavi.valore === null && !rr) return null;
    const k = riga.completezza;
    return {
      mese: c.mese, rotte: rr || null, intero: riga.ricavi.valore !== null && k?.stato !== "parziale" && !k?.ricaviFinoAl, ricavi: riga.ricavi.valore,
      costi: { personale: riga.costi.personale.valore, furgoni: riga.costi.mezzi.valore, carburante: riga.costi.carburante.valore, pedaggi: riga.costi.pedaggi.valore, parcheggi: riga.costi.parcheggi.valore, ...(riga.costi.altri.valore === null ? {} : { altri: riga.costi.altri.valore }) },
      elettriche: null, normali: null,
      mancanti: [...(k?.mancanti ?? []), ...(k?.ricaviFinoAl ? [`fatture solo fino al ${k.ricaviFinoAl.split("-").reverse().join("/")}`] : [])], stime: k?.stime ?? [],
    };
  }).filter((m): m is MeseCosti => m !== null);
  return { cliente, ds, anno, mesi, rotteGls: [], altri };
}
