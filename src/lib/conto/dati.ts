import "server-only";
import { lettoreStation, periodiDelMezzo } from "@/domain/flotta/spostamenti";
import { canoniConFatture } from "@/domain/flotta/fattureNoleggio";
import { fattureNoleggio } from "@/lib/flotta/fattureNoleggio";
import { db } from "@/lib/db";
import { DS_FATTURATO, dsAmazon } from "@/domain/fatture/fatturato";
import { costoParcheggio } from "@/domain/fatture/rimborsi";
import { spesaCarburanteMese } from "@/domain/fatture/spesaCarburante";
import { costoDaElaborazioni } from "@/domain/telepass/costoStation";
import { mesiTra, meseSpostato } from "@/lib/mesi";
import { costoPersonaleAmazon } from "@/lib/costi/personaleMese";
import type { CostoPersonaleMese } from "@/domain/costi/personaleMese";
import { GRUPPI, eEnergiaElettrica, gruppoDi, gruppoGls, type Gruppo } from "@/domain/consuntivo/completo";
import { GRUPPI_MEZZI, mezziPerMese } from "@/domain/conto/mezziMese";
import { altriCostiAmazon } from "@/domain/conto/altriCosti";
import { canoniMese, completezzaInsieme, completezzaRiga, fatturaOpenBook, lavoroGls, rigaConto, sommaRighe, VOCI_GLS, type CostiGlsMese, type Fonte, type PeriodoMezzo, type RigaConto, type VoceCosto } from "@/domain/conto/economico";

export const STATION_CONTO = [...DS_FATTURATO, "GLS"];
const iso = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);
const chiaveMese = (anno: number, mese: number) => `${anno}-${String(mese).padStart(2, "0")}`;
const stationRun = (k: string) => (k.trim().toUpperCase().startsWith("GLS") ? "GLS" : dsAmazon(k.trim().toUpperCase()));
const sommaRun = (j: unknown) => {
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries((j ?? {}) as Record<string, unknown>)) {
    const tot = typeof v === "number" ? v : Object.values((v ?? {}) as Record<string, unknown>).reduce<number>((a, b) => a + (typeof b === "number" ? b : 0), 0);
    const s = stationRun(k);
    out[s] = (out[s] ?? 0) + Math.abs(tot);
  }
  return out;
};
/** L'ultima versione per chiave (ordinate per data crescente). */
const ultimaPer = <T,>(xs: T[], k: (x: T) => string) => { const m = new Map<string, T>(); for (const x of xs) m.set(k(x), x); return m; };

/** `personaleFuori`: costo del personale Amazon del mese finito su una station che non è tra le DS (per esempio
 * "(non in anagrafica)" nel consuntivo riconciliato, o una voce contabile senza DS): non entra in nessuna riga né nel
 * totale, la pagina lo segnala con popolazione e fonte. */
export type PersonaleFuori = { ds: string; pop: "SIC" | "STD"; fonte: string; importo: number };
/** `mezziFuori`: costo dei furgoni Amazon del mese che la contabilità scrive senza station (con il segno): non entra in nessuna riga né nel totale. */
/** `costoPersonale`: le righe del personale Amazon del mese da cui nasce la voce, SIC e STD separati (anche quelle senza una DS). */
/** `glsOpenBook`: la fattura open book GLS stimata del mese (foglio MMAA_ft di Costi GLS), anche quando i ricavi GLS vengono dalla contabilità. */
/**
 * `glsElettricita`: l'energia dei furgoni elettrici GLS nel mese (Gewiss, JoinOn), già dentro i «mezzi» della riga GLS; null
 * se del mese non c'è il consuntivo contabile GLS (manca, non è zero).
 */
export type ContoMese = { mese: string; perStation: RigaConto[]; amazon: RigaConto; gls: RigaConto; costoPersonale: CostoPersonaleMese[]; personaleFuori: PersonaleFuori[]; mezziFuori: number; glsOpenBook: number | null; glsElettricita: number | null };

/** Conto economico dei mesi da `da` ad `a` (AAAA-MM). Carica anche i due mesi prima per l'open book GLS. */
export async function contoEconomico(da: string, a: string, opz: { /** true = un errore di lettura si rilancia, invece di lasciare il posto a una stima senza dirlo */ rilancia?: boolean } = {}): Promise<ContoMese[]> {
  const seFallisce = (e: unknown): never[] => { if (opz.rilancia) throw e; return []; };
  const mesi = mesiTra(da, a);
  const primo = meseSpostato(da, -2);
  const anni = [...new Set(mesiTra(primo, a).map((m) => Number(m.slice(0, 4))))];
  const fineA = meseSpostato(a, 1);
  const [righeFatt, stime, costoPers, q8, tp, cons, par, veicoli, righeFuel, q8g, consGls] = await Promise.all([
    db.amazonInvoiceLine.groupBy({ by: ["anno", "mese", "ds"], where: { anno: { gte: Math.min(...anni) } }, _sum: { avere: true }, _max: { data: true } }),
    db.stimaCosti.findMany({ where: { mese: { gte: primo, lte: a }, OR: [{ voce: "TOTALE", popolazione: { in: ["STD", "SIC"] } }, { popolazione: "GLS" }] }, orderBy: { creataIl: "asc" }, select: { mese: true, popolazione: true, station: true, voce: true, importo: true, quantita: true, creataIl: true, versioneAnagrafica: true } }),
    costoPersonaleAmazon(da, a, opz),
    db.q8Run.findMany({ where: { anno: { in: anni } }, orderBy: { eseguitoIl: "asc" }, select: { anno: true, mese: true, totaliJson: true, nomeFile: true } }),
    db.telepassRun.findMany({ where: { anno: { in: anni } }, orderBy: { eseguitoIl: "asc" }, select: { anno: true, mese: true, totaliJson: true } }),
    db.costoConsuntivo.findMany({ where: { anno: { in: anni } } }),
    db.parametro.findMany({ where: { chiave: { startsWith: "PARCHEGGIO_" } } }),
    db.vehicle.findMany({ where: { canoneMese: { gt: 0 } }, select: { stato: true, leasingCompany: true, canoneMese: true, note: true, contrattoDataInizio: true, contrattoDataFine: true, station: { select: { code: true } }, stationHistory: { select: { fromDate: true, toDate: true, station: { select: { code: true } } } } } }),
    // carburante Amazon con la regola di Rimborsi: righe FuelAllowance (ultimo giorno in fattura) e rifornimenti Q8 per giorno
    db.amazonInvoiceLine.findMany({ where: { data: { gte: new Date(`${primo}-01T00:00:00Z`), lt: new Date(`${fineA}-01T00:00:00Z`) }, descrizione: { startsWith: "Fuel", mode: "insensitive" } }, select: { ds: true, data: true, descrizione: true } }),
    db.q8Transazione.groupBy({ by: ["station", "giorno"], where: { giorno: { gte: `${primo}-01`, lt: `${fineA}-01` } }, _sum: { importoNoIva: true } }),
    // GLS (CDC 5565) dal consuntivo contabile: somme per mese e voce, fatte dal database
    db.consuntivoRiga.groupBy({ by: ["anno", "mese", "categoria", "tipologia", "fornitore"], where: { anno: { in: anni }, cdc: "5565" }, _sum: { accantonato: true, effettivo: true, fatturato: true } }).catch(seFallisce),
  ]);

  const ricavi = new Map<string, number>();
  // fin dove arrivano le fatture di ogni DS: il mese è fatturato per intero se la DS ha già righe di un mese dopo
  const ultimoFatt = new Map<string, string>(), fineFatt = new Map<string, string>();
  for (const r of righeFatt) {
    const m = chiaveMese(r.anno, r.mese), ds = dsAmazon(r.ds), k = `${m}|${ds}`;
    ricavi.set(k, (ricavi.get(k) ?? 0) + Number(r._sum.avere ?? 0));
    const d = r._max.data?.toISOString().slice(0, 10) ?? "";
    if (d > (fineFatt.get(k) ?? "")) fineFatt.set(k, d);
    if (m > (ultimoFatt.get(ds) ?? "")) ultimoFatt.set(ds, m);
  }
  // incentivi Peak (titolare 16/12/2026): il pagato si sposta dalla domenica della settimana servita ai suoi giorni (la somma
  // non cambia); le settimane già fatturate ma con l'incentivo non ancora pagato entrano come stima, solo fino all'ultimo giorno
  // fatturato della DS nel mese. Regola in src/domain/incentivi/vista.ts (correzioniRicavi).
  const conFatture = new Set(ricavi.keys());
  const stimaIncentivi = new Map<string, number>(), spostIncentivi = new Map<string, number>();
  for (const c of await (await import("@/lib/incentivi/ricavi")).correzioniIncentivi()) {
    const k = `${c.data.slice(0, 7)}|${c.ds}`;
    if (c.tipo === "stima") { if (!conFatture.has(k) || c.data > (fineFatt.get(k) ?? "")) continue; stimaIncentivi.set(k, (stimaIncentivi.get(k) ?? 0) + c.importo); }
    else spostIncentivi.set(k, (spostIncentivi.get(k) ?? 0) + c.importo);
    ricavi.set(k, (ricavi.get(k) ?? 0) + c.importo);
  }

  // personale Amazon: stessa regola del Cruscotto (contabilità, poi consuntivo riconciliato, poi stima), src/domain/costi/personaleMese.ts
  const personale = (m: string, st: string): Fonte => {
    const x = costoPers.filter((y) => y.mese === m && y.ds === st);
    const fonti = [...new Set(x.map((y) => `${y.pop} ${y.fonte}`))].sort();
    return { valore: x.length ? Math.round(x.reduce((t, y) => t + y.importo, 0) * 100) / 100 : null, fonte: fonti.join(" + ") };
  };

  // GLS: ultima versione salvata dalla pagina Costi GLS
  const versGls = ultimaPer(stime.filter((s) => s.popolazione === "GLS"), (s) => s.mese);
  const gls = (m: string): (CostiGlsMese & { nota: string }) | null => {
    const v = versGls.get(m);
    if (!v) return null;
    const x = stime.filter((y) => y.popolazione === "GLS" && y.mese === m && y.creataIl.getTime() === v.creataIl.getTime());
    const val = (voce: string, q = false) => { const r = x.find((y) => y.voce === voce); return r ? Number(q ? r.quantita ?? 0 : r.importo) : 0; };
    return { bustaSic: val(VOCI_GLS.bustaSic), accStraord: val(VOCI_GLS.accStraord), accFerie: val(VOCI_GLS.accFerie), std: val(VOCI_GLS.std), teste: val(VOCI_GLS.teste, true), danni: val(VOCI_GLS.danni), altri: val(VOCI_GLS.altri), nota: v.versioneAnagrafica ?? "" };
  };

  const ultimoRun = (runs: { anno: number; mese: number; totaliJson: unknown }[]) => { const m = new Map<string, Record<string, number>>(); for (const r of runs) m.set(chiaveMese(r.anno, r.mese), sommaRun(r.totaliJson)); return m; };
  const runQ8 = ultimoRun(q8), runTp = ultimoRun(tp);
  const consMap = new Map<string, number>();
  for (const c of cons) { const k = `${chiaveMese(c.anno, c.mese)}|${c.voce}|${c.ds}`; consMap.set(k, (consMap.get(k) ?? 0) + Number(c.importo)); }
  const haCons = (m: string, voce: string) => cons.some((c) => chiaveMese(c.anno, c.mese) === m && c.voce === voce);
  const daRun = (runs: Map<string, Record<string, number>>, voce: string, nome: string) => (m: string, st: string): Fonte => {
    // una DS che non compare nel consuntivo o nell'elaborazione non ha speso zero: il dato manca (review del 15/12/2026)
    if (st !== "GLS" && haCons(m, voce)) { const v = consMap.get(`${m}|${voce}|${st}`); return v === undefined ? { valore: null, fonte: `${voce.toLowerCase()} ${st}: nella contabilità del mese non ci sono` } : { valore: Math.round(v * 100) / 100, fonte: "consuntivo contabile" }; }
    // mese non elaborato o station assente = manca; zero solo dove non ci sono dispositivi: la stessa regola dei Rimborsi
    return costoDaElaborazioni(runs, m, st, nome);
  };
  const pedaggi = daRun(runTp, "PEDAGGI", "Telepass");
  // carburante: per GLS l'elaborazione Q8 del mese; per le DS Amazon la stessa regola di Rimborsi
  // (consuntivo contabile, poi rifornimenti Q8 fino all'ultimo giorno in fattura, poi elaborazione Q8): src/domain/fatture/spesaCarburante.ts
  const carburanteGls = daRun(runQ8, "CARBURANTE", "Q8");
  const consRighe = cons.map((c) => ({ mese: chiaveMese(c.anno, c.mese), voce: c.voce, ds: c.ds, importo: Number(c.importo) }));
  const rifornimenti = q8g.filter((x) => x.station).map((x) => ({ ds: x.station!, giorno: x.giorno, litri: 0, euro: x._sum.importoNoIva ?? 0 }));
  const righeFattura = righeFuel.map((l) => ({ ds: l.ds, data: l.data.toISOString().slice(0, 10), classe: "", descrizione: l.descrizione, quantita: 0, avere: 0 }));
  const ultimoQ8 = new Map<string, (typeof q8)[number]>();
  for (const r of q8) ultimoQ8.set(chiaveMese(r.anno, r.mese), r);
  const spesaCache = new Map<string, ReturnType<typeof spesaCarburanteMese>>();
  const carburante = (m: string, st: string): Fonte => {
    if (st === "GLS") return carburanteGls(m, st);
    if (!spesaCache.has(m)) spesaCache.set(m, spesaCarburanteMese({ mese: m, dsList: DS_FATTURATO, consuntivo: consRighe, rifornimenti, righeFattura, run: ultimoQ8.get(m) ?? null }));
    const s = spesaCache.get(m)!;
    const valore = s.perDs[st] ?? null;
    // senza righe di carburante in fattura per la DS il costo Q8 non si conta: va detto tra i dati mancanti
    if (valore === null && s.fonte === "q8-taglio") return { valore, fonte: `Carburante ${st}: in fattura il rimborso del carburante di questo mese non c'è, quindi i rifornimenti Q8 non si contano` };
    // zero euro di carburante per una DS che ha lavorato vuol dire che i rifornimenti non sono caricati: è un dato mancante
    if (valore === 0 && s.fonte !== "consuntivo") return { valore: null, fonte: `Carburante ${st}: i rifornimenti Q8 del mese non sono caricati` };
    return { valore, fonte: s.fonte === "consuntivo" ? "consuntivo contabile" : s.nota };
  };
  const parametri = par.map((p) => ({ chiave: p.chiave, validaDal: p.validaDal.toISOString().slice(0, 10), valore: Number(p.valore) }));

  // mezzi: i giorni a noleggio in ogni station, con la regola unica del sito (la stessa della tabella per noleggiatore e del
  // foglio F.O.: src/domain/flotta/noleggio.ts) e il giorno degli spostamenti preso dalle note, dove c'è
  const stationDi = lettoreStation(veicoli.flatMap((v) => [v.station.code, ...v.stationHistory.map((h) => h.station.code)]));
  const periodi: PeriodoMezzo[] = veicoli.flatMap((v) => periodiDelMezzo({ stato: v.stato, compagnia: v.leasingCompany, canone: Number(v.canoneMese), inizio: iso(v.contrattoDataInizio), fine: iso(v.contrattoDataFine), station: v.station.code, note: v.note,
    storia: v.stationHistory.map((h) => ({ station: h.station.code, da: iso(h.fromDate)!, a: iso(h.toDate) })) }, stationDi));
  const canoniCache = new Map<string, Record<string, number>>();
  const fattNol = await fattureNoleggio(opz);
  // nei mesi con la fattura del noleggiatore valgono gli importi fatturati al posto dei suoi canoni (src/domain/flotta/fattureNoleggio.ts)
  const canoni = (m: string) => { if (!canoniCache.has(m)) canoniCache.set(m, canoniConFatture(m, periodi, fattNol, canoniMese)); return canoniCache.get(m)!; };
  // furgoni Amazon: stessa regola del Cruscotto (contabilità nei mesi in cui c'è, altrimenti canoni), src/domain/conto/mezziMese.ts
  const contAmazon = (await db.consuntivoRiga.groupBy({ by: ["anno", "mese", "ds", "categoria", "tipologia", "fornitore"], where: { anno: { in: anni }, cdc: "5569", categoria: { not: "RICAVO" } }, _sum: { accantonato: true, effettivo: true } }).catch(seFallisce))
    .map((c) => ({ mese: chiaveMese(c.anno, c.mese), ds: dsAmazon(c.ds), gruppo: gruppoDi(c.categoria, c.tipologia, c.fornitore), importo: Number(c._sum.accantonato ?? 0) + Number(c._sum.effettivo ?? 0) }));
  const contMezzi = contAmazon.filter((c) => GRUPPI_MEZZI.includes(c.gruppo));
  // altri costi Amazon (titolare 21/12/2026): il gruppo «Altri costi» della contabilità; nei mesi senza, la media degli ultimi
  // mesi che ce l'hanno, dichiarata come stima. Regola in src/domain/conto/altriCosti.ts
  const altriDi = altriCostiAmazon(contAmazon);
  const nomeMese = (m: string) => `${m.slice(5)}/${m.slice(0, 4)}`;
  const altriAmazon = (m: string, st: string): Fonte & { stima: boolean } => {
    const x = altriDi(m, st);
    if (x.valore === null) return { valore: null, fonte: `altri costi ${st}: non c'è un mese con la contabilità da cui stimarli`, stima: false };
    return { valore: x.valore, fonte: x.stima ? `media dei mesi con il consuntivo contabile (${x.mesi.map(nomeMese).join(", ")})` : "consuntivo contabile (formazione e visite mediche, telefoni, consulenze, attrezzature, DPI…)", stima: x.stima };
  };
  const mezziAmazon = (m: string, st: string): Fonte => {
    const righe = mezziPerMese(contMezzi.filter((c) => c.mese === m), Object.entries(canoni(m)).map(([ds, importo]) => ({ mese: m, ds, importo })));
    const x = righe.filter((r) => r.ds === st);
    return { valore: Math.round(x.reduce((t, r) => t + r.importo, 0) * 100) / 100, fonte: righe.some((r) => r.certo) ? "consuntivo contabile (noleggi, servizi, danni e multe)" : fattNol.some((f) => f.mese === m) ? "canoni e fatture dei noleggiatori" : "canoni" };
  };

  const lavoroGlsMese = (m: string) => { const g = gls(m); return g ? lavoroGls(g, gls(meseSpostato(m, -1))) : null; };
  const mezziGls = (m: string) => (canoni(m).GLS ?? 0) + (gls(m)?.danni ?? 0);

  // GLS dal consuntivo contabile, dove c'è (decisione del titolare del 16/12/2026: stessa regola di Amazon, prima la
  // contabilità e la stima solo per i mesi che mancano). Lo staff resta fuori, come per Amazon.
  const contGls = new Map<string, Record<Gruppo, number>>();
  const elettrGls = new Map<string, number>();
  for (const r of consGls) {
    // pedaggi, ZTL e parcheggi della contabilità GLS stanno tra gli automezzi: gruppoGls li sposta nelle loro voci
    const g = gruppoGls(r.categoria, r.tipologia, r.fornitore), m = chiaveMese(r.anno, r.mese);
    const x = contGls.get(m) ?? (Object.fromEntries(GRUPPI.map((k) => [k, 0])) as Record<Gruppo, number>);
    x[g] += g === "RICAVI" ? Number(r._sum.fatturato ?? 0) : Number(r._sum.accantonato ?? 0) + Number(r._sum.effettivo ?? 0);
    contGls.set(m, x);
    if (g === "FURGONI" && eEnergiaElettrica(r.fornitore)) elettrGls.set(m, (elettrGls.get(m) ?? 0) + Number(r._sum.accantonato ?? 0) + Number(r._sum.effettivo ?? 0));
  }
  const r2c = (x: number) => Math.round(x * 100) / 100;
  const fatturaOpenBookGls = (m: string) => fatturaOpenBook({ lavoroPrec: lavoroGlsMese(meseSpostato(m, -1)), mezziPrec: mezziGls(meseSpostato(m, -1)), carburantePrec: carburante(meseSpostato(m, -1), "GLS").valore ?? 0, pedaggiPrec2: pedaggi(meseSpostato(m, -2), "GLS").valore ?? 0, teste: gls(m)?.teste ?? 0 });

  return mesi.map((m) => {
    const perStation = STATION_CONTO.map((st) => {
      if (st === "GLS") {
        const g = gls(m), cg = contGls.get(m);
        const ob = fatturaOpenBookGls(m);
        if (cg) {
          const fonte = "consuntivo contabile GLS (CDC 5565)";
          // pedaggi dalla contabilità (Telepass, Autostrade e ZTL tra gli automezzi): l'elaborazione Telepass li conterebbe due volte
          const costi: Record<VoceCosto, Fonte> = {
            personale: { valore: r2c(cg.PERSONALE_SIC + cg.PERSONALE_STD + cg.PERSONALE_ALTRO), fonte },
            mezzi: { valore: r2c(cg.FURGONI + cg.DANNI), fonte },
            carburante: { valore: r2c(cg.CARBURANTE), fonte },
            pedaggi: { valore: r2c(cg.PEDAGGI), fonte },
            parcheggi: { valore: r2c(cg.PARCHEGGI), fonte },
            altri: { valore: r2c(cg.ALTRO), fonte },
          };
          const rg = rigaConto("GLS", { valore: cg.RICAVI ? r2c(cg.RICAVI) : null, fonte: cg.RICAVI ? fonte : "ricavi GLS: nella contabilità del mese non ci sono" }, costi);
          return { ...rg, completezza: completezzaRiga({ ricaviFinoAl: null, ricaviCompleti: true, mancanti: cg.RICAVI ? [] : ["ricavi"], stime: [] }) };
        }
        // fattura open book stimata (senza contabilità del mese)
        const costi: Record<VoceCosto, Fonte> = {
          personale: { valore: lavoroGlsMese(m), fonte: g ? `costi GLS salvati (${g.nota || "stima"})` : "costo del personale GLS: i costi del mese non sono ancora salvati" },
          mezzi: { valore: Math.round(mezziGls(m) * 100) / 100, fonte: "canoni + danni" },
          carburante: carburante(m, "GLS"), pedaggi: pedaggi(m, "GLS"),
          parcheggi: { valore: 0, fonte: "" },
          altri: { valore: g ? g.altri : null, fonte: g ? "elettrico, Wind, Elmec" : "altri costi GLS (elettrico, Wind, Elmec): i costi del mese non sono ancora salvati" },
        };
        const rg = rigaConto("GLS", { valore: ob, fonte: ob === null ? "ricavi GLS: si stimano dai costi del mese prima, che non sono ancora salvati" : "fattura open book stimata" }, costi);
        return { ...rg, completezza: completezzaRiga({
          ricaviFinoAl: null, ricaviCompleti: true,
          mancanti: [ob === null ? "ricavi" : "", g ? "" : "costo del personale GLS", costi.carburante.valore === null ? "carburante" : "", costi.pedaggi.valore === null ? "pedaggi" : ""].filter(Boolean),
          stime: [...(ob === null ? [] : ["ricavi (fattura GLS stimata)"]), ...(g && !/consuntivo/i.test(g.nota) ? ["personale"] : [])],
        }) };
      }
      const rv = conFatture.has(`${m}|${st}`) ? ricavi.get(`${m}|${st}`) : undefined;
      const incStima = stimaIncentivi.get(`${m}|${st}`) ?? 0, incSpost = spostIncentivi.get(`${m}|${st}`) ?? 0;
      const parch = haCons(m, "PARCHEGGI") ? { valore: Math.round((consMap.get(`${m}|PARCHEGGI|${st}`) ?? 0) * 100) / 100, fonte: "consuntivo contabile" } : { valore: costoParcheggio(parametri, st, m), fonte: "Parametri" };
      const { stima: altriStimati, ...altri } = altriAmazon(m, st);
      const costi = { personale: personale(m, st), mezzi: mezziAmazon(m, st), carburante: carburante(m, st), pedaggi: pedaggi(m, st), parcheggi: parch, altri };
      const rg = rigaConto(st, { valore: rv === undefined ? null : Math.round(rv * 100) / 100, fonte: `fatture Amazon${incSpost || incStima ? ` (incentivi Peak ripartiti per giorno${incStima ? `, di cui ${Math.round(incStima).toLocaleString("it-IT", { useGrouping: "always" })} € non ancora pagati: stima` : ""})` : ""}` }, costi);
      const pops = new Set(costoPers.filter((y) => y.mese === m && y.ds === st).map((y) => y.pop));
      return { ...rg, completezza: completezzaRiga({
        ricaviFinoAl: fineFatt.get(`${m}|${st}`) ?? null, ricaviCompleti: (ultimoFatt.get(st) ?? "") > m,
        mancanti: [rv === undefined ? "ricavi (nessuna fattura)" : "", ...(["SIC", "STD"] as const).filter((p) => !pops.has(p)).map((p) => (p === "SIC" ? "costo dei dipendenti" : "costo dei somministrati")),
          costi.carburante.valore === null ? "carburante" : "", costi.pedaggi.valore === null ? "pedaggi" : ""].filter(Boolean),
        stime: [...(incStima ? [`incentivi Peak non ancora pagati (${Math.round(incStima).toLocaleString("it-IT", { useGrouping: "always" })} €)`] : []), ...(costoPers.some((y) => y.mese === m && y.ds === st && y.fonte === "stima") ? ["personale"] : []), ...(costi.mezzi.fonte.startsWith("canoni") ? ["mezzi (canoni, senza danni e multe)"] : []), ...(parch.fonte === "Parametri" ? ["parcheggi (Parametri)"] : []), ...(altriStimati ? ["altri costi (media dei mesi con la contabilità)"] : [])],
      }) };
    });
    const dsRighe = perStation.filter((r) => r.chiave !== "GLS");
    const amazon = { ...sommaRighe("Amazon", dsRighe), completezza: completezzaInsieme(dsRighe) };
    const fuori = new Map<string, PersonaleFuori>();
    for (const y of costoPers) {
      if (y.mese !== m || STATION_CONTO.includes(y.ds)) continue;
      const k = `${y.pop}|${y.fonte}|${y.ds}`;
      const x = fuori.get(k) ?? { ds: y.ds, pop: y.pop, fonte: y.fonte, importo: 0 };
      x.importo += y.importo;
      fuori.set(k, x);
    }
    const personaleFuori = [...fuori.values()].map((x) => ({ ...x, importo: Math.round(x.importo * 100) / 100 }));
    const mezziFuori = r2c(contMezzi.filter((c) => c.mese === m && !STATION_CONTO.includes(c.ds)).reduce((t, c) => t + c.importo, 0));
    return { mese: m, perStation, amazon, gls: perStation.find((r) => r.chiave === "GLS")!, costoPersonale: costoPers.filter((y) => y.mese === m), personaleFuori, mezziFuori, glsOpenBook: fatturaOpenBookGls(m), glsElettricita: contGls.has(m) ? r2c(elettrGls.get(m) ?? 0) : null };
  });
}
