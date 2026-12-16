import { describe, expect, it } from 'vitest';
import { classificaServizio, PEAK_2026, rotteDaFatture, rotteDaForecast, unisciFonti } from '@/lib/incentivi-peak';

describe('classificazione servizi (descrizioni reali fatt_2026)', () => {
  const casi: [string, string][] = [
    ['Standard Parcel - Block of 7 Hours 48 Minutes', 'ND'],
    ['Standard Parcel Away Team 60 - Block of 7 Hours 48 Minutes', 'ND'],
    ['Standard Parcel - Low Emission Vehicle (Medium) - Block of 7 Hours 48 Minutes', 'ND'],
    ['Nursery Route Level - 2 Block of 7 Hours 48 Minutes', 'ND'],
    ['ORDT Parcel - Block of 7 Hours 48 Minutes', 'ND'],
    ['Rescue - Block of 7 Hours 48 Minutes', 'ND'],
    ['MFN Pickup - Large Full Van - Block of 3 Hours 54 Minutes', 'ND'],
    ['Micro Oversize Parcels - Standard Van - Block of 3 Hours 54 Minutes', 'ND'],
    ['Cargo Electric Bicycle - Block of 3 Hours 54 Minutes', 'ND'],
    ['Sameday Parcel - Block of Hours 3', 'SD'],
    ['Multi-Use - Block of 3 Hours 30 Minutes', 'SD'],
    ['Training Day - Block of 7 Hours 48 Minutes', 'no'],
    ['AMZL Late Cancel - weekday', 'no'],
    ['DSP Bonus Coverage - weekend', 'no'],
    ['FuelAllowance', 'no'],
    ['OTR Services', 'no'],
    ['Incentivo stagionale', 'no'],
    ['Incentivi settimanali - DEI', 'no'],
  ];
  it.each(casi)('%s -> %s', (d, atteso) => {
    const c = classificaServizio(d);
    expect(c.idonea ? c.linea : 'no').toBe(atteso);
  });
  it('servizio nuovo non riconosciuto: segnalato, non contato', () => {
    const r = rotteDaFatture([{ ds: 'DLO4', data: '2026-11-02', descrizione: 'Ultra Fast Parcel - Block of 2 Hours', quantita: 3, numero: 'X' }]);
    expect(r.rotte).toEqual([]); expect(r.nonRiconosciute).toEqual(['Ultra Fast Parcel - Block of 2 Hours']);
  });
});

describe('dalle righe fattura alle rotte del giorno', () => {
  it('somma servizi, note di credito e segnala le fatture in revisione', () => {
    const r = rotteDaFatture([
      { ds: 'DLO4', data: '2026-11-02', descrizione: 'Standard Parcel - Block of 7 Hours 48 Minutes', quantita: 40, numero: 'A' },
      { ds: 'DLO4', data: '2026-11-02', descrizione: 'Nursery Route Level 1 - Block of 7 Hours 48 Minutes', quantita: 5, numero: 'A' },
      { ds: 'DLO4', data: '2026-11-02', descrizione: 'Credit Note for INV-IT3JDBF-0002600 Standard Parcel - Block of 7 Hours 48 Minutes', quantita: -2, numero: 'B' },
      { ds: 'DLO4', data: '2026-11-02', descrizione: 'Sameday Parcel - Block of 3 Hours', quantita: 4, numero: 'A', stato: 'FINANCE_TIER_TWO' },
      { ds: 'DLO4', data: '2026-11-02', descrizione: 'FuelAllowance', quantita: 5000, numero: 'A' },
    ]);
    expect(r.rotte.map(x => [x.linea, x.rotte])).toEqual([['ND', 43], ['SD', 4]]);
    expect(r.provvisorie).toHaveLength(1);
  });
});

describe('forecast e unione fonti', () => {
  const fc = rotteDaForecast([
    { ofd_date: '2026-11-30', station: 'DLO4', service_type_scheduling: 'Standard Parcel', routes_output: 60 },
    { ofd_date: '2026-11-30', station: 'DXX9', service_type_scheduling: 'Sameday Parcel', routes_output: 9 },
    { ofd_date: '2026-11-02', station: 'DLO4', service_type_scheduling: 'Standard Parcel', routes_output: 50 },
  ], PEAK_2026.stazioni);
  it('scarta stazioni fuori perimetro con avviso', () => {
    expect(fc.scartate).toEqual(['stazione DXX9']);
  });
  it('DLZ3 sta nel perimetro, con baseline 0 solo same day (titolare 16/12/2026)', () => {
    expect(PEAK_2026.stazioni).toContain('DLZ3');
    expect(PEAK_2026.baseline['DLZ3 ND']).toBeUndefined();
    expect(PEAK_2026.baseline['DLZ3 SD']).toBe(0);
  });
  it('fino al consuntivo vale solo la fattura, anche se manca la riga del giorno', () => {
    const fatt = [{ data: '2026-11-01', ds: 'DLO4', linea: 'ND' as const, rotte: 30, fonte: 'fattura' as const }];
    const u = unisciFonti(fatt, fc.rotte, '2026-11-07');
    expect(u.map(x => [x.data, x.fonte, x.rotte])).toEqual([['2026-11-01', 'fattura', 30], ['2026-11-30', 'forecast', 60]]);
  });
  it('dopo il consuntivo il portale batte il forecast', () => {
    const port = [{ data: '2026-11-30', ds: 'DLO4', linea: 'ND' as const, rotte: 58, fonte: 'portale' as const }];
    expect(unisciFonti(port, fc.rotte, '2026-11-07').find(x => x.data === '2026-11-30')!.fonte).toBe('portale');
  });
});

describe('decisioni del titolare (16/12/2026)', () => {
  it('«Modifiche - Ore Variabili» non è una rotta e non è un servizio sconosciuto', () => {
    const c = classificaServizio('Modifiche - Ore Variabili');
    expect(c.idonea).toBe(false);
    const r = rotteDaFatture([{ ds: 'DER1', data: '2026-11-02', descrizione: 'Modifiche - Ore Variabili', quantita: 3, numero: 'A' }]);
    expect(r.rotte).toEqual([]);
    expect(r.nonRiconosciute).toEqual([]);
  });
});
