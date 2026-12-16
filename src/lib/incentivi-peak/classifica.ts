import type { Linea, RotteGiorno } from './tipi';

export type Classificazione =
  | { idonea: true; linea: Linea; servizio: string }
  | { idonea: false; motivo: string };

// Ordine importante: prima le esclusioni esplicite.
const ESCLUSE: [RegExp, string][] = [
  [/^training/i, 'Training: escluso (FAQ)'],
  [/late cancel/i, 'Late Cancel: escluso (FAQ)'],
  [/bonus coverage/i, 'Bonus Coverage: escluso (FAQ)'],
  [/fuel\s*allowance/i, 'Carburante'],
  [/^otr/i, 'OTR: escluso (FAQ)'],
  [/incentiv/i, 'Incentivo, non e\' una rotta'],
  // correzione delle ore di una rotta gia' contata, non una rotta (titolare 16/12/2026)
  [/^modifiche\s*-\s*ore variabili/i, 'Modifiche - Ore Variabili: correzione, non una rotta'],
];
const SD: [RegExp, string][] = [[/^sameday parcel/i, 'Sameday Parcel'], [/^multi-use/i, 'Multi-Use']];
const ND: [RegExp, string][] = [
  [/^standard parcel/i, 'Standard Parcel'], // tutte le varianti, Away Team e LEV compresi
  [/^nursery route/i, 'Nursery'],
  [/^ordt/i, 'ORDT'],
  [/^rescue/i, 'Rescue'],
  [/^mfn pickup/i, 'MFN Pickup'],
  [/^micro oversize/i, 'Micro Oversize'],
  [/^cargo electric bicycle/i, 'Cargo Electric Bicycle'],
  [/away team/i, 'Away Team'],
];

/** Descrizione riga fattura (o service type del forecast/portale) -> rotta idonea Peak e linea. */
export function classificaServizio(descrizione: string): Classificazione {
  const d = descrizione.trim().replace(/^credit note for inv-\S+\s*[-:]?\s*/i, '');
  for (const [re, motivo] of ESCLUSE) if (re.test(d)) return { idonea: false, motivo };
  for (const [re, s] of SD) if (re.test(d)) return { idonea: true, linea: 'SD', servizio: s };
  for (const [re, s] of ND) if (re.test(d)) return { idonea: true, linea: 'ND', servizio: s };
  return { idonea: false, motivo: 'Servizio non riconosciuto: da classificare' };
}

export interface RigaFatturaServizio {
  ds: string; data: string; descrizione: string; quantita: number; numero: string;
  /** stato portale della fattura; "in revisione" (FINANCE_TIER_TWO / PENDING_AMZL_ACTION) = provvisoria */
  stato?: string | null;
}

export const statoProvvisorio = (s?: string | null) => !!s && /revision|tier_two|tier two|pending_amzl/i.test(s);

/** Righe delle fatture settimanali -> rotte idonee per giorno, DS e linea.
 *  Le note di credito (quantita' negative) si sommano. Le fatture in revisione si usano ma vengono segnalate. */
export function rotteDaFatture(righe: RigaFatturaServizio[]): {
  rotte: RotteGiorno[]; nonRiconosciute: string[]; provvisorie: { ds: string; data: string; numero: string }[];
} {
  const acc = new Map<string, RotteGiorno>();
  const non = new Set<string>();
  const prov = new Map<string, { ds: string; data: string; numero: string }>();
  for (const r of righe) {
    const c = classificaServizio(r.descrizione);
    if (!c.idonea) { if (c.motivo.startsWith('Servizio non riconosciuto')) non.add(r.descrizione); continue; }
    const k = `${r.data}|${r.ds}|${c.linea}`;
    const cur = acc.get(k) ?? { data: r.data, ds: r.ds, linea: c.linea, rotte: 0, fonte: 'fattura' as const };
    cur.rotte += r.quantita;
    acc.set(k, cur);
    if (statoProvvisorio(r.stato)) prov.set(`${r.ds}|${r.data}|${r.numero}`, { ds: r.ds, data: r.data, numero: r.numero });
  }
  return {
    rotte: [...acc.values()].filter(x => x.rotte !== 0).sort((a, b) => (a.data + a.ds + a.linea).localeCompare(b.data + b.ds + b.linea)),
    nonRiconosciute: [...non].sort(),
    provvisorie: [...prov.values()],
  };
}

/** Righe forecast Amazon (PROF_<wk>_next / _same: ofd_date, station, cycle, service_type_scheduling, routes_output). */
export interface RigaForecast { ofd_date: string; station: string; cycle?: string; service_type_scheduling: string; routes_output: number }

export function rotteDaForecast(righe: RigaForecast[], stazioni: string[]): { rotte: RotteGiorno[]; scartate: string[] } {
  const acc = new Map<string, RotteGiorno>();
  const scartate = new Set<string>();
  for (const r of righe) {
    if (!stazioni.includes(r.station)) { scartate.add(`stazione ${r.station}`); continue; }
    const c = classificaServizio(r.service_type_scheduling);
    if (!c.idonea) { scartate.add(`servizio ${r.service_type_scheduling}`); continue; }
    const data = r.ofd_date.slice(0, 10);
    const k = `${data}|${r.station}|${c.linea}`;
    const cur = acc.get(k) ?? { data, ds: r.station, linea: c.linea, rotte: 0, fonte: 'forecast' as const };
    cur.rotte += Number(r.routes_output) || 0;
    acc.set(k, cur);
  }
  return { rotte: [...acc.values()], scartate: [...scartate].sort() };
}

const PRIORITA: Record<string, number> = { fattura: 4, portale: 3, manuale: 2, forecast: 1 };

/** Unisce consuntivo e forecast.
 *  - Fino a `consuntivoFinoA` (compreso) valgono SOLO i dati consuntivi (fattura > portale > manuale): un giorno senza
 *    righe in fattura vale 0, non viene riempito dal forecast.
 *  - Dopo quella data vale il consuntivo se c'e' (es. rotte del portale dei giorni non ancora fatturati), altrimenti il forecast.
 *  `consuntivoFinoA` = ultimo giorno coperto da fatture settimanali complete (lo calcola il sito dal registro fatture). */
export function unisciFonti(consuntivo: RotteGiorno[], forecast: RotteGiorno[], consuntivoFinoA: string | null): RotteGiorno[] {
  const best = new Map<string, RotteGiorno>();
  const metti = (r: RotteGiorno) => {
    const k = `${r.data}|${r.ds}|${r.linea}`;
    const cur = best.get(k);
    if (!cur || PRIORITA[r.fonte] > PRIORITA[cur.fonte]) best.set(k, { ...r });
  };
  consuntivo.forEach(metti);
  forecast.filter(r => consuntivoFinoA === null || r.data > consuntivoFinoA).forEach(metti);
  return [...best.values()].sort((a, b) => (a.data + a.ds + a.linea).localeCompare(b.data + b.ds + b.linea));
}
