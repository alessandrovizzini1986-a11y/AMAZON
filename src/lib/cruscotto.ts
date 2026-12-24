import "server-only";
import { versioneDati } from "@/lib/versioneDati";
import { tieniSeCompleto } from "@/lib/tieniSeCompleto";
import { canoniConFatture } from "@/domain/flotta/fattureNoleggio";
import { fattureNoleggio } from "@/lib/flotta/fattureNoleggio";
import { rifornimentiConConsuntivo } from "@/domain/fatture/spesaCarburante";
import { novita } from "@/lib/novita";
import { db } from "@/lib/db";
import { DS_FATTURATO, dsAmazon } from "@/domain/fatture/fatturato";
import { STATI_FURGONI_ROTTE } from "@/domain/flotta/stati";
import { getConfigStringArray } from "@/lib/config";
import { LETTURE, cruscotto, flottaMostrata, type CostoMezzi, type Cruscotto, type Flotta, type FlottaMostrata, type Ingresso } from "@/domain/cruscotto";
import type { Novita } from "@/lib/novita";
import { canoniMese, type PeriodoMezzo } from "@/domain/conto/economico";
import { lettoreStation, periodiDelMezzo } from "@/domain/flotta/spostamenti";
import { gruppoDi } from "@/domain/consuntivo/completo";
import { mesiTra } from "@/lib/mesi";
import { giorni, picchiDaOggi, rotteGiorno, statoAlla } from "@/domain/forecast/storico";
import { addGiorni, inizioSettimana } from "@/domain/forecast/settimane";
import { riepilogoStd } from "@/domain/personale/std";
import { versioniForecast } from "@/lib/forecastVersioni";
import { ultimaQueryStd } from "@/lib/personale/std";
import { righeRecapBuste } from "@/lib/personale/archivioBuste";
import { recapBuste } from "@/domain/personale/recapBuste";
import { GRUPPI_MEZZI, mezziPerMese } from "@/domain/conto/mezziMese";
import { costoPersonaleAmazon } from "@/lib/costi/personaleMese";
import { inForzaPerStation } from "@/domain/personale/organico";

export type DatiCruscotto = Cruscotto & {
  /** costi per rotta dell'ultimo mese completo da solo, da confrontare con quelli dell'anno (null se non c'è un mese completo) */
  ultimoMese: { mese: string; mezziRotta: number | null; carbLordo: number | null; carbNetto: number | null; persSicRotta: number | null; persStdRotta: number | null; persTotRotta: number | null; personaleAllaPari: boolean } | null;
  /** cosa è cambiato negli ultimi giorni: casi nuovi dei controlli e file caricati */
  novita: Novita[];
  /** mesi in cui il carburante viene dal consuntivo contabile invece che dai rifornimenti Q8 */
  mesiCarbContabili: string[];
  /** letture che in questo momento non sono riuscite (`LETTURE`): i numeri che ne dipendono sono null, mai zero */
  falliti: string[];
  /** persone e furgoni GLS (niente rotte né fatture Amazon); null = non si è letto */
  gls: { flotta: FlottaMostrata; std: number | null };
  versioneOrganico: string | null; versioneStd: string | null;
  /** persone con una busta nell'ultimo mese in archivio, per gruppo (dall'Archivio buste) */
  inBusta: Record<"SIC" | "STD", { mese: string; totale: number; perDs: Record<string, number> } | null>;
  /** il costo dei furgoni viene dalla contabilità (true) o dai canoni dell'anagrafica (false) */
  mezziDaContabilita: boolean;
};

const iso = (d: Date) => d.toISOString().slice(0, 10);
/** Quante settimane di forecast guardare per la rotta massima (quella in corso e le due dopo). */
export const SETTIMANE_ROTTA_MAX = 3;

const oggiItalia = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" });
/**
 * Dati del Cruscotto: una quindicina di letture (fatture, Q8, forecast, flotta, contabilità, buste). Si tengono in cache
 * finché i dati non cambiano (`versioneDati`), al massimo un'ora; se qualche lettura non è riuscita (`falliti`) solo pochi
 * minuti (`tieniSeCompleto`). `calcolatoAlle` dice a che ora sono stati fatti i conti.
 */
export async function datiCruscotto(oggi = oggiItalia()): Promise<DatiCruscotto & { calcolatoAlle: string }> {
  const v = await versioneDati();
  // il «3» cambia quando cambia la forma del risultato o la regola dei conti: la copia in cache sopravvive alle pubblicazioni
  return tieniSeCompleto(["cruscotto", "3", oggi, v], async () => ({ ...(await calcolaCruscotto(oggi)), calcolatoAlle: new Date().toISOString() }), (c) => !c.falliti.length, ["cruscotto"]);
}

async function calcolaCruscotto(oggi: string): Promise<DatiCruscotto> {
  const anno = Number(oggi.slice(0, 4));
  const da = `${anno - 1}-12-01`;
  const S = inizioSettimana(oggi);
  // una lettura che non riesce non ferma la pagina: dà null (il numero manca, non è zero) e il suo nome finisce tra le fallite
  const falliti: string[] = [];
  const leggi = <T,>(nome: string, p: Promise<T>): Promise<T | null> => p.catch((e) => { console.error(`[cruscotto] ${nome}`, e); if (!falliti.includes(nome)) falliti.push(nome); return null; });
  const [fatt, q8, personale, veicoli, stations, vers, rotteFc, organico, std, conCanone, cons, consCarb, fattNol, modCarb] = await Promise.all([
    leggi(LETTURE.fatture, db.amazonInvoiceLine.groupBy({ by: ["ds", "data", "classe"], where: { data: { gte: new Date(`${da}T00:00:00Z`) } }, _sum: { avere: true, quantita: true } })),
    leggi(LETTURE.carburante, db.q8Transazione.groupBy({ by: ["station", "giorno"], where: { giorno: { gte: `${anno}-01-01`, lte: oggi } }, _sum: { litri: true, importoNoIva: true } })),
    // personale: stessa regola del Conto economico (contabilità, poi consuntivo riconciliato, poi stima), SIC e STD separati
    leggi(LETTURE.personale, costoPersonaleAmazon(`${anno}-01`, oggi.slice(0, 7), { rilancia: true })),
    leggi(LETTURE.furgoni, db.vehicle.groupBy({ by: ["stationId", "stato"], where: { stato: { in: [...STATI_FURGONI_ROTTE] } }, _count: { _all: true } })),
    leggi(LETTURE.furgoni, db.station.findMany({ select: { id: true, code: true } })),
    leggi(LETTURE.forecast, versioniForecast()),
    leggi(LETTURE.forecast, db.forecastRoute.findMany({ where: { data: { gte: new Date(`${addGiorni(oggi, -70)}T00:00:00Z`) } }, select: { fileId: true, data: true, station: true, cycle: true, classe: true, routes: true } })),
    // organico HR: l'ultima versione e le sue persone; null anche se il file non è mai stato caricato
    leggi(LETTURE.organico, (async () => {
      const u = await db.organicoPersona.findFirst({ orderBy: { versione: "desc" }, select: { versione: true } });
      return u ? { versione: u.versione, persone: await db.organicoPersona.findMany({ where: { versione: u.versione }, select: { station: true, dataCessazione: true } }) } : null;
    })()),
    leggi(LETTURE.std, ultimaQueryStd()),
    // canoni di noleggio: come nel Conto economico, pro-rata ai giorni passati in ogni station
    leggi(LETTURE.costoFurgoni, db.vehicle.findMany({ where: { canoneMese: { gt: 0 } }, select: { stato: true, leasingCompany: true, canoneMese: true, note: true, contrattoDataInizio: true, contrattoDataFine: true, station: { select: { code: true } }, stationHistory: { select: { fromDate: true, toDate: true, station: { select: { code: true } } } } } })),
    // contabilità Amazon dell'anno, per mese, DS e tipologia
    leggi(LETTURE.costoFurgoni, db.consuntivoRiga.groupBy({ by: ["mese", "ds", "categoria", "tipologia", "fornitore"], where: { anno, cdc: "5569", categoria: { not: "RICAVO" } }, _sum: { accantonato: true, effettivo: true } })),
    // carburante dal consuntivo contabile (stessa regola di Rimborsi e Conto economico: src/domain/fatture/spesaCarburante.ts)
    leggi(LETTURE.carburante, db.costoConsuntivo.findMany({ where: { anno, voce: "CARBURANTE" }, select: { anno: true, mese: true, ds: true, voce: true, importo: true } })),
    leggi(LETTURE.costoFurgoni, fattureNoleggio({ rilancia: true })),
    // le "Modifiche - Carburante" sono rimborso di carburante (eRimborsoCarburante, come Carburante e km) anche se la classe salvata è un'altra
    leggi(LETTURE.carburante, db.amazonInvoiceLine.groupBy({ by: ["ds", "data", "classe"], where: { data: { gte: new Date(`${da}T00:00:00Z`) }, descrizione: { startsWith: "Modifiche - Carburante", mode: "insensitive" }, classe: { not: "EXTRA_CARBURANTE" } }, _sum: { avere: true } })),
  ]);
  const consuntivo = (cons ?? []).map((c) => ({ mese: `${anno}-${String(c.mese).padStart(2, "0")}`, ds: c.ds, gruppo: gruppoDi(c.categoria, c.tipologia, c.fornitore), importo: Number(c._sum.accantonato ?? 0) + Number(c._sum.effettivo ?? 0) }));
  const gg0 = (d: Date | null) => (d ? iso(d) : null);
  // stessa regola del Conto economico, con il giorno degli spostamenti preso dalle note: src/domain/flotta/spostamenti.ts
  const stationDi = lettoreStation((conCanone ?? []).flatMap((v) => [v.station.code, ...v.stationHistory.map((h) => h.station.code)]));
  const periodi: PeriodoMezzo[] = (conCanone ?? []).flatMap((v) => periodiDelMezzo({ stato: v.stato, compagnia: v.leasingCompany, canone: Number(v.canoneMese), inizio: gg0(v.contrattoDataInizio), fine: gg0(v.contrattoDataFine), station: v.station.code, note: v.note,
    storia: v.stationHistory.map((h) => ({ station: h.station.code, da: gg0(h.fromDate)!, a: gg0(h.toDate) })) }, stationDi));
  // furgoni: per mese, la contabilità (noleggi, lavaggi e servizi, danni e multe) dove c'è; negli altri mesi i canoni (stessa regola del Conto economico)
  const mezziCons: CostoMezzi[] = consuntivo.filter((c) => GRUPPI_MEZZI.includes(c.gruppo)).map((c) => ({ mese: c.mese, ds: c.ds, importo: c.importo, certo: true }));
  const mezziCanoni: CostoMezzi[] = mesiTra(`${anno}-01`, oggi.slice(0, 7)).flatMap((m) => {
    const per: Record<string, number> = {};
    for (const [st, v] of Object.entries(canoniConFatture(m, periodi, fattNol ?? [], canoniMese))) { const d = dsAmazon(st); per[d] = (per[d] ?? 0) + v; }
    return Object.entries(per).map(([ds, importo]) => ({ mese: m, ds, importo }));
  });
  const code = new Map((stations ?? []).map((s) => [s.id, s.code]));
  const flotta: Record<string, Flotta> = {};
  // GLS = le station dell'impostazione appalto.nonAmazon.stationCodes, come Situazione per stazione
  const nonAmazon = await getConfigStringArray("appalto.nonAmazon.stationCodes").catch(() => [] as string[]);
  for (const v of veicoli ?? []) {
    const c = code.get(v.stationId); if (!c) continue;
    const s = nonAmazon.includes(c) || (!nonAmazon.length && c.toUpperCase().startsWith("GLS")) ? "GLS" : dsAmazon(c);
    const f = (flotta[s] ??= { attivi: 0, officina: 0, sostitutivi: 0 });
    f[v.stato === "ATTIVO" ? "attivi" : v.stato === "IN_OFFICINA" ? "officina" : "sostitutivi"] += v._count._all;
  }
  // senza i mezzi o senza l'elenco delle station non si sa quanti furgoni ci sono: mancano, non sono zero
  const flottaLetta = veicoli && stations ? flotta : null;
  // SIC in forza: stessa regola degli incroci dell'organico (Buste paga → Organico e Da fare), src/domain/personale/organico.ts
  const sic = organico && inForzaPerStation(organico.persone, new Date(`${oggi}T00:00:00Z`), dsAmazon);
  const stdPer: Record<string, number> = {};
  if (std) for (const r of riepilogoStd(std.contratti, std.versione, oggi)) stdPer[r.station] = r.attivi;

  // forecast: ultima versione per station e giorno
  const stato = statoAlla(vers ?? [], (vers && rotteFc ? rotteFc : []).map((r) => ({ fileId: r.fileId, data: iso(r.data), station: dsAmazon(r.station), cycle: r.cycle, classe: r.classe, routes: r.routes })), "9999-12-31");
  const gg = giorni(stato).filter((g) => DS_FATTURATO.includes(g.station));
  const fine = addGiorni(S, 7 * SETTIMANE_ROTTA_MAX);
  // quanti furgoni servono: il giorno più pieno da oggi in avanti, non quelli già passati di questa settimana
  const picchi = picchiDaOggi(gg, oggi, fine).map((w) => ({ ds: w.station, settimana: w.settimana, week: w.week, picco: w.piccoStessoGiorno, parziale: w.parziale, dettaglio: w.giornoPicco }));

  // carburante: consuntivo contabile nei mesi in cui c'è, altrimenti i rifornimenti Q8 (fino all'ultimo giorno fatturato, come prima)
  const carb = rifornimentiConConsuntivo(
    (q8 ?? []).filter((x) => x.station).map((x) => ({ ds: dsAmazon(x.station!), giorno: x.giorno, litri: x._sum.litri ?? 0, euro: x._sum.importoNoIva ?? 0 })),
    (consCarb ?? []).map((c) => ({ mese: `${c.anno}-${String(c.mese).padStart(2, "0")}`, voce: c.voce, ds: dsAmazon(c.ds), importo: Number(c.importo) })),
    (ds, giorno, euro) => ({ ds, giorno, litri: 0, euro }),
  );
  const ingresso: Ingresso = {
    oggi,
    fatture: fatt && [
      ...fatt.map((f) => ({ ds: dsAmazon(f.ds), data: iso(f.data), classe: f.classe, quantita: f._sum.quantita ?? 0, avere: Number(f._sum.avere ?? 0) })),
      // sposta le "Modifiche - Carburante" dalla loro classe al rimborso carburante, senza cambiare il totale fatturato
      ...(modCarb ?? []).flatMap((m) => [
        { ds: dsAmazon(m.ds), data: iso(m.data), classe: m.classe, quantita: 0, avere: -Number(m._sum.avere ?? 0) },
        { ds: dsAmazon(m.ds), data: iso(m.data), classe: "EXTRA_CARBURANTE", quantita: 0, avere: Number(m._sum.avere ?? 0), modifica: true },
      ]),
    ],
    q8: q8 && consCarb && modCarb ? carb.righe : null, q8MesiInteri: carb.mesiContabili,
    forecast: gg.map((g) => ({ ds: g.station, data: g.data, rotte: rotteGiorno(g) })), // stessa regola della pagina Forecast
    picchi, personale, mezzi: cons && conCanone && fattNol ? mezziPerMese(consuntivo, mezziCanoni) : [], flotta: flottaLetta, sic, std: std ? stdPer : null,
  };
  const c = cruscotto(ingresso);
  // l'ultimo mese completo da solo, per dire se i costi per rotta stanno salendo o scendendo rispetto all'anno
  const mp = c.mesePrec, delPersonale = ingresso.personale ?? [];
  const soloMese = mp ? cruscotto({ ...ingresso, fatture: (ingresso.fatture ?? []).filter((f) => f.data.startsWith(mp)), q8: ingresso.q8 && ingresso.q8.filter((x) => x.giorno.startsWith(mp)), personale: ingresso.personale && ingresso.personale.filter((p) => p.mese === mp), mezzi: (ingresso.mezzi ?? []).filter((m) => m.mese === mp) }).totale : null;
  const ultimoMese = mp && soloMese ? { mese: mp, mezziRotta: soloMese.mezziRotta, carbLordo: soloMese.carbLordo, carbNetto: soloMese.carbNetto, persSicRotta: soloMese.persSicRotta, persStdRotta: soloMese.persStdRotta, persTotRotta: soloMese.persTotRotta,
    // se l'ultimo mese è una stima e l'anno viene dalla contabilità, il confronto non è alla pari
    personaleAllaPari: new Set(delPersonale.filter((p) => p.mese === mp).map((p) => p.fonte)).size === 1 && delPersonale.filter((p) => c.mesiPersonale.includes(p.mese)).every((p) => p.fonte === delPersonale.find((q) => q.mese === mp)?.fonte) } : null;
  const nov = (await leggi(LETTURE.novita, novita())) ?? [];

  const recap = (await leggi(LETTURE.buste, righeRecapBuste(`${anno}-01`, { rilancia: true }))) ?? [];
  const ultimoInBusta = (g: "SIC" | "STD") => { const r = recapBuste(recap, g, DS_FATTURATO); const m = r.mesi.at(-1); return m ? { mese: m, totale: r.totali[m].teste, perDs: Object.fromEntries(r.stations.map((s) => [s, r.celle[s][m].teste])) } : null; };
  return { ...c, falliti, ultimoMese, novita: nov, inBusta: { SIC: ultimoInBusta("SIC"), STD: ultimoInBusta("STD") }, mezziDaContabilita: mezziCons.length > 0, mesiCarbContabili: carb.mesiContabili, gls: { flotta: flottaMostrata(flottaLetta && (flottaLetta.GLS ?? { attivi: 0, officina: 0, sostitutivi: 0 })), std: std ? stdPer.GLS ?? 0 : null }, versioneOrganico: organico?.versione ?? null, versioneStd: std?.versione ?? null };
}
