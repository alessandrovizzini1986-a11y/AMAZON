import { describe, it, expect } from 'vitest';
import { fonte, FONTI } from '@/lib/portale-sync/catalogo';
import { periodiDisponibili, pianificaFonte, pianificaGiro, avvisiScadenza, type Fatti } from '@/lib/portale-sync/pianificatore';

const OGGI = '2026-12-11'; // venerdi
const tuttiFatti = (id: string, staz: string[], oggi = OGGI): Fatti =>
  new Map(staz.map(s => [`${id}|${s}`, new Set(periodiDisponibili(fonte(id), oggi))]));

describe('periodiDisponibili', () => {
  it('giorni: fino a ieri', () => {
    const p = periodiDisponibili(fonte('stazione_giorno'), OGGI);
    expect(p[0]).toBe('2026-01-01');
    expect(p[p.length - 1]).toBe('2026-12-10');
  });
  it('rotte: solo finestra 92 giorni (con 2 di margine)', () => {
    const p = periodiDisponibili(fonte('rotte_giorno'), OGGI);
    expect(p[0]).toBe('2026-09-12');
    expect(p.length).toBe(90);
  });
  it('settimane Amazon: solo complete (sabato prima di oggi)', () => {
    const p = periodiDisponibili(fonte('stazione_settimana'), OGGI);
    expect(p[p.length - 1]).toBe('2026-W49'); // W50 = dom 6/12 - sab 12/12, non ancora chiusa
    expect(p[0]).toBe('2024-W01');
  });
  it('driver settimana: finestra 53 settimane', () => {
    const p = periodiDisponibili(fonte('driver_settimana'), OGGI);
    expect(p.length).toBeLessThanOrEqual(53);
    expect(p[p.length - 1]).toBe('2026-W49');
  });
});

describe('pianificaFonte', () => {
  it('tutto gia\' scaricato: rilegge solo gli ultimi periodi', () => {
    const f = fonte('stazione_giorno');
    const c = pianificaFonte(f, ['DER1'], tuttiFatti('stazione_giorno', ['DER1']), OGGI);
    expect(c.every(x => x.motivo === 'recente')).toBe(true);
    expect(c.flatMap(x => x.periodi)).toEqual(['2026-12-04', '2026-12-05', '2026-12-06', '2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10']);
    expect(c.length).toBe(1); // 7 giorni = 1 chiamata
  });
  it('blocchi rispettano il massimo per chiamata e i buchi', () => {
    const f = fonte('stazione_settimana');
    const fatti: Fatti = new Map([['stazione_settimana|DER1', new Set(periodiDisponibili(f, OGGI).filter(w => w !== '2026-W10' && w !== '2026-W20'))]]);
    const c = pianificaFonte(f, ['DER1'], fatti, OGGI).filter(x => x.motivo === 'storico');
    expect(c.map(x => x.periodi)).toEqual([['2026-W20'], ['2026-W10']]); // storico dal piu' recente
  });
  it('dati in scadenza hanno la precedenza', () => {
    const f = fonte('rotte_giorno');
    const c = pianificaFonte(f, ['DLO2'], new Map(), OGGI);
    expect(c[0].motivo).toBe('in_scadenza');
    expect(c[0].da).toBe('2026-09-12');
  });
});

describe('pianificaGiro', () => {
  it('taglia al budget e mette prima le fonti in scadenza', () => {
    const r = pianificaGiro(FONTI, ['DER1', 'DLO2'], new Map(), OGGI, 50);
    expect(r.chiamate.length).toBe(50);
    expect(r.rimandate).toBeGreaterThan(0);
    expect(r.chiamate[0].motivo).toBe('in_scadenza');
  });
  it('a regime (tutto scaricato) un giro sta sotto le 110 chiamate per 7 stazioni', () => {
    const staz = ['DER1', 'DER2', 'DLO2', 'DLO4', 'DLO5', 'DLZ2', 'DVN1'];
    const fatti: Fatti = new Map();
    for (const f of FONTI) for (const [k, v] of tuttiFatti(f.id, f.perStazione ? staz : ['*'])) fatti.set(k, v);
    const r = pianificaGiro(FONTI, staz, fatti, OGGI, 1000);
    expect(r.chiamate.every(c => c.motivo === 'recente')).toBe(true);
    expect(r.chiamate.length).toBeLessThan(110);
  });
});

describe('avvisiScadenza', () => {
  it('segnala i periodi che stanno per sparire non salvati', () => {
    const a = avvisiScadenza([fonte('harmony_giorno')], ['DVN1'], new Map(), OGGI);
    expect(a[0].periodi.length).toBeGreaterThan(0);
  });
});

describe('secondo giro della stessa giornata (titolare 20/12/2026)', () => {
  const ST = ['DER1', 'DER2'];
  it('i periodi recenti già letti oggi non si rileggono', () => {
    const f = fonte('stazione_giorno');
    const fatti = tuttiFatti('stazione_giorno', ST);
    // primo giro: gli ultimi 7 giorni si rileggono (Amazon li corregge)
    expect(pianificaFonte(f, ST, fatti, OGGI).length).toBeGreaterThan(0);
    // secondo giro: gli stessi giorni sono già stati letti oggi
    expect(pianificaFonte(f, ST, fatti, OGGI, fatti)).toEqual([]);
  });
  it('quello che manca si scarica lo stesso, anche se il resto è già letto oggi', () => {
    const f = fonte('rotte_giorno');
    const tutti = periodiDisponibili(f, OGGI);
    const senzaIeri = new Set(tutti.slice(0, -1));
    const fatti: Fatti = new Map([['rotte_giorno|DER1', senzaIeri]]);
    const piano = pianificaFonte(f, ['DER1'], fatti, OGGI, fatti);
    expect(piano.map(c => c.da)).toEqual([tutti[tutti.length - 1]]);
  });
  it('una station letta oggi non ferma le altre', () => {
    const f = fonte('rotte_giorno');
    const fatti = tuttiFatti('rotte_giorno', ST);
    const lettiOggi: Fatti = new Map([['rotte_giorno|DER1', fatti.get('rotte_giorno|DER1')!]]);
    const piano = pianificaFonte(f, ST, fatti, OGGI, lettiOggi);
    expect(new Set(piano.map(c => c.stazione))).toEqual(new Set(['DER2']));
  });
  it('il giorno dopo la rilettura riparte', () => {
    const f = fonte('stazione_giorno');
    const ieri = tuttiFatti('stazione_giorno', ST);
    expect(pianificaFonte(f, ST, ieri, '2026-12-12', new Map()).length).toBeGreaterThan(0);
  });
  it('il piano intero di un secondo giro è vuoto se tutto è già letto oggi', () => {
    const fonti = FONTI.filter(x => ['stazione_giorno', 'driver_giorno', 'rotte_giorno', 'qualita_stazione_settimana'].includes(x.id));
    const fatti: Fatti = new Map(fonti.flatMap(x => [...tuttiFatti(x.id, x.perStazione ? ST : ['*'])]));
    expect(pianificaGiro(fonti, ST, fatti, OGGI, 300).chiamate.length).toBeGreaterThan(0);
    expect(pianificaGiro(fonti, ST, fatti, OGGI, 300, fatti)).toEqual({ chiamate: [], rimandate: 0 });
  });
});
