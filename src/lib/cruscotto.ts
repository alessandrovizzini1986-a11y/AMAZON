import "server-only";
import { unstable_cache } from "next/cache";
import { novita } from "@/lib/novita";
import { db } from "@/lib/db";
import { DS_FATTURATO, dsAmazon } from "@/domain/fatture/fatturato";
import { cruscotto, type CostoMezzi, type CostoPersonale, type Cruscotto, type Flotta, type Ingresso } from "@/domain/cruscotto";
import type { Novita } from "@/lib/novita";
import { canoniMese, type PeriodoMezzo } from "@/domain/conto/economico";
import { gruppoDi } from "@/domain/consuntivo/completo";
import { mesiTra } from "@/lib/mesi";
import { giorni, settimane, statoAlla } from "@/domain/forecast/storico";
import { addGiorni, inizioSettimana } from "@/domain/forecast/settimane";
import { riepilogoStd } from "@/domain/personale/std";
import { versioniForecast } from "@/lib/forecastVersioni";
import { ultimaQueryStd } from "@/lib/personale/std";
import { righeRecapBuste } from "@/lib/personale/archivioBuste";
import { recapBuste } from "@/domain/personale/recapBuste";

export type DatiCruscotto = Cruscotto & {
  /** costi per rotta dell'ultimo mese completo da solo, da confrontare con quelli dell'anno (null se non c'è un mese completo) */
  ultimoMese: { mese: string; mezziRotta: number | null; carbLordo: number | null; carbNetto: number | null; persSicRotta: number | null; persStdRotta: number | null; persTotRotta: number | null; personaleAllaPari: boolean } | null;
  /** cosa è cambiato negli ultimi giorni: casi nuovi dei controlli e file caricati */
  novita: Novita[];
  /** persone e furgoni GLS (niente rotte né fatture Amazon) */
  gls: { flotta: Flotta; std: number };
  versioneOrganico: string | null; versioneStd: string | null;
  /** persone con una busta nell'ultimo mese in archivio, per gruppo (dall'Archivio buste) */
  inBusta: Record<"SIC" | "STD", { mese: string; totale: number; perDs: Record<string, number> } | null>;
  /** il costo dei furgoni viene dalla contabilità (true) o dai canoni dell'anagrafica (false) */
  mezziDaContabilita: boolean;
};

const iso = (d: Date) => d.toISOString().slice(0, 10);
/** Quante settimane di forecast guardare per la rotta massima (quella in corso e le due dopo). */
export const SETTIMANE_ROTTA_MAX = 3;

/** Ogni quanti secondi il Cruscotto rifà i conti: in mezzo risponde subito con l'ultimo risultato. */
export const CRUSCOTTO_SECONDI = 300;
const oggiItalia = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" });
/**
 * Dati del Cruscotto, tenuti in memoria per 5 minuti: sono una quindicina di letture (fatture, Q8, forecast, flotta,
 * contabilità, buste) e non cambiano da un minuto all'altro. `calcolatoAlle` dice a che ora sono stati fatti i conti.
 */
export function datiCruscotto(oggi = oggiItalia()): Promise<DatiCruscotto & { calcolatoAlle: string }> {
  return unstable_cache(async () => ({ ...(await calcolaCruscotto(oggi)), calcolatoAlle: new Date().toISOString() }), ["cruscotto", oggi], { revalidate: CRUSCOTTO_SECONDI, tags: ["cruscotto"] })();
}

async function calcolaCruscotto(oggi: string): Promise<DatiCruscotto> {
  const anno = Number(oggi.slice(0, 4));
  const da = `${anno - 1}-12-01`;
  const S = inizioSettimana(oggi);
  const [fatt, q8, stime, ric, veicoli, stations, vers, rotteFc, orgV, std, conCanone, cons] = await Promise.all([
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
    // canoni di noleggio: come nel Conto economico, pro-rata ai giorni passati in ogni station
    db.vehicle.findMany({ where: { canoneMese: { gt: 0 } }, select: { stato: true, canoneMese: true, contrattoDataInizio: true, contrattoDataFine: true, station: { select: { code: true } }, stationHistory: { select: { fromDate: true, toDate: true, station: { select: { code: true } } } } } }).catch(() => []),
    // contabilità Amazon dell'anno, per mese, DS e tipologia
    db.consuntivoRiga.groupBy({ by: ["mese", "ds", "categoria", "tipologia", "fornitore"], where: { anno, cdc: "5569", categoria: { not: "RICAVO" } }, _sum: { accantonato: true, effettivo: true } }).catch(() => []),
  ]);
  const consuntivo = cons.map((c) => ({ mese: `${anno}-${String(c.mese).padStart(2, "0")}`, ds: c.ds, gruppo: gruppoDi(c.categoria, c.tipologia, c.fornitore), importo: Number(c._sum.accantonato ?? 0) + Number(c._sum.effettivo ?? 0) }));
  const gg0 = (d: Date | null) => (d ? iso(d) : null);
  const periodi: PeriodoMezzo[] = conCanone.flatMap((v) => {
    const base = { canone: Number(v.canoneMese), sostitutivo: v.stato === "SOSTITUTIVO" };
    const fineDismesso = v.stato === "DISMESSO" ? gg0(v.contrattoDataFine) ?? "1900-01-01" : null;
    if (v.stationHistory.length) return v.stationHistory.map((h) => ({ ...base, station: h.station.code, da: gg0(h.fromDate)!, a: gg0(h.toDate) ?? fineDismesso }));
    return [{ ...base, station: v.station.code, da: gg0(v.contrattoDataInizio) ?? "2000-01-01", a: fineDismesso ?? gg0(v.contrattoDataFine) }];
  });
  // furgoni: dalla contabilità (noleggi, lavaggi e servizi, danni e multe) se c'è almeno un mese; altrimenti i canoni dell'anagrafica
  const mezziCons: CostoMezzi[] = consuntivo.filter((c) => c.gruppo === "FURGONI" || c.gruppo === "DANNI").map((c) => ({ mese: c.mese, ds: c.ds, importo: c.importo, certo: true }));
  const mezziCanoni: CostoMezzi[] = mesiTra(`${anno}-01`, oggi.slice(0, 7)).flatMap((m) => {
    const per: Record<string, number> = {};
    for (const [st, v] of Object.entries(canoniMese(m, periodi))) { const d = dsAmazon(st); per[d] = (per[d] ?? 0) + v; }
    return Object.entries(per).map(([ds, importo]) => ({ mese: m, ds, importo }));
  });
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

  // dove c'è la contabilità di un mese vale lei: SIC (con buoni pasto, ticket e INPS) e STD (fatture dell'agenzia)
  const mesiCons = new Set(consuntivo.filter((x) => x.gruppo === "PERSONALE_SIC").map((x) => x.mese));
  const personaleFinale: CostoPersonale[] = [
    ...personale.filter((p) => !mesiCons.has(p.mese)),
    ...consuntivo.filter((x) => mesiCons.has(x.mese) && (x.gruppo === "PERSONALE_SIC" || x.gruppo === "PERSONALE_ALTRO" || x.gruppo === "PERSONALE_STD"))
      .map((x) => ({ mese: x.mese, pop: x.gruppo === "PERSONALE_STD" ? ("STD" as const) : ("SIC" as const), ds: x.ds, importo: x.importo, fonte: "contabilità" as const })),
  ];
  const ingresso: Ingresso = {
    oggi,
    fatture: fatt.map((f) => ({ ds: dsAmazon(f.ds), data: iso(f.data), classe: f.classe, quantita: f._sum.quantita ?? 0, avere: Number(f._sum.avere ?? 0) })),
    q8: q8.filter((x) => x.station).map((x) => ({ ds: dsAmazon(x.station!), giorno: x.giorno, litri: x._sum.litri ?? 0, euro: x._sum.importoNoIva ?? 0 })),
    forecast: gg.map((g) => ({ ds: g.station, data: g.data, rotte: g.nd + g.sdA + g.sdB + g.sdC })),
    picchi, personale: personaleFinale, mezzi: mezziCons.length ? mezziCons : mezziCanoni, flotta, sic, std: stdPer,
  };
  const c = cruscotto(ingresso);
  // l'ultimo mese completo da solo, per dire se i costi per rotta stanno salendo o scendendo rispetto all'anno
  const mp = c.mesePrec;
  const soloMese = mp ? cruscotto({ ...ingresso, fatture: ingresso.fatture.filter((f) => f.data.startsWith(mp)), q8: ingresso.q8.filter((x) => x.giorno.startsWith(mp)), personale: ingresso.personale.filter((p) => p.mese === mp), mezzi: (ingresso.mezzi ?? []).filter((m) => m.mese === mp) }).totale : null;
  const ultimoMese = mp && soloMese ? { mese: mp, mezziRotta: soloMese.mezziRotta, carbLordo: soloMese.carbLordo, carbNetto: soloMese.carbNetto, persSicRotta: soloMese.persSicRotta, persStdRotta: soloMese.persStdRotta, persTotRotta: soloMese.persTotRotta,
    // se l'ultimo mese è una stima e l'anno viene dalla contabilità, il confronto non è alla pari
    personaleAllaPari: new Set(ingresso.personale.filter((p) => p.mese === mp).map((p) => p.fonte)).size === 1 && ingresso.personale.filter((p) => c.mesiPersonale.includes(p.mese)).every((p) => p.fonte === ingresso.personale.find((q) => q.mese === mp)?.fonte) } : null;
  const nov = await novita().catch(() => []);

  const recap = await righeRecapBuste(`${anno}-01`).catch(() => []);
  const ultimoInBusta = (g: "SIC" | "STD") => { const r = recapBuste(recap, g, DS_FATTURATO); const m = r.mesi.at(-1); return m ? { mese: m, totale: r.totali[m].teste, perDs: Object.fromEntries(r.stations.map((s) => [s, r.celle[s][m].teste])) } : null; };
  return { ...c, ultimoMese, novita: nov, inBusta: { SIC: ultimoInBusta("SIC"), STD: ultimoInBusta("STD") }, mezziDaContabilita: mezziCons.length > 0, gls: { flotta: flotta.GLS ?? { attivi: 0, officina: 0, sostitutivi: 0 }, std: stdPer.GLS ?? 0 }, versioneOrganico: orgV?.versione ?? null, versioneStd: std?.versione ?? null };
}
