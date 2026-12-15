import { describe, it, expect } from 'vitest';
import { confrontoSettimana, type RigaForecast, type RigaRotta } from '@/lib/portale-sync/rotte-vs-forecast';
import { rotteWidget } from '@/lib/portale-sync/rotte-widget';

// Dati inventati. Settimana Amazon 2026-W50: domenica 06/12 - sabato 12/12. "Oggi" = martedì 08/12.
const OGGI = '2026-12-08', IERI = '2026-12-07';
const r = (data: string, stazione: string, tid: string, pacchi = 50): RigaRotta => ({ data, stazione, transporter_id: tid, tipo_servizio: 'Standard Parcel', pacchi_consegnati: pacchi });
const fc = (data: string, stazione: string, next: number): RigaForecast => ({ data, stazione, next, same: 0, mfn: 0 });
const tante = (data: string, s: string, n: number, pacchi = 50) => Array.from({ length: n }, (_, i) => r(data, s, `T${i}`, pacchi));
const DS = ['DER1', 'DLO2', 'DLZ2', 'DVN1'];

describe('rotte contro forecast per il connettore', () => {
  const settimana = confrontoSettimana([...tante(IERI, 'DER1', 9), ...tante(IERI, 'DLO2', 22)], [fc(IERI, 'DER1', 10), fc(IERI, 'DLO2', 20), fc(IERI, 'DVN1', 5), fc(OGGI, 'DER1', 8), fc(OGGI, 'DLO2', 20), fc(OGGI, 'DVN1', 4)], OGGI,
    { coperti: new Set([`${IERI}|DER1`, `${IERI}|DLO2`]), live: [...tante(OGGI, 'DER1', 10, 0), ...tante(OGGI, 'DVN1', 3, 0)] });
  const registroOggi = [{ stazione: 'DER1', esito: 'ok' }, { stazione: 'DLZ3', esito: 'vuoto' }, { stazione: 'DVN1', esito: 'ok' }, { stazione: 'DVN6', esito: 'errore' }];
  const x = rotteWidget({ settimana, registroOggi, ds: DS, alle: `${OGGI}T13:05:00.000Z` });

  it('settimana: numero e % per DS, solo giorni scaricati; una DS senza giorni resta senza numero', () => {
    expect(x.settimana.finoAl).toBe(IERI);
    expect(x.settimana.ds[0]).toEqual({ ds: 'DER1', rotte: 9, forecast: 10, differenza: -1, differenzaPct: -10, giorni: 1, giorniMancanti: 0 });
    expect(x.settimana.ds[1]).toMatchObject({ rotte: 22, differenza: 2, differenzaPct: 10 });
    expect(x.settimana.ds[3]).toMatchObject({ rotte: null, differenza: null, differenzaPct: null, giorni: 0, giorniMancanti: 1 });
    expect(x.settimana.totale).toEqual({ rotte: 31, forecast: 30, differenza: 1, differenzaPct: 3.3 });
  });
  it('oggi: DS non letta o con una sua station in errore senza numero; il totale conta solo le DS lette', () => {
    expect(x.oggi?.ds.map((d) => d.rotte)).toEqual([10, null, 0, null]);
    expect(x.oggi?.ds[0]).toMatchObject({ forecast: 8, differenza: 2, differenzaPct: 25 });
    expect(x.oggi?.totale).toEqual({ rotte: 10, forecast: 8, differenza: 2, differenzaPct: 25 });
  });
  it('giro di oggi non fatto, o settimana appena cominciata: manca, non zero', () => {
    const y = rotteWidget({ settimana: confrontoSettimana([], [fc(OGGI, 'DER1', 8)], OGGI, { coperti: new Set() }), registroOggi: [], ds: DS, alle: null });
    expect(y.oggi).toBe(null);
    expect(y.settimana.totale).toEqual({ rotte: null, forecast: null, differenza: null, differenzaPct: null });
    expect(y.settimana.finoAl).toBe(null);
  });
  it('fuori escono solo DS, date e numeri', () => {
    expect(JSON.stringify(x)).not.toContain('T0');
    expect(Object.keys(x.oggi!.ds[0]).sort()).toEqual(['differenza', 'differenzaPct', 'ds', 'forecast', 'rotte']);
  });
});
