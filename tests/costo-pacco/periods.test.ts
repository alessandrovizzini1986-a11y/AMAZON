import { describe, expect, it } from 'vitest';
import { chiavePeriodo, intervalloPeriodo, settimanaAmazon, settimanaIso } from '@/lib/costo-pacco';

describe('periodi', () => {
  it('settimana ISO (lun-dom)', () => {
    expect(settimanaIso('2026-12-06').etichetta).toBe('2026-W49'); // domenica
    expect(settimanaIso('2026-12-07').etichetta).toBe('2026-W50'); // lunedi
    expect(settimanaIso('2026-01-01').etichetta).toBe('2026-W01');
    expect(settimanaIso('2027-01-03').etichetta).toBe('2026-W53');
  });
  it('settimana Amazon (dom-sab) = portale e campo WEEK fatture', () => {
    expect(settimanaAmazon('2026-12-06').etichetta).toBe('2026-W50'); // "Settimana 50, 6 dic - 12 dic" nel portale
    expect(settimanaAmazon('2026-12-12').etichetta).toBe('2026-W50');
    expect(settimanaAmazon('2026-12-05').etichetta).toBe('2026-W49');
    expect(settimanaAmazon('2025-12-28').etichetta).toBe('2026-W01');
  });
  it('chiavi e intervalli', () => {
    expect(chiavePeriodo('2026-02-01', 'mese')).toBe('2026-02');
    expect(intervalloPeriodo('2026-02', 'mese')).toEqual({ da: '2026-02-01', a: '2026-02-28' });
    expect(intervalloPeriodo('2026-W50', 'settimana_amazon')).toEqual({ da: '2026-12-06', a: '2026-12-12' });
    expect(intervalloPeriodo('2026-W50', 'settimana_iso')).toEqual({ da: '2026-12-07', a: '2026-12-13' });
    expect(intervalloPeriodo('2026-W01', 'settimana_amazon')).toEqual({ da: '2025-12-28', a: '2026-01-03' });
  });
});
