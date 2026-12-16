import "server-only";
import { dsAmazon } from "@/domain/fatture/fatturato";
import { db } from "@/lib/db";
import { calibra, finestra, type Calibrazione, type RigaCalibrazione } from "@/domain/forecast/tariffe";
import { confronta, perMese, prevedi, type Backtest, type Previsione, type RigaForecast } from "@/domain/forecast/previsione";
import { addGiorni, chiusa, inizioSettimana } from "@/domain/forecast/settimane";
import { versioniForecast } from "@/lib/forecastVersioni";
import { statoAlla } from "@/domain/forecast/storico";
import { mesiStima, stimaMese, type RigaStimaMese } from "@/domain/forecast/stimaMese";
import { affidabilita, scomponi, type Affidabilita, type ErroreMese } from "@/domain/forecast/affidabilita";
import { CLASSI_EXTRA_PREVISTE } from "@/domain/forecast/tariffe";
import { isRotta } from "@/domain/fatture/classifica";
import { classeHarmony } from "@/domain/harmonyRotte";

export type DatiForecast = {
  oggi: string; n: number; cal: Calibrazione; previsione: (Previsione & { fatturato: number | null })[]; mesi: Record<string, Record<string, number>>;
  backtest: Backtest[]; nonMappate: number;
  /** stima del mese: fatturato + previsto per le settimane non ancora fatturate */
  stima: RigaStimaMese[];
  /** backtest dei mesi chiusi con il forecast com'era il giorno prima del mese, e l'affidabilità per DS (fase 3) */
  erroriMese: ErroreMese[]; affidabilita: Affidabilita[];
  /** mese in corso: settimane già fatturate contro il forecast di inizio mese, con lo scostamento scomposto */
  scostamento: { mese: string; dal: string | null; righe: ({ ds: string; previsto: number; reale: number; rotteP: number; rotteR: number } & NonNullable<ReturnType<typeof scomponi>>)[] };
};

/**
 * Le righe di fattura divise per settimana, tenendo la posizione di partenza: i conti che guardano poche settimane
 * (calibrazione di una finestra, fatturato di una settimana) si fanno su quelle sole righe, nello stesso ordine di prima,
 * così le somme escono identiche al centesimo. `uniche` = una riga per DS e settimana: basta a `finestra`.
 */
export function righePerSettimana(righe: RigaCalibrazione[]) {
  const pos = new Map<string, number[]>();
  const uniche: RigaCalibrazione[] = [];
  const viste = new Set<string>();
  righe.forEach((r, i) => {
    const w = inizioSettimana(r.data);
    let a = pos.get(w);
    if (!a) pos.set(w, (a = []));
    a.push(i);
    const k = `${r.ds}|${w}`;
    if (!viste.has(k)) { viste.add(k); uniche.push(r); }
  });
  const di = (settimane: Iterable<string>): RigaCalibrazione[] => {
    const idx: number[] = [];
    for (const w of new Set(settimane)) for (const i of pos.get(w) ?? []) idx.push(i);
    idx.sort((x, y) => x - y);
    return idx.map((i) => righe[i]);
  };
  return { uniche, di };
}

/** Calibrazione di una settimana già chiusa (finestra che la precedeva): stesso risultato di `calibra(righe, finestra(righe, n, oggi, w))`. */
export function calibraPrima(sett: ReturnType<typeof righePerSettimana>, n: number, oggi: string, w: string): Calibrazione {
  const fin = finestra(sett.uniche, n, oggi, w);
  return calibra(sett.di(Object.values(fin).flat()), fin);
}

export type TabellaExport = { foglio: string; colonne: string[]; righe: (string | number | null)[][] };

/** I fogli dell'Excel del forecast: si preparano solo quando si preme "Scarica Excel". */
export function tabelleExport(d: DatiForecast): TabellaExport[] {
  const mesi = Object.keys(d.mesi).sort();
  return [
    { foglio: "previsione settimana", colonne: ["Settimana", "Dal", "DS", "Rotte ND", "Rotte SD", "SD da media", "Previsto ND", "Previsto SD", "Previsto extra", "Previsto totale", "Fatturato"], righe: d.previsione.map((x) => [x.week, x.settimana, x.ds, x.rotteND, x.rotteSD, x.sdDaMedia ? "sì" : "", x.previstoND, x.previstoSD, x.previstoExtra, x.totale, x.fatturato]) },
    { foglio: "stima del mese", colonne: ["Mese", "DS", "Fatturato", "Previsto", "Totale stimato", "Quota già fatturata", "Giorni senza dati", "Stesso mese anno prima"], righe: d.stima.map((x) => [x.mese, x.ds, x.fatturato, x.previsto, x.totale, Math.round(x.quotaCerta * 1000) / 10, x.giorniSenza, x.annoPrima]) },
    { foglio: "previsione mese", colonne: ["Mese", "DS", "Previsto"], righe: mesi.flatMap((m) => Object.entries(d.mesi[m]).map(([s, v]) => [m, s, v])) },
    { foglio: "backtest", colonne: ["Settimana", "Dal", "DS", "Previsto", "Fatturato", "Errore %", "Rotte previste", "Rotte fatturate", "Errore rotte %"], righe: d.backtest.map((x) => [x.week, x.settimana, x.ds, x.previsto, x.reale, x.erroreTot, x.rottePreviste, x.rotteFatturate, x.erroreRotte]) },
    { foglio: "tariffe", colonne: ["DS", "Classe", "Rotte", "AVERE", "Tariffa"], righe: d.cal.tariffe.map((t) => [t.ds, t.classe, t.rotte, t.avere, t.tariffa]) },
    { foglio: "extra per rotta", colonne: ["DS", "Classe", "AVERE", "€ per rotta", "Rotte totali"], righe: d.cal.extra.map((e) => [e.ds, e.classe, e.avere, e.euroPerRotta, e.rotteTotali]) },
  ];
}

/** Calibrazione, previsione delle settimane aperte e backtest delle settimane chiuse con forecast. */
/** `conBacktest: false` salta il confronto con le settimane chiuse (serve solo alla scheda "Previsto e fatturato" e all'Excel; Costi a fine mese usa la stima). */
/** `vers`: le versioni dei file, se chi chiama le ha già chieste (così non si leggono due volte). */
export async function calcolaForecast(n: number, oggi: string, { conBacktest = true, conAffidabilita = conBacktest, vers: versGia }: { conBacktest?: boolean; conAffidabilita?: boolean; vers?: ReturnType<typeof versioniForecast> } = {}): Promise<DatiForecast> {
  // prima e ultima data del forecast: bastano a sapere da quando servono le fatture, così rotte e fatture si leggono insieme
  const estremi = await db.forecastRoute.aggregate({ _min: { data: true }, _max: { data: true } });
  const minFc = estremi._min.data?.toISOString().slice(0, 10) ?? null, maxFc = estremi._max.data?.toISOString().slice(0, 10) ?? null;
  const primaData = minFc !== null && minFc < addGiorni(oggi, -14) ? minFc : addGiorni(oggi, -14);
  const daQuando = addGiorni(inizioSettimana(primaData), -7 * (n + 8));
  const mesi = mesiStima(oggi, maxFc);
  // righe dal più vecchio tra la finestra di calibrazione e lo stesso mese dell'anno prima (per il confronto)
  const daStima = `${Number(mesi[0].slice(0, 4)) - 1}${mesi[0].slice(4)}-01`;
  const da = daStima < daQuando ? daStima : daQuando;
  const [rotte, vers, linee, harmony] = await Promise.all([
    db.forecastRoute.findMany({ select: { data: true, station: true, cycle: true, classe: true, routes: true, fileId: true } }),
    versGia ?? versioniForecast(),
    db.amazonInvoiceLine.findMany({ where: { data: { gte: new Date(da + "T00:00:00Z") } }, select: { ds: true, data: true, classe: true, quantita: true, avere: true } }),
    // rotte pagate secondo Harmony degli ultimi giorni (gruppi contati dal database): servono per i giorni passati non ancora in fattura
    db.harmonyRotta.groupBy({ by: ["data", "stazione", "tipoServizio", "durataMin"], where: { data: { gte: addGiorni(oggi, -35), lt: oggi }, daVerificare: false }, _count: { _all: true } }).catch(() => []),
  ]);
  // "ultimo" = per station, giorno e linea il file con versione più alta (settimana di emissione), poi caricato più tardi:
  // ricaricare un file vecchio non scavalca i nuovi e le classi sparite dalla versione nuova non sopravvivono
  const fc: RigaForecast[] = statoAlla(vers, rotte.map((r) => ({ fileId: r.fileId, data: r.data.toISOString().slice(0, 10), station: dsAmazon(r.station), cycle: r.cycle, classe: r.classe, routes: r.routes })), "9999-12-31")
    .map((r) => ({ data: r.data, station: r.station, classe: r.classe, routes: r.routes }));
  const righe: RigaCalibrazione[] = linee.map((l) => ({ ds: dsAmazon(l.ds), data: l.data.toISOString().slice(0, 10), classe: l.classe, quantita: l.quantita, avere: Number(l.avere) }));
  const cal = calibra(righe, finestra(righe, n, oggi));

  // fatturato per DS e settimana: una passata sola sulle righe (stesso ordine di somma di prima)
  const fatt = new Map<string, number>();
  for (const r of righe) { const k = `${r.ds}|${inizioSettimana(r.data)}`; fatt.set(k, (fatt.get(k) ?? 0) + r.avere); }
  // Una sola verità per giorno e DS (titolare 16/12/2026): nei giorni che Harmony ha già, al posto del forecast valgono le rotte che
  // Amazon paga, con le stesse classi della fattura (`classeHarmony`) e le stesse tariffe calibrate. Dopo la fattura comanda la fattura
  // (`stimaMese` salta le settimane fatturate). Backtest e affidabilità restano sul forecast puro: lì si giudica il forecast.
  const perClasse = new Map<string, number>();
  for (const h of harmony) { const classe = classeHarmony(h.tipoServizio, h.durataMin); if (!isRotta(classe)) continue; const k = `${dsAmazon(h.stazione)}|${h.data}|${classe}`; perClasse.set(k, (perClasse.get(k) ?? 0) + h._count._all); }
  const pagate: RigaForecast[] = [...perClasse].map(([k, routes]) => { const [station, data, classe] = k.split("|"); return { data, station, classe, routes }; });
  const giorniPagati = new Set(pagate.map((r) => `${r.station}|${r.data}`));
  const fcMisto = giorniPagati.size ? [...fc.filter((r) => !giorniPagati.has(`${r.station}|${r.data}`)), ...pagate] : fc;
  const aperte = fcMisto.filter((r) => !chiusa(inizioSettimana(r.data), oggi));
  const previsione = prevedi(aperte, cal).map((p) => {
    const f = fatt.get(`${p.ds}|${p.settimana}`);
    return { ...p, fatturato: f !== undefined ? Math.round(f * 100) / 100 : null };
  });

  // backtest: per ogni settimana chiusa con forecast, tariffe dalla finestra che la precedeva
  const backtest: Backtest[] = [];
  if (conBacktest) {
    const fcSett = new Map<string, RigaForecast[]>();
    for (const r of fc) { const w = inizioSettimana(r.data); if (!chiusa(w, oggi)) continue; let a = fcSett.get(w); if (!a) fcSett.set(w, (a = [])); a.push(r); }
    const sett = righePerSettimana(righe);
    for (const w of [...fcSett.keys()].sort()) backtest.push(...confronta(prevedi(fcSett.get(w)!, calibraPrima(sett, n, oggi, w)), sett.di([w])));
  }
  const stima = stimaMese({ righe, previsioni: prevedi(fcMisto, cal), mesi, giorniPagati });

  // ── affidabilità: per i mesi chiusi il forecast com'era il giorno prima del mese (mai una versione arrivata dopo),
  // tariffe calibrate sulle settimane prima del mese; fatturato confrontabile = rotte + extra previsti, come il backtest settimanale
  const erroriMese: ErroreMese[] = [];
  let scostamento: DatiForecast["scostamento"] = { mese: oggi.slice(0, 7), dal: null, righe: [] };
  if (conAffidabilita) {
    const storico = rotte.map((r) => ({ fileId: r.fileId, data: r.data.toISOString().slice(0, 10), station: dsAmazon(r.station), cycle: r.cycle, classe: r.classe, routes: r.routes }));
    const vigiliaDi = (m: string) => addGiorni(`${m}-01`, -1);
    const fcAlla = (m: string) => statoAlla(vers, storico, vigiliaDi(m)).map((r) => ({ data: r.data, station: r.station, classe: r.classe, routes: r.routes }));
    const confrontabile = (r: RigaCalibrazione) => isRotta(r.classe) || CLASSI_EXTRA_PREVISTE.includes(r.classe);
    const meseOggi = oggi.slice(0, 7);
    for (let k = 6; k >= 1; k--) {
      const d = new Date(Date.UTC(Number(meseOggi.slice(0, 4)), Number(meseOggi.slice(5, 7)) - 1 - k, 1)), m = d.toISOString().slice(0, 7);
      const fcM = fcAlla(m).filter((r) => r.data.slice(0, 7) === m);
      if (!fcM.length) continue;
      const prima = righe.filter((r) => r.data < `${m}-01`);
      const calM = calibra(prima, finestra(prima, n, vigiliaDi(m)));
      for (const x of stimaMese({ righe: [], previsioni: prevedi(fcM, calM), mesi: [m] })) {
        if (x.giorniSenza > 0 || !x.previsto) continue; // il forecast di allora non copriva tutto il mese: non si giudica
        const reale = righe.filter((r) => r.ds === x.ds && r.data.slice(0, 7) === m && confrontabile(r)).reduce((t, r) => t + r.avere, 0);
        if (reale > 0) erroriMese.push({ mese: m, ds: x.ds, previsto: Math.round(x.previsto), reale: Math.round(reale) });
      }
    }
    // mese in corso: settimane già fatturate contro il forecast di inizio mese
    const fcOggi = fcAlla(meseOggi);
    const calOggi = calibra(righe.filter((r) => r.data < `${meseOggi}-01`), finestra(righe.filter((r) => r.data < `${meseOggi}-01`), n, vigiliaDi(meseOggi)));
    const sett = righePerSettimana(righe);
    const settimaneMese = [...new Set(righe.filter((r) => r.data.slice(0, 7) === meseOggi).map((r) => inizioSettimana(r.data)))].sort();
    const bt = settimaneMese.flatMap((w) => confronta(prevedi(fcOggi.filter((r) => inizioSettimana(r.data) === w), calOggi), sett.di([w])));
    const per = new Map<string, { previsto: number; reale: number; rotteP: number; rotteR: number }>();
    for (const b of bt) { const y = per.get(b.ds) ?? { previsto: 0, reale: 0, rotteP: 0, rotteR: 0 }; y.previsto += b.previsto; y.reale += b.reale; y.rotteP += b.rottePreviste; y.rotteR += b.rotteFatturate; per.set(b.ds, y); }
    const righeS = [...per].map(([ds, y]) => ({ ds, ...y, ...scomponi({ previsto: y.previsto, rotte: y.rotteP }, { reale: y.reale, rotte: y.rotteR })! })).filter((x) => x.scostamento !== undefined);
    scostamento = { mese: meseOggi, dal: settimaneMese[0] ?? null, righe: righeS.sort((a, b) => a.ds.localeCompare(b.ds)) };
  }
  return { oggi, n, cal, previsione, mesi: perMese(previsione), backtest, stima, erroriMese, affidabilita: affidabilita(erroriMese), scostamento, nonMappate: fc.filter((r) => r.classe === "NON_MAPPATO").reduce((s, r) => s + r.routes, 0) };
}
