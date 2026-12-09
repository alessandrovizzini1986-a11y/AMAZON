import { describe, expect, it } from 'vitest';
import fs from 'node:fs';

// I tre CSV in dati/ vengono dallo stesso export giornaliero: per ogni stazione i totali devono coincidere.
const leggi = (f: string) => fs.readFileSync(new URL(`./dati/${f}`, import.meta.url), 'utf8').trim().split('\n').slice(1).map(l => l.split(','));
const totali = (rows: string[][]) => rows.reduce((m, r) => (m[r[0]] = (m[r[0]] ?? 0) + Number(r[2]), m), {} as Record<string, number>);

describe('dati reali 2026 (collaudo)', () => {
  const mese = totali(leggi('stazioni_mese_calendario.csv'));
  it('mese di calendario = settimana ISO = settimana Amazon', () => {
    expect(totali(leggi('stazioni_settimana_iso.csv'))).toEqual(mese);
    expect(totali(leggi('stazioni_settimana_amazon.csv'))).toEqual(mese);
  });
  it('totale DSP 1/1-8/12/2026', () => expect(Object.values(mese).reduce((a, b) => a + b, 0)).toBe(19227246));
});
