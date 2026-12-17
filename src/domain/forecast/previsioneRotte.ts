// Previsione delle rotte: quante rotte farò davvero, non quante ne promette il forecast (titolare 17/12/2026).
// L'idea: Amazon ogni settimana manda il suo forecast; lo storico dice quanto di quel forecast diventa rotte vere, station per
// station. La previsione è il forecast corretto con quel rapporto. Il metodo non si sceglie a gusto: si provano più metodi
// sulle settimane passate, ognuna con il forecast COM'ERA ALLORA (non quello aggiustato dopo), e vince chi sbaglia meno.
// Ragionata in docs/portale/PROMPT_previsione_rotte.md. Puro: niente database.
import { addGiorni, inizioSettimana } from "./settimane";
import { SOGLIE_AFFIDABILITA } from "./affidabilita";

// ───────────────────────── il forecast com'era a una certa versione ─────────────────────────

export type FileForecast = { id: string; linea: string; /** domenica della settimana di emissione */ versione: string; caricatoIl: string };
/** Somme di un file per station e giorno (le fa il database). */
export type GruppoForecast = { fileId: string; ds: string; data: string; nd: number; sdA: number; sdB: number; sdC: number };
export type ForecastGiorno = { /** ultima versione: il forecast in uso */ uso: number | null; /** com'era nella settimana del giorno */ settimana: number | null; /** com'era la settimana prima */ prima: number | null };

/**
 * Per ogni «DS|giorno» le rotte del forecast in tre momenti. Stessa regola di `statoAlla`: per station, giorno e linea
 * (ND, SD) vale il file con la versione più alta non oltre il limite, poi il caricato più tardi. Rotte del giorno =
 * next day + same day del mattino + il maggiore dei due cicli del pomeriggio (`rotteGiorno`).
 */
export function forecastPerGiorno(files: FileForecast[], gruppi: GruppoForecast[]): Map<string, ForecastGiorno> {
  const fv = new Map(files.map((f) => [f.id, f]));
  const perChiave = new Map<string, Map<string, { nd: number; sdA: number; sdB: number; sdC: number }>>();
  for (const g of gruppi) {
    const f = fv.get(g.fileId);
    if (!f) continue;
    const k = `${g.ds}|${g.data}`, m = perChiave.get(k) ?? new Map();
    perChiave.set(k, m);
    const x = m.get(g.fileId) ?? { nd: 0, sdA: 0, sdB: 0, sdC: 0 };
    x.nd += g.nd; x.sdA += g.sdA; x.sdB += g.sdB; x.sdC += g.sdC;
    m.set(g.fileId, x);
  }
  const ordine = (f: FileForecast) => `${f.versione}|${f.caricatoIl}|${f.id}`;
  const out = new Map<string, ForecastGiorno>();
  for (const [k, m] of perChiave) {
    const data = k.split("|")[1], dom = inizioSettimana(data);
    const alla = (limite: string): number | null => {
      let nd: FileForecast | null = null, sd: FileForecast | null = null;
      for (const id of m.keys()) {
        const f = fv.get(id)!;
        if (f.versione > limite) continue;
        if (f.linea === "SD") { if (!sd || ordine(f) > ordine(sd)) sd = f; } else if (!nd || ordine(f) > ordine(nd)) nd = f;
      }
      if (!nd && !sd) return null;
      const a = nd ? m.get(nd.id)! : null, b = sd ? m.get(sd.id)! : null;
      return (a?.nd ?? 0) + (b ? b.sdA + Math.max(b.sdB, b.sdC) : 0);
    };
    out.set(k, { uso: alla("9999-12-31"), settimana: alla(dom), prima: alla(addGiorni(dom, -7)) });
  }
  return out;
}

// ───────────────────────── lo storico, giorno per giorno ─────────────────────────

export type FonteRotte = "fattura" | "harmony" | "giro" | "oggi";
/** Un giorno di una station: le rotte vere (null = non ancora note: non è zero) e il forecast nei tre momenti. */
export type GiornoStorico = { data: string; ds: string; rotte: number | null; fonte: FonteRotte | null } & ForecastGiorno;

/** «chiusura» = finire la settimana in corso (forecast della settimana stessa); «dopo» = la settimana dopo (forecast della settimana prima). */
export type Orizzonte = "chiusura" | "dopo";
const fcDi = (g: GiornoStorico, o: Orizzonte) => (o === "chiusura" ? g.settimana : g.prima);
/** Di quante settimane all'indietro parte lo storico che si conosce quando si fa la previsione. */
const SCARTO: Record<Orizzonte, number> = { chiusura: 1, dopo: 2 };

export const METODI = [
  { id: "puro", settimane: 0, nome: "il forecast di Amazon così com'è" },
  { id: "ds4", settimane: 4, nome: "il forecast corretto con quanto la station ha fatto davvero nelle ultime 4 settimane" },
  { id: "ds8", settimane: 8, nome: "il forecast corretto con quanto la station ha fatto davvero nelle ultime 8 settimane" },
  { id: "giorno8", settimane: 8, nome: "il forecast corretto per station e giorno della settimana, sulle ultime 8 settimane" },
  { id: "misto4", settimane: 4, nome: "il forecast corretto con la media tra la station e tutte le station, sulle ultime 4 settimane" },
  { id: "ds26", settimane: 26, nome: "il forecast corretto con quanto la station ha fatto davvero nelle ultime 26 settimane" },
  { id: "giorno26", settimane: 26, nome: "il forecast corretto per station e giorno della settimana, sulle ultime 26 settimane" },
  { id: "meta8", settimane: 8, nome: "il forecast corretto a metà con quanto la station ha fatto davvero nelle ultime 8 settimane" },
] as const;
export type MetodoId = (typeof METODI)[number]["id"];

/** Settimane di storico che servono prima di cominciare le prove: quanto la finestra più lunga, così i metodi si confrontano sulle stesse settimane. */
export const SETTIMANE_PRIMA = 26;

/** Un rapporto fuori da qui è quasi sempre un dato sbagliato o una settimana anomala: non lo si lascia comandare. */
const LIMITI = { min: 0.6, max: 1.4 };
const stringi = (x: number) => Math.min(LIMITI.max, Math.max(LIMITI.min, x));
const giornoSett = (data: string) => new Date(`${data}T12:00:00Z`).getUTCDay();

/**
 * Il fattore di correzione per la settimana che comincia `domenica`: rotte vere ÷ forecast (dello stesso orizzonte) nelle
 * settimane che a quel punto si conoscono. Senza storico il fattore è 1 (forecast puro): non si inventa una correzione.
 */
export function fattori(storico: GiornoStorico[], domenica: string, o: Orizzonte, metodo: MetodoId): (ds: string, data: string) => number {
  const m = METODI.find((x) => x.id === metodo)!;
  if (!m.settimane) return () => 1;
  const a = addGiorni(domenica, -7 * (SCARTO[o] - 1) - 1), da = addGiorni(a, -7 * m.settimane + 1);
  const somma = new Map<string, [number, number]>();
  const metti = (k: string, r: number, f: number) => { const x = somma.get(k) ?? [0, 0]; x[0] += r; x[1] += f; somma.set(k, x); };
  for (const g of storico) {
    const f = fcDi(g, o);
    if (g.data < da || g.data > a || g.rotte === null || g.fonte === "oggi" || !f) continue;
    metti(g.ds, g.rotte, f); metti("*", g.rotte, f); metti(`${g.ds}|${giornoSett(g.data)}`, g.rotte, f);
  }
  const rapporto = (k: string): number | null => { const x = somma.get(k); return x && x[1] > 0 ? x[0] / x[1] : null; };
  return (ds, data) => {
    const dsR = rapporto(ds);
    if (dsR === null) return 1;
    if (metodo === "giorno8" || metodo === "giorno26") return stringi(rapporto(`${ds}|${giornoSett(data)}`) ?? dsR);
    if (metodo === "meta8") return stringi(1 + (dsR - 1) / 2);
    if (metodo === "misto4") return stringi((dsR + (rapporto("*") ?? dsR)) / 2);
    return stringi(dsR);
  };
}

// ───────────────────────── la prova sulle settimane passate ─────────────────────────

export type ProvaSettimana = { settimana: string; previsto: number; reale: number };
export type EsitoMetodo = { metodo: MetodoId; settimane: number; /** errore medio assoluto sul totale, in % */ errore: number | null; prove: ProvaSettimana[];
  /** errore medio assoluto di ogni station da sola, in %: è più alto di quello sul totale, dove gli scarti delle station in parte si compensano */
  perDs: Record<string, number | null>;
  /** le prove di ogni station, settimana per settimana */
  proveDs: Record<string, ProvaSettimana[]> };

const settimaneDi = (storico: GiornoStorico[]) => [...new Set(storico.map((g) => inizioSettimana(g.data)))].sort();
const media = (xs: number[]) => (xs.length ? xs.reduce((t, x) => t + x, 0) / xs.length : null);
/** Errore medio assoluto in % di una serie di prove. */
export const erroreMedio = (prove: ProvaSettimana[]) => media(prove.filter((p) => p.reale > 0).map((p) => Math.abs(p.previsto - p.reale) / p.reale * 100));

/**
 * Prova ogni metodo su ogni settimana passata completa: una settimana conta per una station solo se ogni giorno con il
 * forecast ha anche le rotte vere, e conta nel totale solo se vale per tutte le station che avevano il forecast.
 * `prima` = quante settimane di storico servono prima di cominciare a provare (uguale per tutti i metodi, così si confrontano).
 * Misurato sui dati veri il 17/12/2026 (26 settimane): le finestre corte (4 e 8 settimane) fanno peggio del forecast puro, quella
 * lunga un po' meglio; per la settimana dopo il forecast di Amazon da solo è già il migliore entro un decimo di punto.
 */
export function backtest(storico: GiornoStorico[], o: Orizzonte, oggi: string, prima = SETTIMANE_PRIMA): EsitoMetodo[] {
  const sett = settimaneDi(storico), questa = inizioSettimana(oggi);
  const perSett = new Map<string, GiornoStorico[]>();
  for (const g of storico) { const k = inizioSettimana(g.data); (perSett.get(k) ?? perSett.set(k, []).get(k)!).push(g); }
  const provabili = sett.filter((s, i) => s < questa && i >= prima + SCARTO[o] - 1);
  return METODI.map(({ id }) => {
    const prove: ProvaSettimana[] = [], proveDs = new Map<string, ProvaSettimana[]>();
    for (const s of provabili) {
      const f = fattori(storico, s, o, id), gg = perSett.get(s)!;
      const ds = [...new Set(gg.filter((g) => fcDi(g, o)).map((g) => g.ds))];
      let completa = ds.length > 0, previsto = 0, reale = 0;
      for (const d of ds) {
        const suoi = gg.filter((g) => g.ds === d && fcDi(g, o));
        if (suoi.some((g) => g.rotte === null || g.fonte === "oggi")) { completa = false; continue; }
        const p = suoi.reduce((t, g) => t + fcDi(g, o)! * f(d, g.data), 0), r = suoi.reduce((t, g) => t + g.rotte!, 0);
        previsto += p; reale += r;
        if (r > 0) (proveDs.get(d) ?? proveDs.set(d, []).get(d)!).push({ settimana: s, previsto: Math.round(p * 10) / 10, reale: r });
      }
      if (completa && reale > 0) prove.push({ settimana: s, previsto: Math.round(previsto * 10) / 10, reale });
    }
    return { metodo: id, settimane: prove.length, errore: erroreMedio(prove), prove, perDs: Object.fromEntries([...proveDs].map(([d, xs]) => [d, erroreMedio(xs)])), proveDs: Object.fromEntries(proveDs) };
  });
}

/** Il metodo che ha sbagliato meno sul totale; a parità (entro 0,1 punti) il più semplice, cioè il primo dell'elenco. */
export function scegliMetodo(esiti: EsitoMetodo[], minime = 6): EsitoMetodo | null {
  const validi = esiti.filter((e) => e.errore !== null && e.settimane >= minime);
  return validi.length ? validi.reduce((a, b) => (b.errore! < a.errore! - 0.1 ? b : a)) : null;
}

export type Affidabilita = "alta" | "media" | "bassa";
export const affidabilitaDi = (errore: number | null): Affidabilita | null => (errore === null ? null : errore <= SOGLIE_AFFIDABILITA.alta ? "alta" : errore <= SOGLIE_AFFIDABILITA.media ? "media" : "bassa");

/** Di quanto il vero si è scostato dal previsto nelle prove: 10° e 90° percentile di (reale ÷ previsto − 1). */
export function fascia(prove: ProvaSettimana[]): { basso: number; alto: number } | null {
  const s = prove.filter((p) => p.previsto > 0).map((p) => p.reale / p.previsto - 1).sort((a, b) => a - b);
  if (s.length < 6) return null;
  const q = (p: number) => { const i = (s.length - 1) * p, lo = Math.floor(i), hi = Math.ceil(i); return s[lo] + (s[hi] - s[lo]) * (i - lo); };
  return { basso: q(0.1), alto: q(0.9) };
}

// ───────────────────────── la previsione di oggi ─────────────────────────

export type PrevisioneSettimana = {
  domenica: string;
  /** rotte già fatte nei giorni chiusi (solo per la settimana in corso) */
  fatte: number;
  /** rotte previste nei giorni che mancano */
  previste: number | null;
  /** fatte + previste */
  totale: number | null;
  /** il forecast di Amazon per tutta la settimana, in uso oggi */
  forecast: number | null;
  /** intervallo del totale, dalla fascia delle prove applicata solo alla parte prevista */
  da: number | null; a: number | null;
  /** station senza forecast per i giorni da prevedere: restano fuori (non sono zero) */
  senzaForecast: string[];
};
export type Previsione = { orizzonte: Orizzonte; metodo: MetodoId | null;
  /** errore medio del metodo scelto su quello che si sta guardando: il totale, oppure la station sola (più alto) */
  errore: number | null; settimaneProvate: number; affidabilita: Affidabilita | null;
  /** errore del metodo scelto sul totale e station per station */
  erroreTotale: number | null; erroriDs: { ds: string; errore: number | null; settimane: number }[];
  esiti: EsitoMetodo[]; settimana: PrevisioneSettimana; giorni: Map<string, number> /* «DS|giorno» → rotte previste */ };

/**
 * La previsione di una settimana (quella in corso o la prossima) per le station chieste. Giorni chiusi con le rotte = fatti;
 * gli altri = forecast in uso × fattore del metodo scelto. Senza un metodo provato abbastanza si usa il forecast puro e
 * l'affidabilità resta vuota.
 */
export function prevedi(storico: GiornoStorico[], oggi: string, o: Orizzonte, ds: readonly string[], tutte: readonly string[]): Previsione {
  const domenica = o === "chiusura" ? inizioSettimana(oggi) : addGiorni(inizioSettimana(oggi), 7), sabato = addGiorni(domenica, 6);
  // il metodo si sceglie sempre sul totale di tutte le station (più dati, meno rumore) e vale per ognuna
  const esiti = backtest(storico.filter((g) => tutte.includes(g.ds)), o, oggi), scelto = scegliMetodo(esiti);
  const metodo: MetodoId = scelto?.metodo ?? "puro";
  const f = fattori(storico.filter((g) => tutte.includes(g.ds)), domenica, o, metodo);
  const giorni = new Map<string, number>(), senza = new Set<string>();
  // fin dove arriva il forecast di ogni station: un giorno dentro l'orizzonte senza righe è un giorno senza rotte (festivo), non un dato che manca
  const orizzonte = new Map<string, string>();
  for (const r of storico) if (r.uso != null && r.data > (orizzonte.get(r.ds) ?? "")) orizzonte.set(r.ds, r.data);
  let fatte = 0, previste = 0, forecast = 0, haForecast = false, haPrevisto = false;
  for (const d of ds) {
    for (let g = domenica; g <= sabato; g = addGiorni(g, 1)) {
      const x = storico.find((r) => r.ds === d && r.data === g);
      if (x?.uso != null) { forecast += x.uso; haForecast = true; }
      if (x && x.rotte !== null && x.fonte !== "oggi" && g < oggi) { fatte += x.rotte; continue; }
      if (x?.uso == null) { if (g > (orizzonte.get(d) ?? "")) senza.add(d); continue; }
      const p = x.uso * f(d, g);
      giorni.set(`${d}|${g}`, p); previste += p; haPrevisto = true;
    }
  }
  // una station sola: errore e fascia sono i suoi, non quelli del totale (dove gli scarti delle station si compensano)
  const prove = !scelto ? [] : ds.length === 1 ? scelto.proveDs[ds[0]] ?? [] : scelto.prove;
  const errore = scelto ? erroreMedio(prove) : null, fa = scelto ? fascia(prove) : null;
  const totale = haPrevisto || fatte > 0 ? fatte + previste : null;
  return {
    orizzonte: o, metodo: scelto ? metodo : null, errore, settimaneProvate: prove.length, affidabilita: affidabilitaDi(errore), esiti, giorni,
    erroreTotale: scelto?.errore ?? null, erroriDs: tutte.map((d) => ({ ds: d, errore: scelto?.perDs[d] ?? null, settimane: scelto?.proveDs[d]?.length ?? 0 })),
    settimana: { domenica, fatte, previste: haPrevisto ? Math.round(previste) : null, totale: totale === null ? null : Math.round(totale), forecast: haForecast ? Math.round(forecast) : null,
      da: totale !== null && fa && haPrevisto ? Math.round(fatte + previste * (1 + fa.basso)) : null, a: totale !== null && fa && haPrevisto ? Math.round(fatte + previste * (1 + fa.alto)) : null, senzaForecast: [...senza].sort() },
  };
}

// ───────────────────────── le serie da disegnare ─────────────────────────

export type PuntoGiorno = { data: string; forecast: number | null; rotte: number | null; previsione: number | null; provvisorio: boolean; /** station con il forecast ma senza le rotte in un giorno chiuso: restano fuori da tutte e due le colonne */ senza: string[] };
/** Le ultime `n` settimane compresa quella in corso, giorno per giorno, per le station chieste: mele con mele (stesse station). */
export function serieGiorni(storico: GiornoStorico[], oggi: string, ds: readonly string[], previste: Map<string, number>, n = 3): PuntoGiorno[] {
  const da = addGiorni(inizioSettimana(oggi), -7 * (n - 1)), a = addGiorni(inizioSettimana(oggi), 6), out: PuntoGiorno[] = [];
  const per = new Map(storico.filter((g) => ds.includes(g.ds) && g.data >= da && g.data <= a).map((g) => [`${g.ds}|${g.data}`, g]));
  for (let d = da; d <= a; d = addGiorni(d, 1)) {
    const xs = ds.map((s) => per.get(`${s}|${d}`)).filter((x): x is GiornoStorico => !!x);
    const con = xs.filter((x) => x.rotte !== null), chiuso = d < oggi;
    const usa = chiuso && con.length ? con : xs; // giorno chiuso: solo le station con le rotte, e il loro forecast
    const fc = usa.filter((x) => x.uso != null);
    const pr = ds.map((s) => previste.get(`${s}|${d}`)).filter((x): x is number => x != null);
    out.push({ data: d, forecast: fc.length ? Math.round(fc.reduce((t, x) => t + x.uso!, 0)) : null, rotte: con.length ? con.reduce((t, x) => t + x.rotte!, 0) : null,
      previsione: pr.length ? Math.round(pr.reduce((t, x) => t + x, 0)) : null, provvisorio: con.some((x) => x.fonte === "oggi"), senza: chiuso && con.length ? xs.filter((x) => x.rotte === null && x.uso).map((x) => x.ds) : [] });
  }
  return out;
}

export type PuntoSettimana = { domenica: string; forecast: number | null; rotte: number | null; /** ogni giorno con il forecast ha anche le rotte */ completa: boolean; previsione: number | null };
/** Una colonna per settimana dall'inizio dell'anno fino alla prossima: forecast in uso e rotte vere delle stesse station e giorni. */
export function serieSettimane(storico: GiornoStorico[], oggi: string, ds: readonly string[], inCorso: PrevisioneSettimana, prossima: PrevisioneSettimana): PuntoSettimana[] {
  const anno = oggi.slice(0, 4), questa = inizioSettimana(oggi), per = new Map<string, GiornoStorico[]>();
  for (const g of storico) { if (!ds.includes(g.ds)) continue; const k = inizioSettimana(g.data); (per.get(k) ?? per.set(k, []).get(k)!).push(g); }
  return [...per.keys()].sort().filter((s) => addGiorni(s, 6).slice(0, 4) >= anno && s <= prossima.domenica).map((s) => {
    if (s === questa) return { domenica: s, forecast: inCorso.forecast, rotte: inCorso.fatte || null, completa: false, previsione: inCorso.totale };
    if (s === prossima.domenica) return { domenica: s, forecast: prossima.forecast, rotte: null, completa: false, previsione: prossima.totale };
    const gg = per.get(s)!.filter((g) => g.uso != null), con = gg.filter((g) => g.rotte !== null);
    return { domenica: s, forecast: con.length ? Math.round(con.reduce((t, g) => t + g.uso!, 0)) : gg.length ? Math.round(gg.reduce((t, g) => t + g.uso!, 0)) : null, rotte: con.length ? con.reduce((t, g) => t + g.rotte!, 0) : null, completa: gg.length > 0 && con.length === gg.length, previsione: null };
  });
}

// ───────────────────────── guardare avanti: forecast, un anno fa, quanto mi aspetto ─────────────────────────
// Titolare 17/12/2026: «quanto ho di forecast? quanto ho fatto l'anno scorso? e quanto avevo di forecast l'anno scorso?»,
// anche dove il forecast non c'è ancora ma c'è lo storico. Risposte semplici, una riga per settimana.

/** La stessa settimana di un anno fa: 52 settimane prima, così i giorni della settimana coincidono. */
export const unAnnoFa = (data: string) => addGiorni(data, -364);

export type SettimanaAvanti = {
  domenica: string;
  /** forecast di Amazon in uso oggi; null = non c'è ancora */
  forecast: number | null;
  /** il forecast copre tutta la settimana per tutte le station chieste */
  forecastCompleto: boolean;
  /** rotte fatte nella stessa settimana di un anno fa */
  annoFaRotte: number | null;
  /** forecast che Amazon aveva dato per la stessa settimana di un anno fa (com'era la settimana prima) */
  annoFaForecast: number | null;
  /** rotte vere di quest'anno: solo nelle settimane già chiuse e complete */
  rotte: number | null;
  /** quanto mi aspetto di fare (solo dalla settimana in corso in avanti) */
  attese: number | null;
  /** da dove viene «attese»: il forecast (corretto come la settimana prossima) oppure lo storico (un anno fa × andamento) */
  da: "in corso" | "forecast" | "storico" | null;
};
export type Andamento = { /** rotte delle ultime settimane ÷ rotte delle stesse settimane di un anno fa */ fattore: number | null; settimane: number };

/** Somma di una settimana per le station chieste; `completa` = ogni station ha almeno un giorno e nessun giorno con il dato a metà. */
function settimana(per: Map<string, GiornoStorico>, domenica: string, ds: readonly string[], campo: "rotte" | "uso" | "prima") {
  let tot = 0, n = 0; const con = new Set<string>();
  for (const d of ds) for (let i = 0; i < 7; i++) {
    const g = per.get(`${d}|${addGiorni(domenica, i)}`), v = g ? (campo === "rotte" ? (g.fonte === "oggi" ? null : g.rotte) : g[campo]) : null;
    if (v != null) { tot += v; n++; con.add(d); }
  }
  return { valore: n ? tot : null, station: con.size };
}

/** Rotte di una settimana per le sole station che le hanno sia in quella settimana sia nella stessa di un anno fa (mele con mele). */
function coppia(per: Map<string, GiornoStorico>, domenica: string, ds: readonly string[]): { ora: number; prima: number } | null {
  let ora = 0, prima = 0, n = 0;
  for (const d of ds) {
    const a = settimana(per, domenica, [d], "rotte").valore, b = settimana(per, unAnnoFa(domenica), [d], "rotte").valore;
    if (a === null || b === null) continue; // station che un anno fa non c'era, o settimana non ancora nota: fuori da tutti e due i lati
    ora += a; prima += b; n++;
  }
  return n ? { ora, prima } : null;
}

/** Andamento di quest'anno: le ultime `n` settimane chiuse contro le stesse di un anno fa, a parità di station. */
export function andamento(storico: GiornoStorico[], oggi: string, ds: readonly string[], n = 8, fino = inizioSettimana(oggi)): Andamento {
  const per = new Map(storico.map((g) => [`${g.ds}|${g.data}`, g]));
  let ora = 0, prima = 0, k = 0;
  for (let i = 1; i <= n; i++) {
    const c = coppia(per, addGiorni(fino, -7 * i), ds);
    if (!c) continue;
    ora += c.ora; prima += c.prima; k++;
  }
  return { fattore: k >= 4 && prima > 0 ? ora / prima : null, settimane: k };
}

/**
 * La settimana in corso e le prossime `n`: forecast di Amazon, la stessa settimana di un anno fa (rotte fatte e forecast di
 * allora) e quanto mi aspetto. Dove il forecast copre tutta la settimana comanda il forecast (corretto come la settimana
 * prossima); dove non c'è ancora si usa lo storico: rotte di un anno fa × andamento di quest'anno. Senza l'uno né l'altro: vuoto.
 */
export function guardaAvanti(storico: GiornoStorico[], oggi: string, ds: readonly string[], inCorso: PrevisioneSettimana, prossima: PrevisioneSettimana, n = 10, indietro = 0): { settimane: SettimanaAvanti[]; andamento: Andamento } {
  const mio = storico.filter((g) => ds.includes(g.ds)), per = new Map(mio.map((g) => [`${g.ds}|${g.data}`, g]));
  const orizzonte = new Map<string, string>();
  for (const g of mio) if (g.uso != null && g.data > (orizzonte.get(g.ds) ?? "")) orizzonte.set(g.ds, g.data);
  const and = andamento(mio, oggi, ds), questa = inizioSettimana(oggi);
  const correzione = prossima.totale !== null && prossima.forecast ? prossima.totale / prossima.forecast : 1;
  const settimane: SettimanaAvanti[] = [];
  for (let i = -indietro; i <= n; i++) {
    const s = addGiorni(questa, 7 * i), sabato = addGiorni(s, 6);
    const fc = settimana(per, s, ds, "uso"), completo = ds.every((d) => (orizzonte.get(d) ?? "") >= sabato);
    const r1 = settimana(per, unAnnoFa(s), ds, "rotte"), f1 = settimana(per, unAnnoFa(s), ds, "prima");
    const annoFaRotte = r1.station === ds.length ? r1.valore : null;
    let attese: number | null = null, da: SettimanaAvanti["da"] = null;
    const vere = i < 0 ? settimana(per, s, ds, "rotte") : null;
    if (i < 0) { /* settimana passata: niente attese, ci sono le rotte vere */ }
    else if (i === 0) { attese = inCorso.totale; da = attese === null ? null : "in corso"; }
    else if (i === 1 && prossima.totale !== null && completo) { attese = prossima.totale; da = "forecast"; }
    else if (completo && fc.valore !== null) { attese = Math.round(fc.valore * correzione); da = "forecast"; }
    else if (annoFaRotte !== null && and.fattore !== null) { attese = Math.round(annoFaRotte * and.fattore); da = "storico"; }
    settimane.push({ domenica: s, forecast: fc.valore === null ? null : Math.round(fc.valore), forecastCompleto: completo && fc.valore !== null, annoFaRotte, annoFaForecast: f1.station === ds.length && f1.valore !== null ? Math.round(f1.valore) : null, rotte: vere && vere.station === ds.length ? vere.valore : null, attese, da });
  }
  return { settimane, andamento: and };
}

/**
 * Quanto ha sbagliato la stima «dallo storico» (un anno fa × andamento) se fatta `anticipo` settimane prima: si rifà su ogni
 * settimana chiusa di quest'anno con l'andamento che si conosceva allora. Errore medio assoluto in %, e quante settimane provate.
 */
export function provaStorico(storico: GiornoStorico[], oggi: string, ds: readonly string[], anticipo = 4, quante = 26): { errore: number | null; settimane: number } {
  const mio = storico.filter((g) => ds.includes(g.ds)), per = new Map(mio.map((g) => [`${g.ds}|${g.data}`, g])), questa = inizioSettimana(oggi), errori: number[] = [];
  for (let i = 1; i <= quante; i++) {
    const s = addGiorni(questa, -7 * i), c = coppia(per, s, ds), and = andamento(mio, oggi, ds, 8, addGiorni(s, -7 * (anticipo - 1)));
    if (!c || c.ora <= 0 || and.fattore === null) continue;
    errori.push(Math.abs(c.prima * and.fattore - c.ora) / c.ora * 100);
  }
  return { errore: media(errori), settimane: errori.length };
}
