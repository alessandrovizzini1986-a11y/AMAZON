import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { anagraficaTransporter, chiaveNome, controlliQualita, ExportPortale, volumiDriverDaExport, volumiStazioneDaExport } from '@/lib/costo-pacco';

const e = JSON.parse(fs.readFileSync(new URL('./fixtures/export_esempio.json', import.meta.url), 'utf8')) as ExportPortale;

describe('controlli qualita', () => {
  const volumi = volumiStazioneDaExport(e), volumiDriver = volumiDriverDaExport(e);
  const a = controlliQualita({ volumi, volumiDriver, periodo: e.periodo, driverCollegati: new Set(['T1']) });
  it('giorno mancante: AAA1 senza dati il 1/2 mentre BBB2 ha lavorato', () => expect(a.some(x => x.codice === 'GIORNO_MANCANTE' && x.stazione === 'AAA1' && x.data === '2026-02-01')).toBe(true));
  it('driver che non quadrano con la stazione (dati driver solo il 2/2)', () => expect(a.filter(x => x.codice === 'DRIVER_NON_QUADRANO').length).toBeGreaterThan(0));
  it('driver non collegati', () => expect(a.find(x => x.codice === 'DRIVER_NON_COLLEGATI')?.valore).toBe(1));
  it('consegnati > spediti = errore', () => {
    const z = controlliQualita({ volumi: [{ data: '2026-01-01', stazione: 'X', spediti: 10, consegnati: 11, dnr: 0, rotte: 1, rts: 0 }], periodo: { da: '2026-01-01', a: '2026-01-01' } });
    expect(z[0]).toMatchObject({ codice: 'CONSEGNATI_GT_SPEDITI', gravita: 'errore' });
  });
});

describe('anagrafica e collegamento nomi', () => {
  it('nome normalizzato indipendente da ordine e accenti', () => expect(chiaveNome('Pròva  Mario')).toBe(chiaveNome('MARIO PROVA')));
  it('anagrafica transporter', () => expect(anagraficaTransporter(e).map(x => x.transporterId)).toEqual(['T2', 'T1']));
});
