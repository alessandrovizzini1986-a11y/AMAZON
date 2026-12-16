import type { ParametriPeak } from './tipi';

/** Regole Peak 2026 VERIFICATE sulle fatture wk41-wk44 (vedi docs/REGOLE_INCENTIVI.md).
 *  Vanno salvate nel DB come record modificabile da ADMIN: per il Peak 2027 si crea un nuovo record. */
export const PEAK_2026: ParametriPeak = {
  nome: 'Peak 2026',
  p1: { da: '2026-10-11', a: '2026-11-21' },
  p2: { da: '2026-10-04', a: '2026-12-24' }, // il portale dice 26/12: DA VERIFICARE col DPM
  baseline: {
    'DER1 ND': 39, 'DER2 ND': 54, 'DLO2 ND': 34, 'DLO4 ND': 34, 'DLO5 ND': 39, 'DLZ2 ND': 35, 'DVN1 ND': 41,
    'DLO2 SD': 37, 'DLO4 SD': 7, 'DLO5 SD': 3, 'DVN1 SD': 13,
    // DLZ3 same day: baseline 0 (titolare 16/12/2026). Amazon in wk46 le ha pagato 45 rotte x (7 € P1 + 16 € P2 livello 1) = 1.035 €.
    'DLZ3 SD': 0,
  },
  p1EuroRotta: { ND: 12, SD: 7 },
  livelli: {
    ND: [
      { livello: 1, da: 1, euroCr100: 16, euroCrSotto: 8 },
      { livello: 2, da: 18, euroCr100: 25, euroCrSotto: 13 },
      { livello: 3, da: 28, euroCr100: 35, euroCrSotto: 18 },
      { livello: 4, da: 38, euroCr100: 53, euroCrSotto: 27 },
      { livello: 5, da: 44, euroCr100: 74, euroCrSotto: 37 },
    ],
    SD: [
      { livello: 1, da: 1, euroCr100: 16, euroCrSotto: 8 },
      { livello: 2, da: 18, euroCr100: 25, euroCrSotto: 13 },
      { livello: 3, da: 28, euroCr100: 35, euroCrSotto: 18 },
      { livello: 4, da: 34, euroCr100: 53, euroCrSotto: 27 },
      { livello: 5, da: 41, euroCr100: 74, euroCrSotto: 37 },
    ],
  },
  arrotondamento: 'eccesso',
  regolaCrP1: 'giornaliera',
  sogliaEsitoEuro: 50,
  giorniRicorso: 14,
  settimaneRitardoFattura: 2,
  descrizioniFatturaIncentivo: ['Incentivo stagionale'],
  // DVN5, DVN6 e DLZ3 hanno fatture proprie: mai sommate a DVN1 o DLZ2. DVN5 e DVN6 solo P1 (nessuna baseline);
  // DLZ3 ha la baseline 0 sulla linea same day (vedi sopra), quindi anche il P2.
  stazioni: ['DER1', 'DER2', 'DLO2', 'DLO4', 'DLO5', 'DLZ2', 'DVN1', 'DVN5', 'DVN6', 'DLZ3'],
};
