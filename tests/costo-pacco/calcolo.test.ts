import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { costoPerPaccoDriver, costoPerPaccoStazione, ExportPortale, sensibilita, validaExport, Voce, volumiDriverDaExport, volumiStazioneDaExport } from '@/lib/costo-pacco';

const e = JSON.parse(fs.readFileSync(new URL('./fixtures/export_esempio.json', import.meta.url), 'utf8')) as ExportPortale;
const volumi = volumiStazioneDaExport(e), volumiDriver = volumiDriverDaExport(e);
const copertura = e.periodo;
const costi: Voce[] = [
  { categoria: 'personale', da: '2026-01-01', a: '2026-01-31', importo: 3000, stazione: 'AAA1' },
  { categoria: 'struttura', da: '2026-02-01', a: '2026-02-02', importo: 700, stazione: null },
  { categoria: 'personale', da: '2026-02-02', a: '2026-02-02', importo: 200, transporterId: 'T1' },
];
const trova = (rows: ReturnType<typeof costoPerPaccoStazione>, periodo: string, stazione: string) => rows.find(r => r.periodo === periodo && r.stazione === stazione)!;

describe('validazione export', () => {
  it('accetta il file di esempio', () => expect(validaExport(e)).toMatchObject({ ok: true, errori: [] }));
  it('rifiuta colonne cambiate', () => {
    const rotto = structuredClone(e); rotto.tabelle.stazione_giorno!.colonne[2] = 'pacchi';
    expect(validaExport(rotto).ok).toBe(false);
  });
  it('rifiuta numeri negativi o testo nei numeri', () => {
    const rotto = structuredClone(e); rotto.tabelle.stazione_giorno!.righe[0][2] = -1; rotto.tabelle.stazione_giorno!.righe[1][3] = '790';
    expect(validaExport(rotto).errori.length).toBe(2);
  });
});

describe('costo per pacco per stazione', () => {
  it('mese di calendario', () => {
    const r = costoPerPaccoStazione({ volumi, volumiDriver, costi, tipo: 'mese', copertura });
    const genA = trova(r, '2026-01', 'AAA1');
    expect(genA.costo).toBeCloseTo(3000, 6); expect(genA.spediti).toBe(1800); expect(genA.cppSpediti).toBeCloseTo(3000 / 1800, 6);
    expect(genA.completo).toBe(false); // gennaio coperto solo dal 30
    const febTot = trova(r, '2026-02', 'TOTALE');
    expect(febTot.costo).toBeCloseTo(900, 6); expect(febTot.spediti).toBe(2200); expect(febTot.cppSpediti).toBeCloseTo(900 / 2200, 6);
    expect(trova(r, '2026-02', 'AAA1').costo).toBeCloseTo(700 * 1200 / 2200 + 200, 6);
    expect(trova(r, '2026-02', 'BBB2').costoPerCategoria.struttura).toBeCloseTo(700 * 1000 / 2200, 6);
  });
  it('settimana ISO e settimana Amazon tagliano diversamente la domenica 1/2', () => {
    const iso = costoPerPaccoStazione({ volumi, volumiDriver, costi, tipo: 'settimana_iso', copertura });
    const w05 = trova(iso, '2026-W05', 'TOTALE');
    expect(w05.spediti).toBe(3200); expect(w05.costo).toBeCloseTo(3000 + 700 * 400 / 2200, 6);
    const amz = costoPerPaccoStazione({ volumi, volumiDriver, costi, tipo: 'settimana_amazon', copertura });
    expect(trova(amz, '2026-W06', 'TOTALE').spediti).toBe(2200);
    expect(trova(amz, '2026-W06', 'TOTALE').costo).toBeCloseTo(900, 6);
    // le settimane Amazon da stazione_giorno coincidono con la tabella settimanale del portale
    expect(trova(amz, '2026-W05', 'AAA1').spediti).toBe(1800);
  });
  it('il totale dei costi non dipende dal periodo scelto', () => {
    for (const tipo of ['giorno', 'mese', 'settimana_iso', 'settimana_amazon'] as const) {
      const tot = costoPerPaccoStazione({ volumi, volumiDriver, costi, tipo, copertura }).filter(r => r.stazione === 'TOTALE').reduce((a, r) => a + r.costo, 0);
      expect(tot).toBeCloseTo(3900, 6);
    }
  });
  it('costo in giorni senza pacchi: ripartito in parti uguali e marcato', () => {
    const r = costoPerPaccoStazione({ volumi, costi: [{ categoria: 'x', da: '2026-03-01', a: '2026-03-02', importo: 100, stazione: null }], tipo: 'mese', copertura });
    expect(trova(r, '2026-03', 'NON_ALLOCATO').costo).toBeCloseTo(100, 6);
  });
  it('ricavi e margine per pacco', () => {
    const r = costoPerPaccoStazione({ volumi, costi, ricavi: [{ categoria: 'fattura', da: '2026-02-01', a: '2026-02-02', importo: 4400, stazione: null }], tipo: 'mese', copertura });
    const f = trova(r, '2026-02', 'TOTALE');
    expect(f.ricavoPerPacco).toBeCloseTo(2, 6); expect(f.marginePerPacco).toBeCloseTo(2 - 900 / 2200, 6);
  });
});

describe('costo per pacco per driver', () => {
  it('diretto + quota struttura per pacchi', () => {
    const r = costoPerPaccoDriver({ volumi, volumiDriver, costi, tipo: 'mese' });
    const t1 = r.find(x => x.transporterId === 'T1')!, t2 = r.find(x => x.transporterId === 'T2')!;
    const quotaA = 700 * 1200 / 2200; // struttura allocata ad AAA1 il 2/2
    expect(t1.costoDiretto).toBeCloseTo(200, 6);
    expect(t1.quotaStruttura).toBeCloseTo(quotaA * 700 / 1200, 6);
    expect(t2.quotaStruttura).toBeCloseTo(quotaA * 500 / 1200, 6);
    expect(t1.cppPieno).toBeCloseTo((200 + quotaA * 700 / 1200) / 700, 6);
    expect(t2.dnrPerMille).toBeCloseTo(1 / 470 * 1000, 6);
  });
});

describe('sensibilita', () => {
  it('+-10% pacchi', () => {
    const s = sensibilita(1000, 100);
    expect(s.pacchiPiu).toBeCloseTo(-0.0909, 4); expect(s.pacchiMeno).toBeCloseTo(0.1111, 4); expect(s.costiPiu).toBeCloseTo(0.1, 6);
  });
});
