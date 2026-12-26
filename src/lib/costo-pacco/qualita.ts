// Controlli di qualita' sui dati importati (da mostrare nella pagina "Qualita' dati" e nel report di import).
import { giorniTra } from './periods';
import type { VolumeDriverGiorno, VolumeStazioneGiorno } from './calcolo';

const numero = (x: number) => Math.round(x).toLocaleString('it-IT', { useGrouping: 'always' } as Intl.NumberFormatOptions);

export type Gravita = 'errore' | 'avviso' | 'info';
export interface Anomalia { codice: string; gravita: Gravita; stazione?: string; data?: string; dettaglio: string; valore?: number }

export function controlliQualita(p: { volumi: VolumeStazioneGiorno[]; volumiDriver?: VolumeDriverGiorno[]; periodo: { da: string; a: string }; sogliaScartoDriver?: number; sogliaPacchiRotta?: number; driverCollegati?: Set<string> }): Anomalia[] {
  const out: Anomalia[] = [];
  const soglia = p.sogliaScartoDriver ?? 0.02, sogliaPR = p.sogliaPacchiRotta ?? 0.4;
  const stazioni = [...new Set(p.volumi.map(v => v.stazione))].sort();
  const per = new Map(p.volumi.map(v => [`${v.data}|${v.stazione}`, v]));
  const giorniConDati = new Set(p.volumi.filter(v => v.spediti > 0).map(v => v.data));

  for (const v of p.volumi) {
    if (v.consegnati > v.spediti) out.push({ codice: 'CONSEGNATI_GT_SPEDITI', gravita: 'errore', stazione: v.stazione, data: v.data, dettaglio: `${numero(v.consegnati)} pacchi consegnati, ma affidati solo ${numero(v.spediti)}` });
    if (v.spediti > 0 && v.rotte === 0) out.push({ codice: 'PACCHI_SENZA_ROTTE', gravita: 'avviso', stazione: v.stazione, data: v.data, dettaglio: `${numero(v.spediti)} pacchi e nessuna rotta completata` });
  }
  // giorni mancanti: il DSP ha lavorato (altre stazioni hanno pacchi) ma la stazione non ha righe
  for (const s of stazioni) {
    const attivi = p.volumi.filter(v => v.stazione === s && v.spediti > 0).map(v => v.data).sort();
    if (!attivi.length) continue;
    for (const d of giorniTra(attivi[0] > p.periodo.da ? attivi[0] : p.periodo.da, p.periodo.a))
      if (giorniConDati.has(d) && !per.get(`${d}|${s}`)) out.push({ codice: 'GIORNO_MANCANTE', gravita: 'avviso', stazione: s, data: d, dettaglio: 'quel giorno abbiamo lavorato, ma per questa station non c\'è nessun dato' });
  }
  // pacchi per rotta fuori norma rispetto alla mediana della stazione
  for (const s of stazioni) {
    const pr = p.volumi.filter(v => v.stazione === s && v.rotte > 0 && v.spediti > 0).map(v => ({ v, x: v.spediti / v.rotte }));
    if (pr.length < 5) continue;
    const med = [...pr.map(z => z.x)].sort((a, b) => a - b)[Math.floor(pr.length / 2)];
    for (const { v, x } of pr) if (Math.abs(x / med - 1) > sogliaPR) out.push({ codice: 'PACCHI_ROTTA_ANOMALI', gravita: 'info', stazione: s, data: v.data, dettaglio: `${numero(x)} pacchi a rotta: di solito sono ${numero(med)}`, valore: x });
  }
  if (p.volumiDriver?.length) {
    const sum = new Map<string, number>();
    for (const d of p.volumiDriver) sum.set(`${d.data}|${d.stazione}`, (sum.get(`${d.data}|${d.stazione}`) ?? 0) + d.spediti);
    for (const v of p.volumi) {
      if (v.spediti === 0) continue; const sd = sum.get(`${v.data}|${v.stazione}`) ?? 0; const sc = sd / v.spediti - 1;
      if (Math.abs(sc) > soglia) out.push({ codice: 'DRIVER_NON_QUADRANO', gravita: 'avviso', stazione: v.stazione, data: v.data, dettaglio: `gli autisti sommati fanno ${numero(sd)}, la station ${numero(v.spediti)}`, valore: sc });
    }
    if (p.driverCollegati) {
      const nc = new Map<string, number>(); let tot = 0;
      for (const d of p.volumiDriver) { tot += d.spediti; if (!p.driverCollegati.has(d.transporterId)) nc.set(d.transporterId, (nc.get(d.transporterId) ?? 0) + d.spediti); }
      const pacchiNc = [...nc.values()].reduce((a, b) => a + b, 0);
      if (nc.size) out.push({ codice: 'DRIVER_NON_COLLEGATI', gravita: pacchiNc / tot > 0.05 ? 'avviso' : 'info', dettaglio: `${numero(nc.size)} autisti che il sito non riconosce, con il ${(pacchiNc / tot * 100).toLocaleString('it-IT', { maximumFractionDigits: 1 })}% dei pacchi`, valore: nc.size });
    }
  }
  return out;
}
