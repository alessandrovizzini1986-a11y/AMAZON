import { describe, it, expect } from 'vitest';
import { validaLotto, hashToken, tokenValido, VERSIONE_CONTRATTO } from '@/lib/portale-sync/contratto';

const base = { versione: VERSIONE_CONTRATTO, agenteId: 'pc-casa', giroId: 'g1', fonte: 'stazione_giorno', stazione: 'DER1', periodi: ['2026-12-10'], esito: 'ok', righe: [{ data: '2026-12-10', spediti: 1 }], scaricatoIl: '2026-12-11T07:30:00Z' };

describe('validaLotto', () => {
  it('lotto corretto', () => expect(validaLotto(base)).toEqual([]));
  it('settimana valida', () => expect(validaLotto({ ...base, periodi: ['2026-W49'] })).toEqual([]));
  it('vuoto con righe rifiutato', () => expect(validaLotto({ ...base, esito: 'vuoto' })).toContain('esito vuoto con righe'));
  it('rifiuta PDF o cookie dentro le righe', () => {
    expect(validaLotto({ ...base, righe: [{ x: '%PDF-1.4 ...' }] }).join()).toMatch(/rifiutato/);
    expect(validaLotto({ ...base, righe: [{ x: 'session-token=abc' }] }).join()).toMatch(/rifiutato/);
  });
});

describe('token agente', () => {
  const tok = 'x'.repeat(40);
  it('valido', () => expect(tokenValido(`Bearer ${tok}`, hashToken(tok))).toBe(true));
  it('sbagliato', () => expect(tokenValido(`Bearer ${'y'.repeat(40)}`, hashToken(tok))).toBe(false));
  it('troppo corto o assente', () => { expect(tokenValido('Bearer abc', hashToken('abc'))).toBe(false); expect(tokenValido(null, hashToken(tok))).toBe(false); });
});
