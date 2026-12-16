import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { calcolaPeak, livelloDa, PEAK_2026, RotteGiorno, totaliSettimanaDs, ripartisciPerGiorno } from '@/lib/incentivi-peak';

const fx = JSON.parse(fs.readFileSync(new URL('./fixtures/rotte_giornaliere_wk41-44.json', import.meta.url), 'utf8'));
const rotte: RotteGiorno[] = fx.righe.map((r: any) => ({ ...r, fonte: 'fattura' }));
const calc = calcolaPeak(rotte, PEAK_2026);
const tot = totaliSettimanaDs(calc);
const per = (sett: string, campo: 'p1' | 'p2' | 'totale') => Object.fromEntries(tot.filter(t => t.settimana === sett).map(t => [t.ds, t[campo]]));

describe('regola P2 verificata sulle fatture (golden test, dati reali)', () => {
  it('wk41: P2 per DS = ricalcolo 15.817 € (Amazon ha pagato 15.820)', () => {
    expect(per('2026-W41', 'p2')).toEqual({ DER1: 656, DER2: 576, DLO2: 2176, DLO4: 6650, DLO5: 1088, DLZ2: 1696, DVN1: 2975, DVN6: 0 });
  });
  it('wk42: P2 per DS = 7.893 € (pagato 7.893, al centesimo)', () => {
    const p2 = per('2026-W42', 'p2');
    expect([p2.DER1, p2.DER2, p2.DLO2, p2.DLO4, p2.DLO5, p2.DLZ2, p2.DVN1]).toEqual([320, 272, 2176, 3125, 48, 960, 992]);
  });
  it('DVN1 wk41: 6 giorni lavorati, media 60,83, livello 2', () => {
    const r = calc.find(r => r.settimana === '2026-W41' && r.chiave === 'DVN1 ND')!;
    expect([r.giorniLavorati, r.media, r.livello, r.incrementaliCr100, r.p2]).toEqual([6, 60.83, 2, 119, 2975]);
  });
  it('arrotondamento per eccesso: DLO4 wk41 27,1 -> L3; DLO5 wk42 0,4 -> L1', () => {
    expect(calc.find(r => r.settimana === '2026-W41' && r.chiave === 'DLO4 ND')!.livello).toBe(3);
    expect(calc.find(r => r.settimana === '2026-W42' && r.chiave === 'DLO5 ND')!.livello).toBe(1);
  });
});

describe('regola P1 verificata (12 € ND, 7 € SD, qualsiasi durata)', () => {
  it('wk42: P1 per DS = 30.428 € sulle 7 DS + DVN5 564 + DVN6 144 (fatture proprie)', () => {
    expect(per('2026-W42', 'p1')).toEqual({ DER1: 3516, DER2: 4740, DLO2: 6021, DLO4: 4356, DLO5: 3340, DLZ2: 3660, DVN1: 4795, DVN5: 564, DVN6: 144 });
  });
  it('DVN5 senza baseline: solo P1, con avviso', () => {
    const r = calc.find(r => r.settimana === '2026-W42' && r.chiave === 'DVN5 ND')!;
    expect(r.p2).toBe(0); expect(r.avvisi.join()).toMatch(/Baseline mancante/);
  });
});

describe('totali settimanali', () => {
  it('wk43 calcolato da fatt_2026 = 32.223 € (Amazon 35.797: settimanali wk43 poi riemesse)', () => {
    const t = per('2026-W43', 'totale');
    expect(Object.values(t).reduce((s, x) => s + x, 0)).toBe(32223);
    expect(t.DLO4).toBe(5460); expect(t.DLO5).toBe(3472);
  });
  it('wk44 stima = 33.724 €', () => {
    expect(Object.values(per('2026-W44', 'totale')).reduce((s, x) => s + x, 0)).toBe(33724);
  });
});

describe('CR e regole alternative', () => {
  const k = (d: string) => ({ data: d, ds: 'DLO4', linea: 'ND' as const, cr100: false });
  it('un giorno CR < 100% (giornaliera): P2 con importo ridotto su quel giorno, P1 perso solo quel giorno', () => {
    const c = calcolaPeak(rotte, PEAK_2026, [k('2026-10-12')]).find(r => r.settimana === '2026-W42' && r.chiave === 'DLO4 ND')!;
    // DLO4 wk42: livello 2 (25/13 €), 12/10 = 62 rotte, baseline 34 -> 28 incrementali passano da 25 a 13 €
    expect(c.giorniCrSotto).toBe(1); expect(c.incrementaliCrSotto).toBe(28);
    expect(c.p1).toBe(4356 - 62 * 12);
  });
  it('regola settimanale: un giorno sotto azzera il P1 della settimana', () => {
    const c = calcolaPeak(rotte, { ...PEAK_2026, regolaCrP1: 'settimanale' }, [k('2026-10-12')]).find(r => r.settimana === '2026-W42' && r.chiave === 'DLO4 ND')!;
    expect(c.p1).toBe(0);
  });
  it('livelloDa con virgola mobile: fattore 0,0000000001 resta livello 0', () => {
    expect(livelloDa(1e-10, 'ND', PEAK_2026)).toBe(0);
    expect(livelloDa(17.9, 'ND', PEAK_2026)).toBe(2);
    expect(livelloDa(33.2, 'SD', PEAK_2026)).toBe(4);
  });
});

describe('distanza dai livelli', () => {
  it('DLO4 wk42 (L2, 363 rotte in 7 giorni, baseline 34): servono 7 rotte per L3, se ne perdono 63... ', () => {
    const r = calc.find(r => r.settimana === '2026-W42' && r.chiave === 'DLO4 ND')!;
    // L3: rotte > (34+28-1)*7 = 427 -> 428; L2: rotte > (34+18-1)*7 = 357 -> 358
    expect(r.rotteSettimana).toBe(363);
    expect(r.rottePerLivelloSu).toBe(428 - 363);
    expect(r.rottePerLivelloGiu).toBe(363 - 358 + 1);
  });
  it('verifica: con le rotte suggerite il livello sale davvero', () => {
    const r = calc.find(r => r.settimana === '2026-W42' && r.chiave === 'DLO4 ND')!;
    const extra: RotteGiorno[] = rotte.map(x => (x.data === '2026-10-13' && x.ds === 'DLO4' && x.linea === 'ND' ? { ...x, rotte: x.rotte + r.rottePerLivelloSu! } : x));
    expect(calcolaPeak(extra, PEAK_2026).find(z => z.settimana === '2026-W42' && z.chiave === 'DLO4 ND')!.livello).toBe(3);
    const meno: RotteGiorno[] = rotte.map(x => (x.data === '2026-10-13' && x.ds === 'DLO4' && x.linea === 'ND' ? { ...x, rotte: x.rotte - r.rottePerLivelloGiu! } : x));
    expect(calcolaPeak(meno, PEAK_2026).find(z => z.settimana === '2026-W42' && z.chiave === 'DLO4 ND')!.livello).toBe(1);
  });
});

describe('ripartizione per giorno (mesi di calendario e settimane ISO)', () => {
  it('la somma dei giorni torna con il totale settimanale', () => {
    const g = ripartisciPerGiorno(calc, rotte, PEAK_2026);
    const sum = Math.round(g.reduce((s, x) => s + x.p1 + x.p2, 0));
    expect(sum).toBe(Math.round(calc.reduce((s, x) => s + x.totale, 0)));
  });
});

describe('DLZ3 come DVN5 e DVN6 (titolare 16/12/2026)', () => {
  it('solo P1 nei giorni del P1, nessun P2 e mai sommata a DLZ2', () => {
    const rotte: RotteGiorno[] = [
      { data: '2026-11-09', ds: 'DLZ3', linea: 'ND', rotte: 10, fonte: 'fattura' },
      { data: '2026-11-10', ds: 'DLZ3', linea: 'ND', rotte: 5, fonte: 'fattura' },
      { data: '2026-11-09', ds: 'DLZ2', linea: 'ND', rotte: 40, fonte: 'fattura' },
    ];
    const c = calcolaPeak(rotte, PEAK_2026);
    const dlz3 = c.find(x => x.ds === 'DLZ3')!;
    expect([dlz3.p1, dlz3.p2, dlz3.baseline]).toEqual([15 * 12, 0, null]);
    expect(c.find(x => x.ds === 'DLZ2')!.rotteSettimana).toBe(40);
  });
});

describe('DLZ3 same day con baseline 0 (titolare 16/12/2026)', () => {
  it('wk46: 45 rotte in 5 giorni = P1 315 + P2 720 = 1.035 €, come il pagato di Amazon', () => {
    const rotte: RotteGiorno[] = ['2026-11-09', '2026-11-10', '2026-11-11', '2026-11-12', '2026-11-13'].map((data) => ({ data, ds: 'DLZ3', linea: 'SD' as const, rotte: 9, fonte: 'fattura' as const }));
    const [c] = calcolaPeak(rotte, PEAK_2026);
    expect([c.baseline, c.livello, c.incrementaliCr100, c.p1, c.p2, c.totale]).toEqual([0, 1, 45, 315, 720, 1035]);
  });
});
