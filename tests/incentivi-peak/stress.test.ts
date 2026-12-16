import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { PEAK_2026, RotteGiorno, stressTest } from '@/lib/incentivi-peak';

const rotte: RotteGiorno[] = JSON.parse(fs.readFileSync(new URL('./fixtures/rotte_giornaliere_wk41-44.json', import.meta.url), 'utf8')).righe.map((r: any) => ({ ...r, fonte: 'fattura' }));

describe('stress test', () => {
  const s = stressTest(rotte, PEAK_2026);
  const by = (n: string) => s.find(x => x.nome === n)!;
  it('base wk41-44 = 15.817 + 38.321 + 32.223 + 33.724 (+708 DVN5/DVN6 wk42)', () => {
    expect(by('Base').totale).toBe(15817 + 38321 + 32223 + 33724 + 708);
  });
  it('rotte -10% riduce piu\' che proporzionalmente (effetto soglia baseline e livelli)', () => {
    expect(by('Rotte -10%').deltaPct).toBeLessThan(-10);
    expect(by('Rotte +10%').deltaPct).toBeGreaterThan(10);
  });
  it('controfattuali sommano alla base', () => {
    expect(by('Senza P1 (controfattuale)').totale + by('Senza P2 (controfattuale)').totale).toBe(by('Base').totale);
  });
  it('CR peggiorata non aumenta mai l\'incentivo', () => {
    expect(by('Un giorno a settimana CR < 100%').delta).toBeLessThan(0);
  });
  it('arrotondamento per difetto non aumenta mai l\'incentivo', () => {
    expect(by('Arrotondamento per difetto').delta).toBeLessThanOrEqual(0);
  });
});
