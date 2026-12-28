import type { Backtest } from "./previsione";
import { quantile } from "./soglieRotte";
import { SOGLIE_AFFIDABILITA } from "./affidabilita";

/**
 * La scheda «Ci abbiamo preso?» di Rotte previste (titolare 28/12/2026: «un essere umano perché dovrebbe aprire questa pagina e
 * rimanerci?»). Tre domande: ci abbiamo preso, quanto entra di solito quando la stima dice X, in quali station si sbaglia.
 * Le differenze sono sempre fatturato meno previsto: più = è entrato più del previsto.
 */
export const SETTIMANE_VISTA = 12, SETTIMANE_FASCIA = 26, MINIMO_FASCIA = 8;

export type SettimanaConfronto = { settimana: string; previsto: number; fatturato: number; diff: number; /** fatturato − previsto, in % del previsto */ pct: number };
export type StationConfronto = { ds: string; previsto: number; fatturato: number; diff: number; pct: number; /** errore medio di una settimana, senza segno */ medio: number; /** in quante settimane è entrato più del previsto */ sopra: number; su: number };
export type Confronto = {
  settimane: SettimanaConfronto[]; previsto: number; fatturato: number; diff: number; pct: number; medio: number;
  giudizio: "si" | "quasi" | "no"; /** la settimana con l'errore più grande */ peggiore: SettimanaConfronto; station: StationConfronto[];
  /** quanto è entrato per ogni euro previsto, 8 settimane su 10; null = storia troppo corta */ fascia: { da: number; a: number; su: number } | null;
};

const somma = (xs: readonly Backtest[]) => ({ previsto: xs.reduce((a, x) => a + x.previsto, 0), fatturato: xs.reduce((a, x) => a + x.reale, 0) });
const conDiff = (x: { previsto: number; fatturato: number }) => ({ ...x, diff: x.fatturato - x.previsto, pct: x.previsto ? ((x.fatturato - x.previsto) / x.previsto) * 100 : 0 });
const mediaAss = (xs: readonly { pct: number }[]) => xs.reduce((a, x) => a + Math.abs(x.pct), 0) / xs.length;

/** `ds` = una station sola; null = tutte. Senza settimane chiuse non c'è niente da dire: null. */
export function confrontoSettimane(righe: readonly Backtest[], ds: string | null, n = SETTIMANE_VISTA): Confronto | null {
  const mie = ds ? righe.filter((x) => x.ds === ds) : righe, tutte = [...new Set(mie.map((x) => x.settimana))].sort();
  if (!tutte.length) return null;
  const di = (w: string): SettimanaConfronto => ({ settimana: w, ...conDiff(somma(mie.filter((x) => x.settimana === w))) });
  const vista = new Set(tutte.slice(-n)), settimane = [...vista].map(di), tot = conDiff(somma(mie.filter((x) => vista.has(x.settimana)))), medio = mediaAss(settimane);
  const rapporti = tutte.slice(-SETTIMANE_FASCIA).map(di).filter((x) => x.previsto > 0).map((x) => x.fatturato / x.previsto);
  const station = [...new Set(mie.map((x) => x.ds))].map((s): StationConfronto => {
    const xs = mie.filter((x) => x.ds === s && vista.has(x.settimana)), sett = xs.map((x) => conDiff(somma([x])));
    return { ds: s, ...conDiff(somma(xs)), medio: sett.length ? mediaAss(sett) : 0, sopra: sett.filter((x) => x.diff > 0).length, su: sett.length };
  }).filter((x) => x.su > 0).sort((a, b) => b.medio - a.medio || a.ds.localeCompare(b.ds));
  return {
    settimane, ...tot, medio, giudizio: medio <= SOGLIE_AFFIDABILITA.alta ? "si" : medio <= SOGLIE_AFFIDABILITA.media ? "quasi" : "no",
    peggiore: settimane.reduce((m, x) => (Math.abs(x.pct) > Math.abs(m.pct) ? x : m)), station,
    fascia: rapporti.length >= MINIMO_FASCIA ? { da: quantile(rapporti, 0.1)!, a: quantile(rapporti, 0.9)!, su: rapporti.length } : null,
  };
}

/** Da che parte sbaglia una station: si dice solo se succede almeno due volte su tre. */
export function versoStation(x: Pick<StationConfronto, "sopra" | "su">): string {
  if (x.sopra >= (x.su * 2) / 3) return `entra di più: ${x.sopra} volte su ${x.su}`;
  if (x.su - x.sopra >= (x.su * 2) / 3) return `entra di meno: ${x.su - x.sopra} volte su ${x.su}`;
  return "un po' di più, un po' di meno";
}
