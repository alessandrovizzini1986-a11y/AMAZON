/**
 * Cruscotto del titolare: capacità (furgoni, persone, rotta massima), fatturato, rotte contro forecast e costi per rotta.
 * Puro: i numeri arrivano già aggregati per station e giorno. Importi IVA esclusa.
 *
 * Regola dei periodi: tutto si conta fino all'ultimo giorno fatturato di ogni station (taglioPerDs), così costi e
 * fatture coprono gli stessi giorni. Un mese è "completo" quando tutte le station sono fatturate fino all'ultimo giorno.
 */
import { capacitaInsieme } from "@/domain/flotta/capacita";
import { furgoniDisponibili } from "@/domain/flotta/stati";
import { contaRotte, DS_FATTURATO } from "@/domain/fatture/fatturato";
import { fineMese, taglioPerDs } from "@/domain/fatture/carburanteKm";

/** Fatture aggregate per station, giorno e classe. */
export type FattGiorno = { ds: string; data: string; classe: string; quantita: number; avere: number; /** riga "Modifiche - Carburante" spostata nel rimborso carburante: non decide l'ultimo giorno fatturato */ modifica?: boolean };
export type Q8Giorno = { ds: string; giorno: string; litri: number; euro: number };
/** Rotte previste dal forecast per station e giorno (next + same A + il maggiore tra B e C, come la pagina Forecast). */
export type ForecastGiorno = { ds: string; data: string; rotte: number };
/** Rotta massima prevista per station e settimana (domenica): il giorno più pieno, da oggi in avanti (`picchiDaOggi`). */
export type DettaglioPicco = { data: string; next: number; cargo: number; same: number };
export type PiccoSettimana = { ds: string; settimana: string; week: number; picco: number; parziale: boolean; dettaglio?: DettaglioPicco | null };
/** Costo del personale di un mese intero per station. */
export type CostoPersonale = { mese: string; pop: "SIC" | "STD"; ds: string; importo: number; fonte: "contabilità" | "consuntivo" | "stima" };
export type Flotta = { attivi: number; officina: number; sostitutivi: number };
/** I furgoni come si mostrano: null = l'anagrafica dei mezzi non si è letta. */
export type FlottaMostrata = { attivi: number | null; officina: number | null; sostitutivi: number | null; totale: number | null };
export const FLOTTA_NON_LETTA: FlottaMostrata = { attivi: null, officina: null, sostitutivi: null, totale: null };
export const flottaMostrata = (f: Flotta | null): FlottaMostrata => (f ? { ...f, totale: furgoniDisponibili(f) } : FLOTTA_NON_LETTA);
/** Costo dei furgoni di un mese intero per station: la voce «mezzi» del Conto economico. */
export type CostoMezzi = { mese: string; ds: string; importo: number; /** dalla contabilità; senza, è una stima dai canoni */ certo?: boolean };
/** Un mese con le fatture complete che resta fuori dalla media dei costi, e cosa gli manca. */
export type MeseFuori = { mese: string; mancanti: string[] };
/** Costi della contabilità senza station, nei mesi della media: restano scritti e non entrano nel costo per rotta (titolare 15/12/2026). */
export type NonAttribuitoMese = { voce: "personale" | "furgoni"; mese: string; importo: number };
/** Rotta massima di una settimana, station per station (quella in corso: da oggi in avanti); `totale` = la somma delle station. */
export type SettimanaRottaMax = { settimana: string; week: number; perDs: Record<string, { valore: number; parziale: boolean; dettaglio?: DettaglioPicco | null } | null>; totale: number; parziale: boolean };

/**
 * Le letture del Cruscotto, con il nome che si legge in testa alla pagina quando una non riesce. Tre nomi sono quelli della
 * panoramica (`contratti dei somministrati`, `Archivio buste`, `Conto economico`): la stessa lettura caduta due volte si dice una volta sola.
 */
export const LETTURE = {
  fatture: "fatture Amazon", carburante: "carburante", personale: "costo del personale", furgoni: "furgoni", conto: "Conto economico",
  forecast: "forecast", organico: "organico dei dipendenti", std: "contratti dei somministrati", buste: "Archivio buste", novita: "cosa è cambiato negli ultimi giorni",
} as const;

/** Le letture da cui dipende ogni numero: se una è caduta il numero manca per quello, non perché il dato non sia mai arrivato. */
export const LETTURE_DI: Record<"furgoniLiberi" | "furgoniRotta" | "carburanteRotta" | "personaleRotta" | "fatturato", string[]> = {
  furgoniLiberi: [LETTURE.furgoni, LETTURE.forecast], furgoniRotta: [LETTURE.conto, LETTURE.fatture],
  carburanteRotta: [LETTURE.carburante, LETTURE.fatture], personaleRotta: [LETTURE.conto, LETTURE.personale, LETTURE.fatture], fatturato: [LETTURE.fatture],
};
/** Perché un numero manca: la lettura è caduta (`nonLetto`, si ricarica la pagina) oppure il dato non c'è (`nonCe`, va caricato). */
export const percheManca = (falliti: string[], numero: keyof typeof LETTURE_DI, nonCe: string, nonLetto = "In questo momento non si legge."): string => (LETTURE_DI[numero].some((x) => falliti.includes(x)) ? nonLetto : nonCe);

/** `null` = in questo momento non si riesce a leggere, o il file non c'è: il numero manca, non è zero. */
export type Ingresso = {
  /** AAAA-MM-GG */
  oggi: string;
  fatture: FattGiorno[] | null;
  q8: Q8Giorno[] | null;
  /** mesi in cui il carburante viene dal consuntivo contabile (una riga al giorno 1 che vale per tutto il mese) */
  q8MesiInteri?: string[];
  forecast: ForecastGiorno[];
  picchi: PiccoSettimana[];
  personale: CostoPersonale[] | null;
  /** costo dei furgoni per mese e station, dal Conto economico; null = non si è letto */
  mezzi?: CostoMezzi[] | null;
  /**
   * I mesi della media del personale e dei furgoni: quelli di «Quanto costa una rotta» per tutta Amazon (`meseBuono`: fatture
   * di tutto il mese e nessuna voce di costo mancante), gli stessi per tutte le station. null = il Conto economico non si è letto.
   */
  mesiCosti?: string[] | null;
  /** cosa manca, mese per mese, ai mesi che non sono nella media */
  mancanoAiMesi?: Record<string, string[]>;
  nonAttribuito?: NonAttribuitoMese[];
  flotta: Record<string, Flotta> | null;
  sic: Record<string, number> | null;
  std: Record<string, number> | null;
  dsList?: string[];
};

export type RottaMax = { valore: number; week: number | null; settimana: string | null; parziale: boolean };
export type RigaCruscotto = {
  ds: string;
  flotta: FlottaMostrata;
  /**
   * furgoni che servono nel giorno più pieno, da oggi e per le prossime settimane (null = nessun forecast). Nel totale è la
   * somma del giorno più pieno di ogni station (`capacitaInsieme`): `week` e `settimana` sono null se le station non lo hanno
   * tutte nella stessa settimana.
   */
  rottaMax: RottaMax | null;
  /** furgoni che possono uscire meno quelli che servono */
  furgoniLiberi: number | null;
  sic: number | null; std: number | null;
  fattPrec: number | null;
  /** mese in corso fino al taglio (null = nessuna fattura) */
  fattCorr: number | null;
  /** mese precedente negli stessi giorni del mese in corso */
  fattPrecStessiGiorni: number | null;
  taglioCorr: string | null;
  rotteYtd: number | null;
  rotteCorr: number | null;
  /** rotte previste dal forecast negli stessi giorni (null = forecast assente) */
  rotteForecast: number | null;
  q8Ytd: number | null; rimborsoYtd: number | null;
  /** rotte e ultimo giorno del confronto del carburante: i giorni con sia la fattura sia i rifornimenti Q8 */
  rotteCarb: number | null; carbFinoAl: string | null;
  /** spesa Q8 ÷ rotte */
  carbLordo: number | null;
  /** (spesa Q8 − rimborso Amazon) ÷ rotte: negativo = il rimborso copre più della spesa */
  carbNetto: number | null;
  persSic: number | null; persStd: number | null; rottePers: number | null;
  persSicRotta: number | null; persStdRotta: number | null; persTotRotta: number | null;
  /** costo dei furgoni nei mesi della media, e rotte degli stessi mesi */
  mezzi: number | null; rotteMezzi: number | null; mezziRotta: number | null;
  /** fatturato da inizio anno e fatturato per rotta nelle stesse finestre dei costi (anno, mesi del personale, mesi dei furgoni): base delle percentuali */
  fattYtd: number | null; fattRotta: number | null; fattRottaPers: number | null; fattRottaMezzi: number | null;
};

export type Cruscotto = {
  anno: number;
  /** ultimo mese con tutte le station fatturate fino alla fine */
  mesePrec: string | null;
  /** mese dopo, ancora incompleto (null se non c'è ancora nessuna fattura) */
  meseCorr: string | null;
  /** giorni fatturati del mese in corso: dal più indietro al più avanti tra le station */
  taglioCorrMin: string | null; taglioCorrMax: string | null;
  /** ultimo giorno contato nell'anno */
  finoAl: string | null;
  /** mesi usati per il costo del personale per rotta: gli stessi di «Quanto costa una rotta» */
  mesiPersonale: string[];
  fontiPersonale: string[];
  /** mesi dell'anno con le fatture complete che restano fuori dalla media dei costi, e cosa manca */
  mesiFuori: MeseFuori[];
  settimaneForecast: number[];
  /** rotta massima di questa settimana e delle prossime, per station */
  rotteMax: SettimanaRottaMax[];
  /** mesi usati per il costo dei furgoni per rotta: gli stessi del personale; `mesiMezziStimati` = quelli dai canoni e non dalla contabilità */
  mesiMezzi: string[];
  mesiMezziStimati: string[];
  /** costi senza station nei mesi della media: scritti a parte, mai dentro il costo per rotta */
  nonAttribuito: NonAttribuitoMese[];
  righe: RigaCruscotto[];
  totale: RigaCruscotto;
};

const r2 = (x: number) => Math.round(x * 100) / 100;
const div = (a: number, b: number) => (b ? r2(a / b) : null);
const meseDopo = (m: string) => { const [a, b] = m.split("-").map(Number); return b === 12 ? `${a + 1}-01` : `${a}-${String(b + 1).padStart(2, "0")}`; };
const mesePrima = (m: string) => { const [a, b] = m.split("-").map(Number); return b === 1 ? `${a - 1}-12` : `${a}-${String(b - 1).padStart(2, "0")}`; };

/** Fino a che giorno ogni station è fatturata, mese per mese. */
export function tagliMesi(fatture: FattGiorno[], mesi: string[], dsList: string[]): Record<string, Record<string, string | null>> {
  const fuel = fatture.filter((f) => f.classe === "EXTRA_CARBURANTE" && !f.modifica).map((f) => ({ ...f, descrizione: "FuelAllowance" }));
  return Object.fromEntries(mesi.map((m) => [m, taglioPerDs(fuel, m, dsList)]));
}

export const meseCompleto = (taglio: Record<string, string | null>, mese: string) => Object.values(taglio).length > 0 && Object.values(taglio).every((t) => t === fineMese(mese));

export function cruscotto(x: Ingresso): Cruscotto {
  const fatture = x.fatture ?? [], rifornimenti = x.q8 ?? [], personale = x.personale ?? [];
  // una lettura che non è riuscita non diventa uno zero: i numeri che ne dipendono mancano
  const seFatture = <T,>(v: T): T | null => (x.fatture ? v : null), seCarburante = <T,>(v: T): T | null => (x.fatture && x.q8 ? v : null);
  const dsList = x.dsList ?? DS_FATTURATO;
  const anno = Number(x.oggi.slice(0, 4));
  // mesi dall'inizio dell'anno prima (serve il dicembre scorso a gennaio) fino a oggi
  const mesi: string[] = [];
  for (let m = `${anno - 1}-12`; m <= x.oggi.slice(0, 7); m = meseDopo(m)) mesi.push(m);
  const tagli = tagliMesi(fatture, mesi, dsList);
  const completi = mesi.filter((m) => meseCompleto(tagli[m], m));
  const mesePrec = completi.at(-1) ?? null;
  const dopo = mesePrec ? meseDopo(mesePrec) : null;
  const meseCorr = dopo && dopo <= x.oggi.slice(0, 7) && Object.values(tagli[dopo] ?? {}).some(Boolean) ? dopo : null;
  const entro = (ds: string, giorno: string) => { const t = tagli[giorno.slice(0, 7)]?.[ds]; return !!t && giorno <= t; };
  // carburante: spesa Q8 e rimborso Amazon si confrontano solo sui giorni che hanno tutti e due (fattura e rifornimenti
  // caricati). Prima i giorni senza Q8 contavano zero spesa contro un rimborso pieno: un risparmio finto (review 15/12/2026).
  const ultimoQ8: Record<string, string> = {};
  for (const r of rifornimenti) { const d = x.q8MesiInteri?.includes(r.giorno.slice(0, 7)) ? fineMese(r.giorno.slice(0, 7)) : r.giorno; if (d > (ultimoQ8[r.ds] ?? "")) ultimoQ8[r.ds] = d; }
  const entroCarb = (ds: string, giorno: string) => entro(ds, giorno) && giorno <= (ultimoQ8[ds] ?? "");
  const delAnno = (g: string) => g.startsWith(String(anno));

  // personale e furgoni per rotta: i mesi di «Quanto costa una rotta» (titolare 24/12/2026), uguali per tutte le station
  const completiAnno = completi.filter(delAnno);
  const mesiCosti = [...(x.mesiCosti ?? [])].filter(delAnno).sort(), nella = new Set(mesiCosti);
  const mesiPersonale = x.personale ? mesiCosti : [], mesiMezzi = x.mezzi ? mesiCosti : [];
  const fontiPersonale = [...new Set(personale.filter((p) => mesiPersonale.includes(p.mese)).map((p) => `${p.pop} ${p.fonte}`))].sort();

  const mezziIn = x.mezzi ?? [];
  const S = x.picchi.map((p) => p.settimana).sort();
  const riga = (ds: string, sel: (d: string) => boolean): RigaCruscotto => {
    const f = fatture.filter((r) => sel(r.ds) && entro(r.ds, r.data));
    const somma = (rs: FattGiorno[], k: "avere" | "quantita") => rs.reduce((s, r) => s + r[k], 0);
    // stessa regola di Fatturato → Rotte e € per rotta: same day = A + il maggiore tra B e C per station e giorno
    const rotte = (rs: FattGiorno[]) => contaRotte(rs);
    const fa = f.filter((r) => delAnno(r.data));
    const corr = meseCorr ? f.filter((r) => r.data.startsWith(meseCorr)) : [];
    // stessi giorni del mese prima: per ogni station fino al suo giorno di taglio
    const stessi = meseCorr && mesePrec ? fatture.filter((r) => { const t = tagli[meseCorr][r.ds]; return sel(r.ds) && r.data.startsWith(mesePrec) && !!t && r.data.slice(8) <= t.slice(8); }) : [];
    const q = rifornimenti.filter((r) => sel(r.ds) && delAnno(r.giorno) && entroCarb(r.ds, r.giorno));
    const faCarb = fa.filter((r) => entroCarb(r.ds, r.data));
    const q8Ytd = r2(q.reduce((s, r) => s + r.euro, 0)), rimborsoYtd = r2(somma(faCarb.filter((r) => r.classe === "EXTRA_CARBURANTE"), "avere"));
    const rotteCarb = rotte(faCarb);
    const carbFino = dsList.filter(sel).map((d) => ultimoQ8[d]).filter((t): t is string => !!t).sort();
    const rotteYtd = rotte(fa);
    const fc = meseCorr ? x.forecast.filter((r) => sel(r.ds) && r.data.startsWith(meseCorr) && entro(r.ds, r.data)) : [];
    // costi e rotte dei mesi della media: mesi interi, solo le righe con una station (quelle senza restano in `nonAttribuito`)
    const conStation = (d: string) => sel(d) && dsList.includes(d);
    const deiCosti = fatture.filter((r) => conStation(r.ds) && nella.has(r.data.slice(0, 7))), rotteCosti = rotte(deiCosti);
    const pers = (pop: "SIC" | "STD") => (mesiPersonale.length ? r2(personale.filter((p) => conStation(p.ds) && p.pop === pop && mesiPersonale.includes(p.mese)).reduce((s, p) => s + p.importo, 0)) : null);
    const persSic = pers("SIC"), persStd = pers("STD");
    const rottePers = mesiPersonale.length ? rotteCosti : 0, rotteMezzi = mesiMezzi.length ? rotteCosti : 0;
    const mezzi = mesiMezzi.length ? r2(mezziIn.filter((z) => conStation(z.ds) && mesiMezzi.includes(z.mese)).reduce((s, z) => s + z.importo, 0)) : null;
    const fl = x.flotta && Object.entries(x.flotta).filter(([d]) => sel(d)).reduce((a, [, v]) => ({ attivi: a.attivi + v.attivi, officina: a.officina + v.officina, sostitutivi: a.sostitutivi + v.sostitutivi }), { attivi: 0, officina: 0, sostitutivi: 0 });
    const conta = (m: Record<string, number> | null) => m && Object.entries(m).filter(([d]) => sel(d)).reduce((s, [, v]) => s + v, 0);
    // rotta massima di una station: la settimana più alta tra le prossime (una parziale solo se non c'è altro)
    const perSett = x.picchi.filter((p) => p.ds === ds).sort((a, b) => a.settimana.localeCompare(b.settimana)), buone = perSett.filter((w) => !w.parziale);
    const top = (buone.length ? buone : perSett).reduce<PiccoSettimana | null>((m, w) => (!m || w.picco > m.picco ? w : m), null);
    const rottaMax = top ? { valore: top.picco, week: top.week, settimana: top.settimana, parziale: top.parziale } : null;
    const tc = meseCorr ? dsList.filter(sel).map((d) => tagli[meseCorr][d]).filter((t): t is string => !!t).sort() : [];
    return {
      ds, flotta: flottaMostrata(fl), rottaMax, furgoniLiberi: rottaMax && fl ? furgoniDisponibili(fl) - rottaMax.valore : null,
      sic: conta(x.sic), std: conta(x.std),
      fattPrec: mesePrec ? r2(somma(f.filter((r) => r.data.startsWith(mesePrec)), "avere")) : seFatture(0),
      fattCorr: meseCorr && corr.length ? r2(somma(corr, "avere")) : null, fattPrecStessiGiorni: stessi.length ? r2(somma(stessi, "avere")) : null, taglioCorr: tc.at(-1) ?? null,
      rotteYtd: seFatture(rotteYtd), rotteCorr: meseCorr && corr.length ? rotte(corr) : null, rotteForecast: fc.length ? fc.reduce((s, r) => s + r.rotte, 0) : null,
      q8Ytd: seCarburante(q8Ytd), rimborsoYtd: seCarburante(rimborsoYtd), rotteCarb: seCarburante(rotteCarb), carbFinoAl: carbFino[0] ?? null, carbLordo: div(q8Ytd, rotteCarb), carbNetto: div(q8Ytd - rimborsoYtd, rotteCarb),
      persSic, persStd, rottePers: seFatture(rottePers),
      persSicRotta: persSic === null ? null : div(persSic, rottePers), persStdRotta: persStd === null ? null : div(persStd, rottePers),
      persTotRotta: persSic === null || persStd === null ? null : div(persSic + persStd, rottePers),
      mezzi, rotteMezzi: seFatture(rotteMezzi), mezziRotta: mezzi === null ? null : div(mezzi, rotteMezzi),
      fattYtd: seFatture(r2(somma(fa, "avere"))), fattRotta: div(somma(fa, "avere"), rotteYtd),
      fattRottaPers: div(somma(deiCosti, "avere"), rottePers), fattRottaMezzi: div(somma(deiCosti, "avere"), rotteMezzi),
    };
  };
  const righe = dsList.map((ds) => riga(ds, (d) => d === ds));
  const totale = insieme(riga("Totale", (d) => d === "" || dsList.includes(d)), righe);
  const tc = righe.map((r) => r.taglioCorr).filter((t): t is string => !!t).sort();
  const ultimi = dsList.flatMap((d) => mesi.filter(delAnno).map((m) => tagli[m][d])).filter((t): t is string => !!t).sort();
  return {
    anno, mesePrec, meseCorr, taglioCorrMin: tc[0] ?? null, taglioCorrMax: tc.at(-1) ?? null, finoAl: ultimi.at(-1) ?? null,
    mesiPersonale, fontiPersonale, mesiFuori: !x.mesiCosti ? [] : completiAnno.filter((m) => !nella.has(m)).map((mese) => ({ mese, mancanti: x.mancanoAiMesi?.[mese] ?? [] })),
    nonAttribuito: (x.nonAttribuito ?? []).filter((n) => nella.has(n.mese)),
    settimaneForecast: [...new Set(x.picchi.map((p) => p.week))], righe, totale, mesiMezzi, mesiMezziStimati: mesiMezzi.filter((m) => !mezziIn.some((z) => z.mese === m && z.certo)),
    rotteMax: [...new Set(S)].map((w) => {
      const ps = x.picchi.filter((p) => p.settimana === w && dsList.includes(p.ds));
      const perDs = Object.fromEntries(dsList.map((d) => { const p = ps.find((y) => y.ds === d); return [d, p ? { valore: p.picco, parziale: p.parziale, dettaglio: p.dettaglio ?? null } : null]; }));
      return { settimana: w, week: ps[0]?.week ?? 0, perDs, totale: ps.reduce((s, p) => s + p.picco, 0), parziale: ps.some((p) => p.parziale) };
    }),
  };
}

/** La riga del totale con i furgoni sommati station per station: quanti possono uscire e quanti ne servono. */
function insieme(totale: RigaCruscotto, righe: RigaCruscotto[]): RigaCruscotto {
  const c = capacitaInsieme(righe.map((r) => ({ disponibili: r.flotta.totale, servono: r.rottaMax?.valore ?? null })));
  const max = righe.flatMap((r) => (r.rottaMax ? [r.rottaMax] : [])), stessa = new Set(max.map((m) => m.settimana)).size === 1;
  return {
    ...totale, flotta: { ...totale.flotta, totale: c.disponibili }, furgoniLiberi: c.liberi,
    rottaMax: c.servono === null ? null : { valore: c.servono, week: stessa ? max[0].week : null, settimana: stessa ? max[0].settimana : null, parziale: max.some((m) => m.parziale) },
  };
}

export { mesePrima };
