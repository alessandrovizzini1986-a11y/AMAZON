import "server-only";
import { db } from "@/lib/db";
import { DS_FATTURATO, dsAmazon } from "@/domain/fatture/fatturato";
import { cruscotto, type CostoPersonale, type Cruscotto, type Flotta } from "@/domain/cruscotto";
import { giorni, settimane, statoAlla } from "@/domain/forecast/storico";
import { addGiorni, inizioSettimana } from "@/domain/forecast/settimane";
import { riepilogoStd } from "@/domain/personale/std";
import { versioniForecast } from "@/lib/forecastVersioni";
import { ultimaQueryStd } from "@/lib/personale/std";

export type DatiCruscotto = Cruscotto & {
  /** persone e furgoni GLS (niente rotte né fatture Amazon) */
  gls: { flotta: Flotta; std: number };
  versioneOrganico: string | null; versioneStd: string | null;
};

const iso = (d: Date) => d.toISOString().slice(0, 10);
/** Quante settimane di forecast guardare per la rotta massima (quella in corso e le due dopo). */
export const SETTIMANE_ROTTA_MAX = 3;

export async function datiCruscotto(oggi = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" })): Promise<DatiCruscotto> {
  const anno = Number(oggi.slice(0, 4));
  const da = `${anno - 1}-12-01`;
  const S = inizioSettimana(oggi);
  const [fatt, q8, stime, ric, veicoli, stations, vers, rotteFc, orgV, std] = await Promise.all([
    db.amazonInvoiceLine.groupBy({ by: ["ds", "data", "classe"], where: { data: { gte: new Date(`${da}T00:00:00Z`) } }, _sum: { avere: true, quantita: true } }).catch(() => []),
    db.q8Transazione.groupBy({ by: ["station", "giorno"], where: { giorno: { gte: `${anno}-01-01`, lte: oggi } }, _sum: { litri: true, importoNoIva: true } }).catch(() => []),
    db.stimaCosti.findMany({ where: { mese: { gte: `${anno}-01` }, voce: "TOTALE", popolazione: { in: ["STD", "SIC"] } }, orderBy: { creataIl: "asc" }, select: { mese: true, popolazione: true, station: true, importo: true, creataIl: true } }).catch(() => []),
    db.riconciliazione.findMany({ where: { mese: { gte: `${anno}-01` }, voce: "TOTALE", popolazione: { in: ["STD", "SIC"] } }, orderBy: { creataIl: "asc" }, select: { mese: true, popolazione: true, station: true, consuntivo: true, creataIl: true } }).catch(() => []),
    db.vehicle.groupBy({ by: ["stationId", "stato"], where: { stato: { in: ["ATTIVO", "SOSTITUTIVO", "IN_OFFICINA"] } }, _count: { _all: true } }).catch(() => []),
    db.station.findMany({ select: { id: true, code: true } }).catch(() => []),
    versioniForecast().catch(() => []),
    db.forecastRoute.findMany({ where: { data: { gte: new Date(`${addGiorni(oggi, -70)}T00:00:00Z`) } }, select: { fileId: true, data: true, station: true, cycle: true, classe: true, routes: true } }).catch(() => []),
    db.organicoPersona.findFirst({ orderBy: { versione: "desc" }, select: { versione: true } }).catch(() => null),
    ultimaQueryStd().catch(() => null),
  ]);
  const organico = orgV ? await db.organicoPersona.groupBy({ by: ["station"], where: { versione: orgV.versione, OR: [{ dataCessazione: null }, { dataCessazione: { gt: new Date(`${oggi}T00:00:00Z`) } }] }, _count: { _all: true } }).catch(() => []) : [];

  // personale: per mese e popolazione il consuntivo riconciliato se c'è, altrimenti l'ultima stima salvata
  const personale: CostoPersonale[] = [];
  for (const pop of ["SIC", "STD"] as const) {
    const mesi = new Set([...stime, ...ric].filter((r) => r.popolazione === pop).map((r) => r.mese));
    for (const m of mesi) {
      const rr = ric.filter((r) => r.popolazione === pop && r.mese === m), ss = stime.filter((r) => r.popolazione === pop && r.mese === m);
      if (rr.length) { const t = rr.at(-1)!.creataIl.getTime(); for (const r of rr) if (r.creataIl.getTime() === t) personale.push({ mese: m, pop, ds: dsAmazon(r.station), importo: Number(r.consuntivo), fonte: "consuntivo" }); }
      else if (ss.length) { const t = ss.at(-1)!.creataIl.getTime(); for (const r of ss) if (r.creataIl.getTime() === t) personale.push({ mese: m, pop, ds: dsAmazon(r.station), importo: Number(r.importo), fonte: "stima" }); }
    }
  }

  const code = new Map(stations.map((s) => [s.id, s.code]));
  const flotta: Record<string, Flotta> = {};
  for (const v of veicoli) {
    const c = code.get(v.stationId); if (!c) continue;
    const s = c.toUpperCase().startsWith("GLS") ? "GLS" : dsAmazon(c);
    const f = (flotta[s] ??= { attivi: 0, officina: 0, sostitutivi: 0 });
    f[v.stato === "ATTIVO" ? "attivi" : v.stato === "IN_OFFICINA" ? "officina" : "sostitutivi"] += v._count._all;
  }
  const sic: Record<string, number> = {};
  for (const o of organico) { const s = dsAmazon(o.station); sic[s] = (sic[s] ?? 0) + o._count._all; }
  const stdPer: Record<string, number> = {};
  if (std) for (const r of riepilogoStd(std.contratti, std.versione, oggi)) stdPer[r.station] = r.attivi;

  // forecast: ultima versione per station e giorno
  const stato = statoAlla(vers, rotteFc.map((r) => ({ fileId: r.fileId, data: iso(r.data), station: dsAmazon(r.station), cycle: r.cycle, classe: r.classe, routes: r.routes })), "9999-12-31");
  const gg = giorni(stato).filter((g) => DS_FATTURATO.includes(g.station));
  const fine = addGiorni(S, 7 * SETTIMANE_ROTTA_MAX);
  const picchi = settimane(gg.filter((g) => g.data >= S && g.data < fine)).map((w) => ({ ds: w.station, settimana: w.settimana, week: w.week, picco: w.piccoStessoGiorno, parziale: w.parziale }));

  const c = cruscotto({
    oggi,
    fatture: fatt.map((f) => ({ ds: dsAmazon(f.ds), data: iso(f.data), classe: f.classe, quantita: f._sum.quantita ?? 0, avere: Number(f._sum.avere ?? 0) })),
    q8: q8.filter((x) => x.station).map((x) => ({ ds: dsAmazon(x.station!), giorno: x.giorno, litri: x._sum.litri ?? 0, euro: x._sum.importoNoIva ?? 0 })),
    forecast: gg.map((g) => ({ ds: g.station, data: g.data, rotte: g.nd + g.sdA + g.sdB + g.sdC })),
    picchi, personale, flotta, sic, std: stdPer,
  });
  return { ...c, gls: { flotta: flotta.GLS ?? { attivi: 0, officina: 0, sostitutivi: 0 }, std: stdPer.GLS ?? 0 }, versioneOrganico: orgV?.versione ?? null, versioneStd: std?.versione ?? null };
}
