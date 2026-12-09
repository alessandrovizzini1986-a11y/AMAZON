// Calcolo del costo per pacco. Tutto lavora a grana GIORNO e poi aggrega al periodo scelto:
// cosi' mese di calendario, settimana ISO e settimana Amazon danno totali coerenti tra loro.
import { chiavePeriodo, giorniTra, intervalloPeriodo, TipoPeriodo } from './periods';

export interface VolumeStazioneGiorno { data: string; stazione: string; spediti: number; consegnati: number; dnr: number; rotte: number; rts: number }
export interface VolumeDriverGiorno { data: string; stazione: string; transporterId: string; spediti: number; consegnati: number; dnr: number }

/** Una voce di costo o di ricavo gia' presente nel sito (payroll, noleggi, carburante, fatture Amazon...).
 *  - da/a: competenza (es. tutto il mese per uno stipendio, un giorno per un rifornimento)
 *  - stazione null = costo di struttura DSP, ripartito sulle stazioni in base ai pacchi
 *  - transporterId valorizzato = costo diretto di un driver (lo si ottiene dalla tabella di collegamento driver) */
export interface Voce { categoria: string; da: string; a: string; importo: number; stazione?: string | null; transporterId?: string | null }

export type Denominatore = 'spediti' | 'consegnati';
export const NON_ALLOCATO = 'NON_ALLOCATO';

type Quote = Map<string, number>; // chiave `${data}|${stazione}|${transporterId ?? ''}` -> euro
const k = (d: string, s: string, t = '') => `${d}|${s}|${t}`;

/** Ripartisce l'importo di una voce sui giorni della sua competenza, in proporzione ai pacchi spediti
 *  dell'ambito della voce (driver, stazione o intero DSP). Se nell'ambito non ci sono pacchi, ripartisce
 *  in parti uguali sui giorni e la segnala con stazione NON_ALLOCATO (o la stazione della voce). Il totale e' sempre conservato. */
export function allocaVoce(v: Voce, st: VolumeStazioneGiorno[], dr: VolumeDriverGiorno[]): Quote {
  const giorni = new Set(giorniTra(v.da, v.a));
  const pesi: [string, number][] = [];
  if (v.transporterId) {
    for (const r of dr) if (r.transporterId === v.transporterId && giorni.has(r.data) && r.spediti > 0) pesi.push([k(r.data, r.stazione, r.transporterId), r.spediti]);
  } else {
    for (const r of st) if (giorni.has(r.data) && (!v.stazione || r.stazione === v.stazione) && r.spediti > 0) pesi.push([k(r.data, r.stazione), r.spediti]);
  }
  const out: Quote = new Map();
  const tot = pesi.reduce((a, [, p]) => a + p, 0);
  if (tot > 0) { for (const [key, p] of pesi) out.set(key, (out.get(key) ?? 0) + v.importo * p / tot); return out; }
  const s = v.stazione ?? NON_ALLOCATO; const g = [...giorni];
  for (const d of g) out.set(k(d, s, v.transporterId ?? ''), v.importo / g.length);
  return out;
}

export interface RigaCpp {
  periodo: string; da: string; a: string; stazione: string; completo: boolean;
  spediti: number; consegnati: number; rotte: number; dnr: number;
  costo: number; ricavo: number; costoPerCategoria: Record<string, number>;
  cppSpediti: number | null; cppConsegnati: number | null; ricavoPerPacco: number | null; marginePerPacco: number | null; pacchiPerRotta: number | null;
}

/** Costo (e ricavo) per pacco per stazione e periodo, piu' una riga TOTALE per periodo.
 *  copertura = giorni per cui ci sono dati portale: un periodo e' "completo" solo se tutti i suoi giorni sono coperti. */
export function costoPerPaccoStazione(p: { volumi: VolumeStazioneGiorno[]; volumiDriver?: VolumeDriverGiorno[]; costi: Voce[]; ricavi?: Voce[]; tipo: TipoPeriodo; copertura: { da: string; a: string } }): RigaCpp[] {
  const dr = p.volumiDriver ?? [];
  const acc = new Map<string, RigaCpp>();
  const riga = (periodo: string, stazione: string) => {
    const key = `${periodo}|${stazione}`; let r = acc.get(key);
    if (!r) { const { da, a } = intervalloPeriodo(periodo, p.tipo); r = { periodo, da, a, stazione, completo: da >= p.copertura.da && a <= p.copertura.a, spediti: 0, consegnati: 0, rotte: 0, dnr: 0, costo: 0, ricavo: 0, costoPerCategoria: {}, cppSpediti: null, cppConsegnati: null, ricavoPerPacco: null, marginePerPacco: null, pacchiPerRotta: null }; acc.set(key, r); }
    return r;
  };
  for (const v of p.volumi) for (const s of [v.stazione, 'TOTALE']) {
    const r = riga(chiavePeriodo(v.data, p.tipo), s); r.spediti += v.spediti; r.consegnati += v.consegnati; r.rotte += v.rotte; r.dnr += v.dnr;
  }
  const somma = (voci: Voce[], campo: 'costo' | 'ricavo') => {
    for (const v of voci) for (const [key, eur] of allocaVoce(v, p.volumi, dr)) {
      const [d, s] = key.split('|');
      for (const st of [s, 'TOTALE']) { const r = riga(chiavePeriodo(d, p.tipo), st); r[campo] += eur; if (campo === 'costo') r.costoPerCategoria[v.categoria] = (r.costoPerCategoria[v.categoria] ?? 0) + eur; }
    }
  };
  somma(p.costi, 'costo'); somma(p.ricavi ?? [], 'ricavo');
  const div = (a: number, b: number) => (b > 0 ? a / b : null);
  for (const r of acc.values()) {
    r.cppSpediti = div(r.costo, r.spediti); r.cppConsegnati = div(r.costo, r.consegnati);
    r.ricavoPerPacco = p.ricavi ? div(r.ricavo, r.spediti) : null;
    r.marginePerPacco = r.ricavoPerPacco !== null && r.cppSpediti !== null ? r.ricavoPerPacco - r.cppSpediti : null;
    r.pacchiPerRotta = div(r.spediti, r.rotte);
  }
  return [...acc.values()].sort((a, b) => a.periodo.localeCompare(b.periodo) || (a.stazione === 'TOTALE' ? 1 : b.stazione === 'TOTALE' ? -1 : a.stazione.localeCompare(b.stazione)));
}

export interface RigaCppDriver { periodo: string; transporterId: string; stazioni: string[]; spediti: number; consegnati: number; dnr: number; costoDiretto: number; quotaStruttura: number; cppDiretto: number | null; cppPieno: number | null; dnrPerMille: number | null }

/** Costo per pacco per driver: costi diretti del driver (voci con transporterId) + quota dei costi di stazione/DSP
 *  ripartita in base ai pacchi spediti dal driver in quella stazione e in quel giorno. */
export function costoPerPaccoDriver(p: { volumi: VolumeStazioneGiorno[]; volumiDriver: VolumeDriverGiorno[]; costi: Voce[]; tipo: TipoPeriodo }): RigaCppDriver[] {
  const acc = new Map<string, RigaCppDriver & { _st: Set<string> }>();
  const riga = (periodo: string, t: string) => { const key = `${periodo}|${t}`; let r = acc.get(key); if (!r) { r = { periodo, transporterId: t, stazioni: [], _st: new Set(), spediti: 0, consegnati: 0, dnr: 0, costoDiretto: 0, quotaStruttura: 0, cppDiretto: null, cppPieno: null, dnrPerMille: null }; acc.set(key, r); } return r; };
  for (const v of p.volumiDriver) { const r = riga(chiavePeriodo(v.data, p.tipo), v.transporterId); r.spediti += v.spediti; r.consegnati += v.consegnati; r.dnr += v.dnr; r._st.add(v.stazione); }
  // pacchi driver per giorno+stazione, per ripartire i costi non diretti
  const perGS = new Map<string, VolumeDriverGiorno[]>();
  for (const v of p.volumiDriver) { const key = `${v.data}|${v.stazione}`; (perGS.get(key) ?? perGS.set(key, []).get(key)!).push(v); }
  for (const voce of p.costi) for (const [key, eur] of allocaVoce(voce, p.volumi, p.volumiDriver)) {
    const [d, s, t] = key.split('|');
    if (t) { riga(chiavePeriodo(d, p.tipo), t).costoDiretto += eur; continue; }
    const dl = perGS.get(`${d}|${s}`) ?? []; const tot = dl.reduce((a, x) => a + x.spediti, 0);
    if (tot > 0) for (const x of dl) riga(chiavePeriodo(d, p.tipo), x.transporterId).quotaStruttura += eur * x.spediti / tot;
  }
  return [...acc.values()].map(({ _st, ...r }) => ({ ...r, stazioni: [..._st].sort(), cppDiretto: r.spediti > 0 ? r.costoDiretto / r.spediti : null, cppPieno: r.spediti > 0 ? (r.costoDiretto + r.quotaStruttura) / r.spediti : null, dnrPerMille: r.consegnati > 0 ? r.dnr / r.consegnati * 1000 : null }))
    .sort((a, b) => a.periodo.localeCompare(b.periodo) || a.transporterId.localeCompare(b.transporterId));
}

/** Sensibilita' (stress test): variazione % del costo per pacco se costi o pacchi cambiano di +-x%. */
export function sensibilita(costo: number, pacchi: number, delta = 0.1) {
  const base = costo / pacchi;
  return {
    base,
    costiPiu: (costo * (1 + delta)) / pacchi / base - 1,
    costiMeno: (costo * (1 - delta)) / pacchi / base - 1,
    pacchiPiu: costo / (pacchi * (1 + delta)) / base - 1,
    pacchiMeno: costo / (pacchi * (1 - delta)) / base - 1,
  };
}
