import "server-only";
import { unstable_cache } from "next/cache";
import { db } from "@/lib/db";
import { oggiRoma } from "@/lib/compliance/dati";
import { DS_FATTURATO, contaRotte, dsAmazon } from "@/domain/fatture/fatturato";
import { giorni, rotteGiorno, statoAlla } from "@/domain/forecast/storico";
import { addGiorni, inizioSettimana } from "@/domain/forecast/settimane";
import { versioniForecast } from "@/lib/forecastVersioni";
import { ultimaQueryStd } from "@/lib/personale/std";
import { cessato } from "@/domain/personale/std";
import { righeRecapBuste } from "@/lib/personale/archivioBuste";
import { CACHE_MAX_SECONDI, versioneDati } from "@/lib/versioneDati";
import { fattureDal, backtestPersone, fabbisogno, falsiAllarmi, leve, personePerRotta, sogliaAllarme, type Leva, type PuntoStorico, type RigaFabbisogno, type Uscita } from "@/domain/personale/fabbisogno";

export const SETTIMANE_AVANTI = 6;

export type FabbisognoDs = {
  ds: string; inForza: { sic: number; std: number }; rotteSettimana: number | null; k: number | null; soglia: number;
  righe: (RigaFabbisogno & { allarme: boolean; leve: Leva[] })[];
  costoStdMese: number | null; backtest: ReturnType<typeof backtestPersone>;
  /** mesi del backtest in cui l'allarme sarebbe scattato senza motivo (le rotte sono state fatte con meno persone) */
  falsiAllarmi: number;
};
export type Fabbisogno = {
  /** false = il file dell'agenzia non c'è o non si è letto: mezza squadra è sconosciuta, quindi `righe` è vuoto e nessuno dice «bastano» */
  stdLetto: boolean;
  oggi: string; settimaneBase: string[]; ds: FabbisognoDs[]; mesiBacktest: string[] };

/**
 * Persone per le rotte nelle prossime settimane, per DS (regole in src/domain/personale/fabbisogno.ts). Solo somme dal
 * database; in cache finché non cambiano i dati (versioneDati), al massimo un'ora. Nessun avviso: prima il titolare vede il backtest.
 */
export async function fabbisognoPersone(oggi = oggiRoma()): Promise<Fabbisogno> {
  const v = await versioneDati();
  try {
    return await unstable_cache(async () => { const x = await calcola(oggi); if (!x.stdLetto) throw new SenzaStd(x); return x; }, ["fabbisogno", "2", oggi, v], { revalidate: CACHE_MAX_SECONDI })();
  } catch (e) { if (e instanceof SenzaStd) return e.dati; throw e; }
}
/** Senza i somministrati il risultato si mostra, ma non si tiene in cache (un errore passeggero non deve durare un'ora). */
class SenzaStd extends Error { constructor(public dati: Fabbisogno) { super("contratti dei somministrati non letti"); } }

async function calcola(oggi: string): Promise<Fabbisogno> {
  const w0 = addGiorni(inizioSettimana(oggi), 7), fine = addGiorni(w0, 7 * SETTIMANE_AVANTI);
  const indietro = addGiorni(inizioSettimana(oggi), -7 * 8);
  const [vers, fc, linee, orgV, std, recap] = await Promise.all([
    versioniForecast(),
    db.forecastRoute.findMany({ where: { data: { gte: new Date(`${w0}T00:00:00Z`), lt: new Date(`${fine}T00:00:00Z`) } }, select: { fileId: true, data: true, station: true, cycle: true, classe: true, routes: true } }),
    db.amazonInvoiceLine.groupBy({ by: ["ds", "data", "classe"], where: { data: { gte: new Date(`${fattureDal(oggi)}T00:00:00Z`) } }, _sum: { quantita: true } }),
    db.organicoPersona.findFirst({ orderBy: { versione: "desc" }, select: { versione: true } }),
    ultimaQueryStd().catch(() => null),
    righeRecapBuste().catch(() => []),
  ]);
  const org = orgV ? await db.organicoPersona.findMany({ where: { versione: orgV.versione }, select: { station: true, dataCessazione: true } }) : [];

  // rotte previste per DS e settimana (forecast in uso)
  const prev = new Map<string, number>();
  for (const g of giorni(statoAlla(vers, fc.map((r) => ({ fileId: r.fileId, data: r.data.toISOString().slice(0, 10), station: dsAmazon(r.station), cycle: r.cycle, classe: r.classe, routes: r.routes })), "9999-12-31"))) {
    const k = `${g.station}|${inizioSettimana(g.data)}`;
    prev.set(k, (prev.get(k) ?? 0) + rotteGiorno(g));
  }
  // rotte fatturate per DS e settimana, e per DS e mese (stessa regola di Fatturato)
  const righe = linee.map((l) => ({ ds: dsAmazon(l.ds), data: l.data.toISOString().slice(0, 10), classe: l.classe, quantita: l._sum.quantita ?? 0 }));
  const perChiave = (chiave: (r: (typeof righe)[number]) => string) => {
    const g = new Map<string, typeof righe>();
    for (const r of righe) { const k = chiave(r); const a = g.get(k) ?? []; a.push(r); g.set(k, a); }
    return new Map([...g].map(([k, xs]) => [k, contaRotte(xs)]));
  };
  const settFatt = perChiave((r) => `${r.ds}|${inizioSettimana(r.data)}`);
  const meseFatt = perChiave((r) => `${r.ds}|${r.data.slice(0, 7)}`);
  const giorniMese = (m: string) => new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)), 0)).getUTCDate();

  // backtest: persone del mese (buste SIC + STD della station) contro rotte fatturate del mese
  const storico: PuntoStorico[] = [];
  const mesiSicStd = [...new Set(recap.filter((r) => r.gruppo === "SIC").map((r) => r.mese))].filter((m) => recap.some((r) => r.gruppo === "STD" && r.mese === m));
  for (const ds of DS_FATTURATO) for (const m of mesiSicStd) {
    const persone = recap.filter((r) => r.mese === m && dsAmazon(r.station) === ds).reduce((a, r) => a + r.teste, 0);
    const rotte = meseFatt.get(`${ds}|${m}`) ?? 0;
    if (persone && rotte) storico.push({ ds, mese: m, persone, rotteSettimana: (rotte / giorniMese(m)) * 7 });
  }
  const bt = backtestPersone(storico);

  const out: FabbisognoDs[] = [];
  const contratti = (std?.contratti ?? []).filter((c) => c.cliente === "AMAZON");
  for (const ds of DS_FATTURATO) {
    // in forza oggi e uscite già note
    const sic = org.filter((p) => dsAmazon(p.station) === ds && (!p.dataCessazione || p.dataCessazione.toISOString().slice(0, 10) > oggi));
    const stdDs = contratti.filter((c) => c.station === ds && !cessato(c, oggi));
    const uscite: Uscita[] = [
      ...sic.filter((p) => p.dataCessazione).map((p) => ({ giorno: p.dataCessazione!.toISOString().slice(0, 10), gruppo: "SIC" as const })),
      ...stdDs.filter((c) => c.dataRealeFine).map((c) => ({ giorno: c.dataRealeFine!, gruppo: "STD" as const })),
    ];
    const costi = stdDs.map((c) => (c.costoOrario && c.oreSettimana ? (c.costoOrario * c.oreSettimana * 52) / 12 : null)).filter((x): x is number => x !== null);
    const costoStdMese = costi.length ? Math.round(costi.reduce((a, x) => a + x, 0) / costi.length) : null;
    // rotte a settimana di oggi: media delle ultime 4 settimane chiuse con rotte in fattura
    const ultime: number[] = [];
    for (let w = addGiorni(inizioSettimana(oggi), -7); w >= indietro && ultime.length < 4; w = addGiorni(w, -7)) { const r = settFatt.get(`${ds}|${w}`); if (r) ultime.push(r); }
    const rotteSettimana = ultime.length ? ultime.reduce((a, x) => a + x, 0) / ultime.length : null;
    const inForza = sic.length + stdDs.length;
    // senza i contratti dei somministrati le persone per rotta sarebbero dei soli dipendenti: il conto non si fa
    const k = rotteSettimana && std ? personePerRotta(inForza, rotteSettimana) : null;
    const settimane = Array.from({ length: SETTIMANE_AVANTI }, (_, i) => addGiorni(w0, 7 * i)).map((s) => ({ settimana: s, rotte: prev.get(`${ds}|${s}`) ?? 0 }));
    const btDs = bt.filter((b) => b.ds === ds);
    const soglia = sogliaAllarme(btDs.map((b) => b.errore));
    out.push({ ds, inForza: { sic: sic.length, std: stdDs.length }, rotteSettimana: rotteSettimana === null ? null : Math.round(rotteSettimana), k, soglia, costoStdMese, backtest: btDs, falsiAllarmi: falsiAllarmi(btDs, soglia),
      righe: k === null ? [] : fabbisogno({ settimane, k, inForza, uscite }).map((r) => ({ ...r, allarme: r.rotte > 0 && r.mancanoConRinnovi >= soglia, leve: [] })) });
  }
  // leve: le persone in più nelle altre station nella stessa settimana
  for (const d of out) for (const r of d.righe) {
    if (!r.allarme) continue;
    // persone in più nelle altre station la stessa settimana, rinnovando i loro STD: solo oltre la loro soglia (margine d'errore)
    const surplusAltre = out.filter((o) => o.ds !== d.ds).map((o) => { const x = o.righe.find((y) => y.settimana === r.settimana); return { ds: o.ds, persone: x && -x.mancanoConRinnovi >= o.soglia ? Math.floor(-x.mancanoConRinnovi - o.soglia) : 0 }; }).filter((s) => s.persone > 0);
    r.leve = leve({ mancano: r.mancanoConRinnovi, costoStdMese: d.costoStdMese, surplusAltre });
  }
  return { stdLetto: std !== null, oggi, settimaneBase: Array.from({ length: SETTIMANE_AVANTI }, (_, i) => addGiorni(w0, 7 * i)), ds: out, mesiBacktest: [...new Set(bt.map((b) => b.mese))].sort() };
}
