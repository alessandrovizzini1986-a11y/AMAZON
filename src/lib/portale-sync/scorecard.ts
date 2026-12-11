// Estrazione dati dal TESTO della scorecard PDF settimanale (IT-PROF-<STAZ>-Week<NN>-DSP-Scorecard-3.0.pdf).
// L'agente scarica il PDF in memoria dall'URL S3 prefirmato, estrae il testo (pdfjs-dist), chiama estraiScorecard()
// e invia al sito SOLO l'oggetto risultante. Il PDF non viene mai scritto su disco ne' inviato.
//
// ATTENZIONE: le etichette qui sotto sono ricavate dalla lettura dei PDF W49 2026 (thread scorecard), non dal testo
// grezzo estratto da pdfjs. In Fase 0 Claude Code deve generare il testo reale di 2-3 PDF (`npm run agente -- --dump-scorecard`),
// salvarlo come fixture LOCALE (contiene nomi driver: mai committarlo) e tarare le regex finche' i test passano.

export interface Scorecard {
  stazione: string | null;
  settimana: string | null;      // 'YYYY-Www' (settimana Amazon)
  punteggio: number | null;      // overall score 0-100
  tier: string | null;           // Fantastic+, Fantastic, Great, Fair, Poor
  rankStazione: number | null;   // posizione del DSP nella stazione (solo PDF)
  boc: string | null;            // Breach of Contract: None / Not in Compliance (solo PDF)
  cas: string | null;            // Comprehensive Audit Score: In Compliance / ... (solo PDF)
  sicurezzaCompliance: number | null;
  qualita: number | null;
  metriche: Record<string, number | null>; // DCR, DSC_DPMO, LOR_DPMO, CDF_DPMO, CE_DPMO, POD, CC, VSA, DVIC
  soglie: Record<string, { target: number | null; minimo: number | null }>;
  campiMancanti: string[];
}

/** '1.418' o '1,418' o '97,64%' -> numero. Formato PDF Amazon: punto decimale, virgola migliaia (da verificare). */
export function numero(s: string | undefined | null): number | null {
  if (s == null) return null;
  const t = s.replace(/[%\s]/g, '');
  if (!t) return null;
  // se ci sono sia . che , l'ultimo separatore e' il decimale
  const ultimo = Math.max(t.lastIndexOf('.'), t.lastIndexOf(','));
  let norm = t;
  if (t.includes('.') && t.includes(',')) norm = t.slice(0, ultimo).replace(/[.,]/g, '') + '.' + t.slice(ultimo + 1);
  else if (t.includes(',')) norm = t.replace(',', '.');
  const n = Number(norm);
  return Number.isFinite(n) ? n : null;
}

const NUM = '(-?[\\d.,]+)';
const TIERS = '(Fantastic\\s*\\+|Fantastic|Great|Fair|Poor)';

const METRICHE: Record<string, RegExp> = {
  DCR: new RegExp(`Delivery Completion Rate[^\\d]{0,40}${NUM}\\s*%`, 'i'),
  DSC_DPMO: new RegExp(`(?:Delivered Not Received|DSC)[^\\d]{0,40}DPMO[^\\d]{0,10}${NUM}|DSC DPMO[^\\d]{0,20}${NUM}`, 'i'),
  LOR_DPMO: new RegExp(`(?:Lost on Road|LoR)[^\\d]{0,40}${NUM}`, 'i'),
  CDF_DPMO: new RegExp(`(?:Customer Delivery Feedback|CDF)[^\\d]{0,40}${NUM}`, 'i'),
  CE_DPMO: new RegExp(`(?:Customer Escalation)[^\\d]{0,40}${NUM}`, 'i'),
  POD: new RegExp(`(?:Photo[- ]On[- ]Delivery|POD)[^\\d]{0,40}${NUM}\\s*%`, 'i'),
  CC: new RegExp(`Contact Compliance[^\\d]{0,40}${NUM}\\s*%`, 'i'),
  VSA: new RegExp(`(?:Vehicle Safety Audit|VSA)[^\\d]{0,40}${NUM}\\s*%`, 'i'),
  DVIC: new RegExp(`DVIC[^\\d]{0,40}${NUM}\\s*%`, 'i'),
};

const SOGLIE_ETICHETTE: Record<string, string> = {
  Scorecard: 'Scorecard', VSA: 'VSA', FICO: 'FICO', DVIC: 'DVIC', Speeding: 'Speeding', CE_DPMO: 'Customer Escalation',
  CDF_DPMO: 'CDF', RouteReliability: 'Route Reliability', DCR: 'DCR', DSC_DPMO: 'DSC', POD: 'POD', CC: 'Contact Compliance', LOR_DPMO: 'LoR',
};

const trova = (re: RegExp, t: string) => { const m = re.exec(t); return m ? (m.slice(1).find(x => x !== undefined) ?? null) : null; };

export function estraiScorecard(testo: string, nomeFile?: string): Scorecard {
  const t = testo.replace(/ /g, ' ').replace(/[ \t]+/g, ' ');
  const mancanti: string[] = [];
  const f = nomeFile ? /IT-[A-Z0-9]+-([A-Z0-9]{3,5})-Week(\d{1,2})/i.exec(nomeFile) : null;
  const annoM = /\b(20\d{2})\b/.exec(t);
  const settM = trova(/Week\s*(\d{1,2})/i, t) ?? f?.[2] ?? null;
  const stazione = f?.[1]?.toUpperCase() ?? trova(/\b(D[A-Z]{2}\d)\b/, t);
  const settimana = settM && annoM ? `${annoM[1]}-W${settM.padStart(2, '0')}` : null;

  const punteggio = numero(trova(new RegExp(`Overall (?:Standing|Score)[^\\d]{0,40}${NUM}`, 'i'), t));
  const tier = trova(new RegExp(`Overall (?:Standing|Score)[^\\n]{0,60}?${TIERS}`, 'i'), t)?.replace(/\s+/g, '') ?? null;
  const rank = numero(trova(/^.*\bRank\b.*?(\d{1,2})\s*$/im, t));
  const boc = trova(/Breach of Contract(?:\s*\(BOC\))?[\s:|-]*(None|Not in Compliance|In Compliance)/i, t);
  const cas = trova(/(?:Comprehensive Audit Score(?:\s*\(CAS\))?|\bCAS\b)[\s:|-]*(In Compliance|Not in Compliance|None)/i, t);
  const sic = numero(trova(new RegExp(`Safety and Compliance[^\\d]{0,40}${NUM}`, 'i'), t));
  const qual = numero(trova(new RegExp(`(?:Quality|Delivery Quality)[^\\d]{0,40}${NUM}`, 'i'), t));

  const metriche: Record<string, number | null> = {};
  for (const [k, re] of Object.entries(METRICHE)) { metriche[k] = numero(trova(re, t)); if (metriche[k] === null) mancanti.push(k); }

  const soglie: Scorecard['soglie'] = {};
  const sezione = /Performance Standards([\s\S]{0,4000})/i.exec(t)?.[1] ?? '';
  for (const [k, et] of Object.entries(SOGLIE_ETICHETTE)) {
    const m = new RegExp(`${et}[^\\d\\n]{0,40}${NUM}%?[^\\d\\n]{1,20}${NUM}`, 'i').exec(sezione);
    soglie[k] = { target: numero(m?.[1]), minimo: numero(m?.[2]) };
  }

  const base = { stazione, settimana, punteggio, tier, rankStazione: rank, boc, cas, sicurezzaCompliance: sic, qualita: qual };
  for (const [k, v] of Object.entries(base)) if (v === null) mancanti.push(k);
  return { ...base, metriche, soglie, campiMancanti: mancanti };
}

/** Il sito deve rifiutare (e segnalare) una scorecard con troppi buchi invece di salvarla a meta'. */
export const scorecardAffidabile = (s: Scorecard) =>
  s.stazione !== null && s.settimana !== null && s.punteggio !== null && s.tier !== null && s.campiMancanti.length <= 3;
