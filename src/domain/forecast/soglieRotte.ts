// Soglie del semaforo «rotte contro forecast» (titolare 17/12/2026: «il colore del widget può essere un semaforo? con delle
// soglie se perdiamo più di x% di rotte da forecast… parti con le soglie calcolate dal sito»).
// L'idea: la x% non si sceglie a occhio, la dice lo storico. Per ogni station (e per il totale) si guarda di quanto le rotte
// effettive si sono scostate dal forecast in uso, giorno per giorno e settimana per settimana, nell'ultimo anno:
//   giallo = lo scostamento sotto il quale è finito il 30% dei giorni (peggio del solito),
//   rosso  = quello sotto il quale è finito il 10% dei giorni (tra i peggiori dell'anno).
// Così ogni station ha la sua misura: una che sta sempre a −8% non resta rossa tutto l'anno, una che sta a −1% non resta
// sempre verde. Stessa misura del widget: (rotte − forecast in uso) ÷ forecast in uso. Puro: niente database.
import { addGiorni, inizioSettimana } from "./settimane";
import type { GiornoStorico } from "./previsioneRotte";

/** Quanta parte dei giorni (o delle settimane) dello storico sta sotto la soglia. */
export const QUOTA_GIALLO = 0.3, QUOTA_ROSSO = 0.1;
/** Sotto questi numeri lo storico è troppo corto: la soglia manca (null), non si inventa. */
export const MIN_GIORNI = 30, MIN_SETTIMANE = 8;
/** Quanto indietro si guarda. */
export const GIORNI_STORICO = 365;
/** Un giorno con un forecast sotto questa parte del giorno tipico della station (domeniche, festivi) resta fuori: lì una rotta sola vale molti punti. */
export const QUOTA_GIORNO_PICCOLO = 0.25;

/** Scostamenti in % dal forecast (negativi = rotte perse). null = storico troppo corto. Gialla sotto `giallo`, rossa sotto `rosso`. */
export interface Soglia { giallo: number | null; rosso: number | null; /** giorni o settimane dello storico usati */ campione: number }
/** La soglia di tutte le rotte e, accanto, quella delle sole Next Day (titolare 21/12/2026); `next` null = lo storico non ha le rotte divise per tipo. */
export type SogliaConNext = Soglia & { next?: Soglia | null };
export interface SoglieRotte {
  /** primo e ultimo giorno dello storico usato */
  dal: string | null; al: string | null;
  /** per il numero di oggi: un giorno contro il suo forecast */
  giorno: { totale: SogliaConNext; ds: (SogliaConNext & { ds: string })[] };
  /** per il numero della settimana in corso: le settimane passate contate fino allo stesso giorno (`giorni` = quanti giorni, da domenica) */
  settimana: { giorni: number; totale: SogliaConNext; ds: (SogliaConNext & { ds: string })[] };
}

const pct = (rotte: number, forecast: number) => ((rotte - forecast) / forecast) * 100;
const arrotonda = (v: number) => Math.round(v * 10) / 10;

/** Il valore sotto il quale sta la parte `q` dei numeri (interpolato tra i due vicini). */
export function quantile(valori: number[], q: number): number | null {
  if (!valori.length) return null;
  const v = [...valori].sort((a, b) => a - b), i = (v.length - 1) * q, giu = Math.floor(i), su = Math.ceil(i);
  return v[giu] + (v[su] - v[giu]) * (i - giu);
}

/** Dagli scostamenti dello storico alle due soglie. Sopra il forecast non si è mai gialli: la soglia non supera lo zero. */
export function sogliaDa(scostamenti: number[], minimo: number): Soglia {
  if (scostamenti.length < minimo) return { giallo: null, rosso: null, campione: scostamenti.length };
  const giallo = Math.min(0, quantile(scostamenti, QUOTA_GIALLO)!), rosso = Math.min(giallo, quantile(scostamenti, QUOTA_ROSSO)!);
  return { giallo: arrotonda(giallo), rosso: arrotonda(rosso), campione: scostamenti.length };
}

export type Colore = "verde" | "giallo" | "rosso";
/** Il colore di uno scostamento: null se manca il numero o la soglia (mai verde al posto di un dato che manca). */
export function coloreDi(differenzaPct: number | null | undefined, s: Soglia | null | undefined): Colore | null {
  if (differenzaPct == null || !s || s.giallo === null || s.rosso === null) return null;
  return differenzaPct < s.rosso ? "rosso" : differenzaPct < s.giallo ? "giallo" : "verde";
}

const mediana = (v: number[]) => quantile(v, 0.5) ?? 0;
type Coppia = { rotte: number; forecast: number };

/**
 * Le soglie dallo storico delle rotte (`storicoRotte`): rotte effettive di ogni giorno chiuso (fattura, poi Harmony, poi giro;
 * mai le provvisorie di oggi) contro il forecast in uso dello stesso giorno. `finoAl` = ultimo giorno chiuso della settimana in
 * corso che il widget confronta (null = settimana appena cominciata: valgono le settimane intere).
 */
export function soglieRotte(storico: GiornoStorico[], oggi: string, ds: readonly string[], finoAl: string | null = null): SoglieRotte {
  const da = addGiorni(oggi, -GIORNI_STORICO), questa = inizioSettimana(oggi), delle = new Set(ds);
  // giorni chiusi con rotte e forecast: gli altri mancano, non sono zero
  const validi = storico.filter((g) => delle.has(g.ds) && g.data >= da && g.data < oggi && g.rotte !== null && g.fonte !== "oggi" && (g.uso ?? 0) > 0);
  const date = validi.map((g) => g.data).sort();

  // ── un giorno contro il suo forecast ──
  const perDs = new Map<string, GiornoStorico[]>(), perData = new Map<string, Coppia>();
  for (const g of validi) {
    (perDs.get(g.ds) ?? perDs.set(g.ds, []).get(g.ds)!).push(g);
    const t = perData.get(g.data) ?? { rotte: 0, forecast: 0 };
    t.rotte += g.rotte!; t.forecast += g.uso!;
    perData.set(g.data, t);
  }
  const senzaPiccoli = (xs: Coppia[]) => { const tipico = mediana(xs.map((x) => x.forecast)); return xs.filter((x) => x.forecast >= tipico * QUOTA_GIORNO_PICCOLO).map((x) => pct(x.rotte, x.forecast)); };
  const giorno = {
    totale: sogliaDa(senzaPiccoli([...perData.values()]), MIN_GIORNI),
    ds: ds.map((d) => ({ ds: d, ...sogliaDa(senzaPiccoli((perDs.get(d) ?? []).map((g) => ({ rotte: g.rotte!, forecast: g.uso! }))), MIN_GIORNI) })),
  };

  // ── la settimana fino allo stesso giorno: mele con mele con il numero «settimana» del widget ──
  const giorni = finoAl && finoAl >= questa && finoAl < oggi ? Math.round((Date.parse(finoAl) - Date.parse(questa)) / 86400000) + 1 : 7;
  // tutto lo storico di quei giorni, anche senza rotte: una settimana con un giorno di forecast senza rotte è monca e resta fuori
  const settimane = new Map<string, Map<string, { somma: Coppia; monca: boolean }>>();
  for (const g of storico) {
    if (!delle.has(g.ds) || g.data < da || (g.uso ?? 0) <= 0) continue;
    const dom = inizioSettimana(g.data);
    if (dom >= questa || dom < da || g.data > addGiorni(dom, giorni - 1)) continue;
    const m = settimane.get(dom) ?? settimane.set(dom, new Map()).get(dom)!, x = m.get(g.ds) ?? m.set(g.ds, { somma: { rotte: 0, forecast: 0 }, monca: false }).get(g.ds)!;
    if (g.rotte === null || g.fonte === "oggi") x.monca = true; else { x.somma.rotte += g.rotte; x.somma.forecast += g.uso!; }
  }
  const diDs = new Map<string, number[]>(), delTotale: number[] = [];
  for (const m of settimane.values()) {
    let tutte = true; const t = { rotte: 0, forecast: 0 };
    for (const [d, x] of m) {
      if (x.monca) { tutte = false; continue; }
      (diDs.get(d) ?? diDs.set(d, []).get(d)!).push(pct(x.somma.rotte, x.somma.forecast));
      t.rotte += x.somma.rotte; t.forecast += x.somma.forecast;
    }
    if (tutte && t.forecast > 0) delTotale.push(pct(t.rotte, t.forecast));
  }
  const settimana = { giorni, totale: sogliaDa(delTotale, MIN_SETTIMANE), ds: ds.map((d) => ({ ds: d, ...sogliaDa(diDs.get(d) ?? [], MIN_SETTIMANE) })) };

  return { dal: date[0] ?? null, al: date.at(-1) ?? null, giorno, settimana };
}

/**
 * Accanto a ogni soglia, quella ricalcolata sullo scostamento delle sole Next Day dal loro forecast (`delleNext` = `soglieRotte`
 * sullo storico delle sole next: `storicoDiTipo(storico, "next")`). Dove lo storico non ha il tipo di servizio (campione zero)
 * la soglia delle next è null: non si inventa. Le soglie di tutte le rotte non cambiano.
 */
export function conSoglieNext(tutte: SoglieRotte, delleNext: SoglieRotte | null): SoglieRotte {
  const solo = (s: Soglia | undefined): Soglia | null => (s && s.campione > 0 ? { giallo: s.giallo, rosso: s.rosso, campione: s.campione } : null);
  const blocco = <T extends { totale: SogliaConNext; ds: (SogliaConNext & { ds: string })[] }>(b: T, n: { totale: Soglia; ds: (Soglia & { ds: string })[] } | undefined): T =>
    ({ ...b, totale: { ...b.totale, next: solo(n?.totale) }, ds: b.ds.map((x) => ({ ...x, next: solo(n?.ds.find((y) => y.ds === x.ds)) })) });
  return { ...tutte, giorno: blocco(tutte.giorno, delleNext?.giorno), settimana: blocco(tutte.settimana, delleNext?.settimana) };
}
