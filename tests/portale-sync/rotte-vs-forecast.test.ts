import { describe, it, expect } from 'vitest';
import { rotteVsForecast, rottePerGiorno, type RigaRotta, type RigaForecast } from '@/lib/portale-sync/rotte-vs-forecast';

// settimana Amazon 2026-W50 = dom 6/12 - sab 12/12; oggi giovedi 10/12
const OGGI = '2026-12-10';
const r = (data: string, stazione: string, tid: string, pacchi: number): RigaRotta => ({ data, stazione, transporter_id: tid, tipo_servizio: 'Standard Parcel', pacchi_consegnati: pacchi });
const fc = (data: string, stazione: string, rotte: number): RigaForecast => ({ data, stazione, tipo_servizio: 'Standard Parcel', rotte });
const giorni = ['2026-12-06', '2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12'];

describe('rottePerGiorno', () => {
  it('conta driver con PIU\' di 10 pacchi, una volta sola', () => {
    const m = rottePerGiorno([r(OGGI, 'DER1', 'A', 11), r(OGGI, 'DER1', 'B', 10), r(OGGI, 'DER1', 'C', 6), r(OGGI, 'DER1', 'C', 6), r(OGGI, 'DER1', '', 50)]);
    expect(m.get(`${OGGI}|DER1`)).toBe(2); // A (11) e C (6+6); B esattamente 10 -> no; senza transporter -> no
  });
});

describe('rotteVsForecast', () => {
  const forecast = [...giorni.map(d => fc(d, 'DER1', 10)), ...giorni.map(d => fc(d, 'DLO2', 20))];
  const tante = (d: string, s: string, n: number) => Array.from({ length: n }, (_, i) => r(d, s, `${s}${i}`, 100));
  const rotte = [
    ...tante('2026-12-06', 'DER1', 10), ...tante('2026-12-07', 'DER1', 9), ...tante('2026-12-08', 'DER1', 11), ...tante('2026-12-09', 'DER1', 8),
    ...tante('2026-12-06', 'DLO2', 22), ...tante('2026-12-07', 'DLO2', 22), ...tante('2026-12-08', 'DLO2', 22), ...tante('2026-12-09', 'DLO2', 22),
    ...tante(OGGI, 'DER1', 7), // live delle 14:00
    ...tante('2026-12-05', 'DER1', 50), // settimana precedente: ignorata
  ];

  it('senza oggi: settimana fino a ieri', () => {
    const [der1, dlo2, tot] = rotteVsForecast(rotte, forecast, OGGI);
    expect(der1.settimana).toBe('2026-W50');
    expect(der1.settimanaFinoAOggi).toEqual({ rotte: 38, forecast: 40, differenza: -2, differenzaPct: -5 });
    expect(dlo2.settimanaFinoAOggi).toEqual({ rotte: 88, forecast: 80, differenza: 8, differenzaPct: 10 });
    expect(tot.stazione).toBe('*');
    expect(tot.settimanaFinoAOggi).toEqual({ rotte: 126, forecast: 120, differenza: 6, differenzaPct: 5 });
    expect(der1.forecastSettimanaIntera).toBe(70);
    expect(der1.giorni.map(g => g.differenzaPct)).toEqual([0, -10, 10, -20]);
    expect(der1.affidabile).toBe(true);
  });

  it('con il live di oggi (parziale)', () => {
    const [der1] = rotteVsForecast(rotte, forecast, OGGI, { includiOggi: true });
    const oggi = der1.giorni[der1.giorni.length - 1];
    expect(oggi).toMatchObject({ data: OGGI, rotte: 7, forecast: 10, parziale: true });
    expect(der1.settimanaFinoAOggi.rotte).toBe(45);
  });

  it('giorno passato senza rotte sincronizzate -> non affidabile', () => {
    const [der1] = rotteVsForecast(rotte.filter(x => x.data !== '2026-12-07'), forecast, OGGI);
    expect(der1.affidabile).toBe(false);
    expect(der1.giorni[1].senzaDati).toBe(true);
  });
});
