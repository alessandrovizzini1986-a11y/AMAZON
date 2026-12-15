import { describe, it, expect } from 'vitest';
import { rotteDelGiorno, ultimoGiornoLetto, type RigaRegistro } from '@/lib/portale-sync/rotte-del-giorno';
import type { Categoria, RigaRotta } from '@/lib/portale-sync/rotte-vs-forecast';

// Dati inventati. Oggi = 15/12.
const IERI = '2026-12-14', OGGI = '2026-12-15';
const r = (data: string, stazione: string, tid: string, pacchi: number, tipo = 'Standard Parcel', partenza: string | null = null): RigaRotta => ({ data, stazione, transporter_id: tid, tipo_servizio: tipo, pacchi_consegnati: pacchi, partenza });
const reg = (stazione: string, periodo: string, esito = 'ok', ora = '13:05'): RigaRegistro => ({ stazione, periodo, esito, aggiornatoIl: `${periodo}T${ora}:00.000Z` });
const mappa = new Map<string, Categoria>([['Multi-Use', 'same'], ['MFN Pickup - Large Full Van', 'mfn'], ['Standard Parcel', 'next']]);
const DS = ['DER1', 'DLO2', 'DLZ2', 'DVN1'];

describe('ultimo giorno letto dal giro', () => {
  it('oggi se il giro è fatto, altrimenti ieri; gli errori non contano', () => {
    expect(ultimoGiornoLetto([reg('DER1', IERI), reg('DER1', OGGI), reg('DLO2', OGGI, 'ok', '13:09')])).toEqual({ data: OGGI, alle: `${OGGI}T13:09:00.000Z` });
    expect(ultimoGiornoLetto([reg('DER1', IERI), reg('DER1', OGGI, 'errore')])?.data).toBe(IERI);
    expect(ultimoGiornoLetto([reg('DER1', OGGI, 'errore')])).toBe(null);
    expect(ultimoGiornoLetto([])).toBe(null);
  });
});

describe('rotte del giorno per DS', () => {
  it('rotte di oggi assegnate (anche con 0 pacchi), tutti i tipi insieme, DLZ3 in DLZ2', () => {
    const x = rotteDelGiorno({ data: OGGI, ds: DS, definitive: [], mappa, soglia: 10, registro: [reg('DER1', OGGI), reg('DLZ2', OGGI), reg('DLZ3', OGGI), reg('DVN1', OGGI, 'vuoto')],
      live: [r(OGGI, 'DER1', 'A', 0), r(OGGI, 'DER1', 'B', 0), r(OGGI, 'DER1', '', 0), r(OGGI, 'DER1', 'C', 0, 'MFN Pickup - Large Full Van'), r(OGGI, 'DLZ2', 'D', 0), r(OGGI, 'DLZ3', 'E', 0), r(IERI, 'DER1', 'Z', 90)] });
    expect(x).toEqual({ provvisorie: true, ds: [{ ds: 'DER1', rotte: 3 }, { ds: 'DLO2', rotte: null }, { ds: 'DLZ2', rotte: 2 }, { ds: 'DVN1', rotte: 0 }] });
  });
  it('per ogni station del portale valgono le definitive, se ci sono: mai sommate alle provvisorie', () => {
    const x = rotteDelGiorno({ data: IERI, ds: DS, mappa, soglia: 10, registro: [reg('DER1', IERI), reg('DVN1', IERI), reg('DVN5', IERI)],
      definitive: [r(IERI, 'DER1', 'A', 80), r(IERI, 'DER1', 'B', 4), r(IERI, 'DVN5', 'C', 60)], live: [r(IERI, 'DER1', 'A', 20), r(IERI, 'DER1', 'B', 1), r(IERI, 'DVN1', 'D', 0)] });
    expect(x.provvisorie).toBe(true);
    expect(x.ds.find((d) => d.ds === 'DER1')?.rotte).toBe(1); // la rotta da 4 pacchi non è pagata
    expect(x.ds.find((d) => d.ds === 'DVN1')?.rotte).toBe(2); // definitiva di DVN5 + provvisoria di DVN1
  });
  it('una station in errore lascia la sua DS senza numero, non più bassa', () => {
    const x = rotteDelGiorno({ data: OGGI, ds: DS, definitive: [], mappa, registro: [reg('DVN1', OGGI), reg('DVN6', OGGI, 'errore')], live: [r(OGGI, 'DVN1', 'A', 0)] });
    expect(x.ds.find((d) => d.ds === 'DVN1')?.rotte).toBe(null);
  });
  it('un errore su una fonte non toglie una station già letta dall\'altra', () => {
    const x = rotteDelGiorno({ data: IERI, ds: ['DER1'], definitive: [], mappa, registro: [reg('DER1', IERI), reg('DER1', IERI, 'errore')], live: [r(IERI, 'DER1', 'A', 0)] });
    expect(x.ds).toEqual([{ ds: 'DER1', rotte: 1 }]);
  });
  it('fuori escono solo DS e numeri: niente driver, tipi o codici', () => {
    const x = rotteDelGiorno({ data: OGGI, ds: ['DER1'], definitive: [], mappa, registro: [reg('DER1', OGGI)], live: [r(OGGI, 'DER1', 'DRIVERSEGRETO', 0)] });
    expect(JSON.stringify(x)).not.toContain('DRIVERSEGRETO');
    expect(Object.keys(x.ds[0]).sort()).toEqual(['ds', 'rotte']);
  });
});
