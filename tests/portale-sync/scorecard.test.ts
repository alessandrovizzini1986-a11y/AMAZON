import { describe, it, expect } from 'vitest';
import { estraiScorecard, numero, scorecardAffidabile } from '@/lib/portale-sync/scorecard';

// Testo SINTETICO costruito dai valori W49 DER1 letti nel thread scorecard. In Fase 0 va sostituito/affiancato
// da fixture con il testo REALE estratto da pdfjs (npm run dump-scorecard), tenute fuori dal repo.
const SINTETICO = `DSP Scorecard 3.0 Week 49 2026
PROF DER1
Overall Standing: 74.71 | Great
Rank at DER1: 4
Breach of Contract (BOC) None
Comprehensive Audit Score (CAS) In Compliance
Safety and Compliance 89.6
Quality 70.78
Delivery Completion Rate (DCR) 97.64% Great
DSC DPMO 1418 Fair
Lost on Road (LoR) DPMO 39 Great
Customer Delivery Feedback (CDF) DPMO 5127 Fair
Customer Escalation DPMO 32 Great
Photo-On-Delivery (POD) 99.75% Fantastic
Contact Compliance 93.89% Great
Performance Standards
Scorecard 85 50
DCR 98.3% 95.6%
POD 99% 98%
Contact Compliance 99% 90%`;

describe('numero', () => {
  it('formati', () => { expect(numero('97,64%')).toBe(97.64); expect(numero('1,418.5')).toBe(1418.5); expect(numero('1.418,5')).toBe(1418.5); expect(numero('')).toBeNull(); });
});

describe('estraiScorecard (sintetico)', () => {
  const s = estraiScorecard(SINTETICO, 'IT-PROF-DER1-Week49-DSP-Scorecard-3.0.pdf');
  it('intestazione', () => { expect(s.stazione).toBe('DER1'); expect(s.settimana).toBe('2026-W49'); });
  it('score, tier, rank, BOC, CAS', () => {
    expect(s.punteggio).toBe(74.71); expect(s.tier).toBe('Great'); expect(s.rankStazione).toBe(4);
    expect(s.boc).toBe('None'); expect(s.cas).toBe('In Compliance');
  });
  it('metriche', () => {
    expect(s.metriche.DCR).toBe(97.64); expect(s.metriche.DSC_DPMO).toBe(1418); expect(s.metriche.LOR_DPMO).toBe(39);
    expect(s.metriche.CDF_DPMO).toBe(5127); expect(s.metriche.CE_DPMO).toBe(32); expect(s.metriche.POD).toBe(99.75); expect(s.metriche.CC).toBe(93.89);
  });
  it('soglie', () => { expect(s.soglie.DCR).toEqual({ target: 98.3, minimo: 95.6 }); expect(s.soglie.Scorecard).toEqual({ target: 85, minimo: 50 }); });
  it('score 0 con BOC (caso DLO2 W49) e\' un dato valido, non un buco', () => {
    const z = estraiScorecard(SINTETICO.replace('74.71 | Great', '0.00 | Poor').replace('(BOC) None', '(BOC) Not in Compliance'), 'IT-PROF-DLO2-Week49-DSP-Scorecard-3.0.pdf');
    expect(z.punteggio).toBe(0); expect(z.tier).toBe('Poor'); expect(z.boc).toBe('Not in Compliance'); expect(scorecardAffidabile(z)).toBe(true);
  });
  it('testo illeggibile -> non affidabile', () => expect(scorecardAffidabile(estraiScorecard('pagina vuota'))).toBe(false));
});
