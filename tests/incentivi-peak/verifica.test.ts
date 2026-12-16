import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { avvisi, calcolaPeak, FatturaIncentivo, PEAK_2026, recap, RotteGiorno, verifica } from '@/lib/incentivi-peak';

const rotte: RotteGiorno[] = JSON.parse(fs.readFileSync(new URL('./fixtures/rotte_giornaliere_wk41-44.json', import.meta.url), 'utf8')).righe.map((r: any) => ({ ...r, fonte: 'fattura' }));
const fatture: FatturaIncentivo[] = JSON.parse(fs.readFileSync(new URL('./fixtures/fatture_incentivo_wk41-43.json', import.meta.url), 'utf8')).fatture;
const calc = calcolaPeak(rotte, PEAK_2026);
const OGGI = '2026-11-09';
const v = verifica(calc, fatture, PEAK_2026, { oggi: OGGI });
const riga = (s: string, ds: string) => v.find(r => r.settimana === s && r.ds === ds)!;

describe('pagato vs calcolato (fatture reali)', () => {
  it('wk41: tutte OK, delta totale +3 €', () => {
    const w = v.filter(r => r.settimana === '2026-W41' && r.pagato !== null);
    expect(w.every(r => r.esito === 'OK')).toBe(true);
    expect(w.reduce((s, r) => s + r.delta!, 0)).toBe(3);
  });
  it('wk42: P1 e P2 in fatture separate si sommano (DER1 0002606 + 0002636)', () => {
    const r = riga('2026-W42', 'DER1');
    expect(r.fatture).toEqual(['INV-IT3JDBF-0002606', 'INV-IT3JDBF-0002636']);
    expect([r.pagato, r.calcolato, r.esito]).toEqual([3836, 3836, 'OK']);
  });
  it('wk42: scarti di una rotta restano OK (DLO4 -12, DVN1 -12, DLO2 -7)', () => {
    expect(['DLO2', 'DLO4', 'DVN1'].map(d => [riga('2026-W42', d).delta, riga('2026-W42', d).esito]))
      .toEqual([[-7, 'OK'], [-12, 'OK'], [-12, 'OK']]);
  });
  it('wk43: DLO4 e DLO5 al centesimo, DER2 +36 sotto soglia, altre 4 pagate in piu\' (+3.574 € in tutto)', () => {
    expect(riga('2026-W43', 'DLO4').delta).toBe(0); expect(riga('2026-W43', 'DLO5').delta).toBe(0);
    expect([riga('2026-W43', 'DER2').delta, riga('2026-W43', 'DER2').esito]).toEqual([36, 'OK']);
    const piu = v.filter(r => r.settimana === '2026-W43' && r.esito === 'Pagato in più: controlla rotte').map(r => r.ds);
    expect(piu).toEqual(['DER1', 'DLO2', 'DLZ2', 'DVN1']);
    expect(v.filter(r => r.settimana === '2026-W43').reduce((s, r) => s + (r.delta ?? 0), 0)).toBe(3574);
  });
  it('wk43 con settimanali segnate in revisione: esito "Dati rotte provvisori"', () => {
    const prov = ['DER1', 'DER2', 'DLO2', 'DLZ2', 'DVN1'].map(ds => ({ ds, inizio: '2026-10-18' }));
    const v2 = verifica(calc, fatture, PEAK_2026, { oggi: OGGI, settimaneProvvisorie: prov });
    expect(v2.find(r => r.settimana === '2026-W43' && r.ds === 'DER1')!.esito).toBe('Dati rotte provvisori');
  });
  it('DER1 wk43: +740 € = circa 55 rotte ND (12 € ciascuna, livello 0)', () => {
    expect(riga('2026-W43', 'DER1').rotteEquivalentiDelta).toBeCloseTo(61.67, 1); // 740/12: stima grezza, l'analisi manuale ha trovato 55 (278-223)
  });
  it('wk44 senza fattura: in attesa fino a 2 settimane dopo, poi mancante', () => {
    expect(riga('2026-W44', 'DER1').esito).toBe('In attesa di fattura');
    expect(riga('2026-W44', 'DER1').dataFatturaAttesa).toBe('2026-11-14');
    const tardi = verifica(calc, fatture, PEAK_2026, { oggi: '2026-11-30' });
    expect(tardi.find(r => r.settimana === '2026-W44' && r.ds === 'DER1')!.esito).toBe('Fattura mancante');
  });
  it('P2 pagato e P1 no: esito dedicato', () => {
    const soloP2 = fatture.filter(f => !['INV-IT3JDBF-0002636'].includes(f.numero));
    const r = verifica(calc, soloP2, PEAK_2026, { oggi: OGGI }).find(r => r.settimana === '2026-W42' && r.ds === 'DER1')!;
    expect(r.esito).toBe('P1 non ancora pagato');
  });
  it('pagato in meno: esito ricorso e scadenza a 14 giorni dall\'emissione', () => {
    const f2 = fatture.map(f => (f.numero === 'INV-IT3JDBF-0002631' ? { ...f, importoNetto: 5000, dataEmissione: '2026-11-03' } : f));
    const r = verifica(calc, f2, PEAK_2026, { oggi: OGGI }).find(r => r.settimana === '2026-W43' && r.ds === 'DLO4')!;
    expect([r.esito, r.scadenzaRicorso, r.delta]).toEqual(['Pagato in meno: valuta ricorso', '2026-11-17', -460]);
    const a = avvisi([r], calc, OGGI);
    expect(a[0].livello).toBe('alto'); expect(a[0].testo).toMatch(/ricorso entro 8 giorni/);
  });
  it('senza data di emissione la scadenza non si inventa', () => {
    expect(riga('2026-W42', 'DER1').scadenzaRicorso).toBeNull();
    expect(riga('2026-W42', 'DER1').note.join()).toMatch(/emissione mancante/);
  });
  it('recap per settimana solo sulle righe fatturate', () => {
    const rs = recap(v, 'settimana');
    expect(rs.find(x => x.chiave === '2026-W41')).toMatchObject({ calcolato: 15817, pagato: 15820, delta: 3 });
    expect(rs.find(x => x.chiave === '2026-W43')).toMatchObject({ calcolato: 32223, pagato: 35797, delta: 3574 });
    expect(rs.find(x => x.chiave === '2026-W44')).toBeUndefined();
  });
});
