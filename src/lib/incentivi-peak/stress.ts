import { calcolaPeak } from './calcolo';
import type { CrGiorno, ParametriPeak, RigaCalcolo, RotteGiorno } from './tipi';

const somma = (r: RigaCalcolo[]) => {
  const p1 = r.reduce((s, x) => s + x.p1, 0), p2 = r.reduce((s, x) => s + x.p2, 0);
  return { p1: Math.round(p1), p2: Math.round(p2), totale: Math.round(p1 + p2) };
};

export interface Scenario { nome: string; descrizione: string; p1: number; p2: number; totale: number; delta: number; deltaPct: number }

/** Stress test standard (protocollo di Alessandro): driver, sensibilita' +-10%, scenari, controfattuale.
 *  `filtro` limita il perimetro (es. solo settimane da forecast, o solo una DS). */
export function stressTest(rotte: RotteGiorno[], p: ParametriPeak, cr: CrGiorno[] = [], filtro: (r: RigaCalcolo) => boolean = () => true): Scenario[] {
  const calc = (rr: RotteGiorno[], pp: ParametriPeak, cc: CrGiorno[] = cr) => somma(calcolaPeak(rr, pp, cc).filter(filtro));
  const base = calc(rotte, p);
  const scala = (k: number) => rotte.map(r => ({ ...r, rotte: Math.round(r.rotte * k) }));
  // CR: il giorno con piu' rotte di ogni settimana/DS/linea sotto 100%
  const peggiore = new Map<string, RotteGiorno>();
  for (const r of rotte) {
    const d = new Date(r.data + 'T00:00:00Z'); const dom = new Date(d.getTime() - d.getUTCDay() * 864e5).toISOString().slice(0, 10);
    const k = `${dom}|${r.ds}|${r.linea}`; const c = peggiore.get(k);
    if (!c || r.rotte > c.rotte) peggiore.set(k, r);
  }
  const crUnGiorno: CrGiorno[] = [...cr, ...[...peggiore.values()].map(r => ({ data: r.data, ds: r.ds, linea: r.linea, cr100: false }))];
  const scen: [string, string, { p1: number; p2: number; totale: number }][] = [
    ['Base', 'Rotte e regole attuali, CR 100% dove manca il dato', base],
    ['Rotte -10%', 'Tutte le rotte giornaliere -10% (forecast troppo ottimista)', calc(scala(0.9), p)],
    ['Rotte +10%', 'Tutte le rotte giornaliere +10%', calc(scala(1.1), p)],
    ['Arrotondamento per difetto', 'Fattore arrotondato per difetto invece che per eccesso', calc(rotte, { ...p, arrotondamento: 'difetto' })],
    ['Fine P2 al 26/12', 'Come indica il portale invece del 24/12', calc(rotte, { ...p, p2: { ...p.p2, a: '2026-12-26' } })],
    ['Un giorno a settimana CR < 100%', 'Il giorno piu\' carico di ogni settimana con CR sotto 100% (importi ridotti P2, P1 perso quel giorno)', calc(rotte, p, crUnGiorno)],
    ['Senza P1 (controfattuale)', 'Se il P1 non ci fosse', { p1: 0, p2: base.p2, totale: base.p2 }],
    ['Senza P2 (controfattuale)', 'Se il P2 non ci fosse', { p1: base.p1, p2: 0, totale: base.p1 }],
  ];
  return scen.map(([nome, descrizione, v]) => ({ nome, descrizione, ...v, delta: v.totale - base.totale, deltaPct: base.totale ? Math.round(((v.totale - base.totale) / base.totale) * 1000) / 10 : 0 }));
}
