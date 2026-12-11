// Rotte che Amazon ci sta dando contro il forecast, nella settimana Amazon in corso (dom-sab), in numero e in %.
// Richiesta di Alessandro (11/12/2026): non interessa l'avanzamento delle consegne, interessa sapere se Amazon
// ci da' piu' o meno rotte del forecast. Una rotta conta se il driver ha consegnato PIU' DI 10 pacchi
// (cosi' si escludono rotte annullate, rescue minimi, ecc.).
// Fonti: rotte_giorno (giorni chiusi) + rotte_oggi (giro live, default 14:00) dal portale;
// forecast = ultimo file Amazon PROF_<wk>_next / _same (ofd_date, station, service_type_scheduling, routes_output).

import { settimanaAmazon, intervalloPeriodo, addGiorni } from '@/lib/costo-pacco/periods';

export const SOGLIA_PACCHI_DEFAULT = 10;

export interface RigaRotta { data: string; stazione: string; transporter_id: string; tipo_servizio: string; pacchi_consegnati: number }
export interface RigaForecast { data: string; stazione: string; tipo_servizio: string; rotte: number }

export interface Confronto { rotte: number; forecast: number; differenza: number; differenzaPct: number | null }
export interface GiornoConfronto extends Confronto { data: string; parziale: boolean; senzaDati: boolean }
export interface RotteVsForecast {
  settimana: string;          // settimana Amazon 'YYYY-Www'
  stazione: string;           // '*' = totale DSP
  giorni: GiornoConfronto[];  // da domenica a oggi
  settimanaFinoAOggi: Confronto; // il numero da guardare: % in piu' o in meno rispetto al forecast
  forecastSettimanaIntera: number;
  affidabile: boolean;        // false se un giorno passato con forecast non ha rotte sincronizzate
}

const confronto = (rotte: number, forecast: number): Confronto => ({
  rotte, forecast, differenza: rotte - forecast,
  differenzaPct: forecast ? Math.round(((rotte - forecast) / forecast) * 1000) / 10 : null,
});

/** Rotte per giorno e stazione = driver distinti con piu' di `soglia` pacchi consegnati (un driver su 2 rotte conta 1). */
export function rottePerGiorno(rotte: RigaRotta[], soglia = SOGLIA_PACCHI_DEFAULT): Map<string, number> {
  const pacchi = new Map<string, number>();
  for (const r of rotte) {
    if (!r.transporter_id) continue;
    const k = `${r.data}|${r.stazione}|${r.transporter_id}`;
    pacchi.set(k, (pacchi.get(k) ?? 0) + (r.pacchi_consegnati || 0));
  }
  const out = new Map<string, number>();
  for (const [k, p] of pacchi) if (p > soglia) { const ds = k.split('|').slice(0, 2).join('|'); out.set(ds, (out.get(ds) ?? 0) + 1); }
  return out;
}

/** `oggi` incluso come giorno parziale solo se `includiOggi` (cioe' il giro live di oggi e' gia' passato). */
export function rotteVsForecast(rotte: RigaRotta[], forecast: RigaForecast[], oggi: string, opz: { soglia?: number; includiOggi?: boolean } = {}): RotteVsForecast[] {
  const soglia = opz.soglia ?? SOGLIA_PACCHI_DEFAULT;
  const sett = settimanaAmazon(oggi).etichetta;
  const { da, a } = intervalloPeriodo(sett, 'settimana_amazon');
  const ultimo = opz.includiOggi ? oggi : addGiorni(oggi, -1);
  const fatte = rottePerGiorno(rotte.filter(r => r.data >= da && r.data <= ultimo), soglia);
  const fc = forecast.filter(f => f.data >= da && f.data <= a);
  const stazioni = [...new Set([...fc.map(f => f.stazione), ...[...fatte.keys()].map(k => k.split('|')[1])])].sort();

  const calcola = (nome: string, inStaz: (s: string) => boolean): RotteVsForecast => {
    const fAt = (d: string) => fc.filter(f => f.data === d && inStaz(f.stazione)).reduce((s, f) => s + f.rotte, 0);
    const rAt = (d: string) => [...fatte].filter(([k]) => k.startsWith(d + '|') && inStaz(k.split('|')[1])).reduce((s, [, n]) => s + n, 0);
    const giorni: GiornoConfronto[] = [];
    let forecastSettimanaIntera = 0;
    for (let d = da; d <= a; d = addGiorni(d, 1)) {
      forecastSettimanaIntera += fAt(d);
      if (d > ultimo) continue;
      const r = rAt(d), f = fAt(d);
      giorni.push({ data: d, ...confronto(r, f), parziale: d === oggi, senzaDati: f > 0 && r === 0 });
    }
    const tot = confronto(giorni.reduce((s, g) => s + g.rotte, 0), giorni.reduce((s, g) => s + g.forecast, 0));
    return { settimana: sett, stazione: nome, giorni, settimanaFinoAOggi: tot, forecastSettimanaIntera, affidabile: !giorni.some(g => g.senzaDati && !g.parziale) };
  };
  return [...stazioni.map(s => calcola(s, x => x === s)), calcola('*', () => true)];
}
