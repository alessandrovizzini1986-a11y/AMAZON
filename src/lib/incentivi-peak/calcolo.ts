import { addGiorni, parseData, settimanaAmazon } from '@/lib/costo-pacco/periods';
import type { CrGiorno, Fonte, Linea, ParametriPeak, RigaCalcolo, RotteGiorno } from './tipi';

/** Domenica di inizio della settimana Amazon che contiene il giorno. */
export const inizioSettimana = (data: string) => addGiorni(data, -parseData(data).getUTCDay());

/** Arrotondamento del fattore di adeguamento. round(...,6) evita errori di virgola mobile (es. 41,0000000001). */
export function arrotonda(x: number, modo: ParametriPeak['arrotondamento']): number {
  const y = Math.round(x * 1e6) / 1e6;
  return modo === 'eccesso' ? Math.ceil(y) : modo === 'difetto' ? Math.floor(y) : Math.round(y);
}

export function livelloDa(fattore: number, linea: Linea, p: ParametriPeak): number {
  const f = arrotonda(fattore, p.arrotondamento);
  if (f < 1) return 0;
  let liv = 0;
  for (const l of p.livelli[linea]) if (f >= l.da) liv = l.livello;
  return liv;
}

const r2 = (x: number) => Math.round(x * 100) / 100;

export interface OpzioniCalcolo {
  /** Se manca il dato CR del giorno: true = assume 100% (default, con avviso). */
  crMancanteE100?: boolean;
}

/** Calcolo settimanale P1 + P2 per DS e linea: stessi passaggi del foglio "Calcolo" dell'Excel e dell'esempio Amazon
 *  (Peak_Examples_Incremental_Routes). Restituisce una riga per settimana x DS x linea con almeno un giorno lavorato. */
export function calcolaPeak(rotte: RotteGiorno[], p: ParametriPeak, cr: CrGiorno[] = [], o: OpzioniCalcolo = {}): RigaCalcolo[] {
  const crMap = new Map(cr.map(c => [`${c.data}|${c.ds}|${c.linea}`, c.cr100]));
  const gruppi = new Map<string, RotteGiorno[]>();
  for (const r of rotte) {
    if (!p.stazioni.includes(r.ds)) continue;
    const inP2 = r.data >= p.p2.da && r.data <= p.p2.a;
    const inP1 = r.data >= p.p1.da && r.data <= p.p1.a;
    if (!inP1 && !inP2) continue;
    const k = `${inizioSettimana(r.data)}|${r.ds}|${r.linea}`;
    (gruppi.get(k) ?? gruppi.set(k, []).get(k)!).push(r);
  }
  const out: RigaCalcolo[] = [];
  for (const [k, giorni] of gruppi) {
    const [inizio, ds, linea] = k.split('|') as [string, string, Linea];
    const chiave = `${ds} ${linea}`;
    const avvisi: string[] = [];
    const base = p.baseline[chiave] ?? null;
    const isCr100 = (d: string) => {
      const v = crMap.get(`${d}|${ds}|${linea}`);
      if (v === undefined) { if (o.crMancanteE100 === false) return false; return true; }
      return v;
    };
    const crMancanti = giorni.filter(g => g.rotte > 0 && !crMap.has(`${g.data}|${ds}|${linea}`)).length;
    if (crMancanti > 0) avvisi.push(`CR non disponibile per ${crMancanti} giorni: assunta 100%`);

    // P2: solo giorni nel periodo P2 con rotte > 0
    const p2g = giorni.filter(g => g.data >= p.p2.da && g.data <= p.p2.a && g.rotte > 0);
    const giorniLavorati = p2g.length;
    const rotteSettimana = p2g.reduce((s, g) => s + g.rotte, 0);
    const media = giorniLavorati ? rotteSettimana / giorniLavorati : 0;
    let fattore: number | null = null, livello = 0, euroCr100 = 0, euroCrSotto = 0;
    if (base === null) avvisi.push('Baseline mancante: P2 non calcolabile (solo P1)');
    else if (giorniLavorati) {
      fattore = media - base;
      livello = livelloDa(fattore, linea, p);
      const L = p.livelli[linea].find(l => l.livello === livello);
      euroCr100 = L?.euroCr100 ?? 0; euroCrSotto = L?.euroCrSotto ?? 0;
    }
    const g100 = p2g.filter(g => isCr100(g.data)), gSotto = p2g.filter(g => !isCr100(g.data));
    const rotteCr100 = g100.reduce((s, g) => s + g.rotte, 0), rotteCrSotto = gSotto.reduce((s, g) => s + g.rotte, 0);
    const incrementaliCr100 = base === null ? 0 : Math.max(0, rotteCr100 - base * g100.length);
    const incrementaliCrSotto = base === null ? 0 : Math.max(0, rotteCrSotto - base * gSotto.length);
    const p2 = livello ? incrementaliCr100 * euroCr100 + incrementaliCrSotto * euroCrSotto : 0;

    // P1: giorni nel periodo P1, CR 100% (regola giornaliera) o tutta la settimana azzerata se un giorno < 100% (settimanale)
    const p1g = giorni.filter(g => g.data >= p.p1.da && g.data <= p.p1.a && g.rotte > 0);
    const unGiornoSotto = p1g.some(g => !isCr100(g.data));
    const rotteP1 = p.regolaCrP1 === 'settimanale' && unGiornoSotto ? 0 : p1g.filter(g => isCr100(g.data)).reduce((s, g) => s + g.rotte, 0);
    const p1 = rotteP1 * p.p1EuroRotta[linea];

    // Distanza dai livelli (solo P2, ipotesi: stessi giorni lavorati)
    let su: number | null = null, giu: number | null = null;
    if (base !== null && giorniLavorati) {
      const soglie = p.livelli[linea];
      const next = soglie.find(l => l.livello === livello + 1);
      // fattore arrotondato per eccesso >= t  <=>  media - base > t - 1  <=>  rotte > (base + t - 1) * giorni
      const minimoPer = (t: number) => Math.floor((base + t - 1) * giorniLavorati + 1e-9) + 1;
      if (next && p.arrotondamento === 'eccesso') su = minimoPer(next.da) - rotteSettimana;
      const cur = soglie.find(l => l.livello === livello);
      if (cur && p.arrotondamento === 'eccesso') giu = rotteSettimana - minimoPer(cur.da) + 1;
    }

    const fonti = new Set(giorni.map(g => g.fonte));
    const fonte: Fonte | 'misto' = fonti.size === 1 ? [...fonti][0] : 'misto';
    if (fonte !== 'fattura') avvisi.push(fonte === 'misto' ? 'Settimana in parte da forecast/portale: stima' : `Rotte da ${fonte}: stima`);

    out.push({
      settimana: settimanaAmazon(inizio).etichetta, inizio, ds, linea, chiave, fonte,
      giorniLavorati, rotteSettimana, media: r2(media), baseline: base, fattore: fattore === null ? null : r2(fattore), livello,
      euroCr100, euroCrSotto,
      giorniCr100: g100.length, rotteCr100, incrementaliCr100,
      giorniCrSotto: gSotto.length, rotteCrSotto, incrementaliCrSotto,
      p2: r2(p2), rotteP1, p1: r2(p1), totale: r2(p1 + p2),
      rottePerLivelloSu: su, rottePerLivelloGiu: giu, avvisi,
    });
  }
  return out.sort((a, b) => (a.inizio + a.ds + a.linea).localeCompare(b.inizio + b.ds + b.linea));
}

/** Totali per settimana x DS (ND + SD), come il foglio Verifica. */
export function totaliSettimanaDs(righe: RigaCalcolo[]) {
  const m = new Map<string, { settimana: string; inizio: string; ds: string; p1: number; p2: number; totale: number; fonti: Set<string> }>();
  for (const r of righe) {
    const k = `${r.inizio}|${r.ds}`;
    const c = m.get(k) ?? { settimana: r.settimana, inizio: r.inizio, ds: r.ds, p1: 0, p2: 0, totale: 0, fonti: new Set<string>() };
    c.p1 = r2(c.p1 + r.p1); c.p2 = r2(c.p2 + r.p2); c.totale = r2(c.totale + r.totale); c.fonti.add(r.fonte);
    m.set(k, c);
  }
  return [...m.values()].map(x => ({ ...x, fonte: (x.fonti.size === 1 ? [...x.fonti][0] : 'misto') as Fonte | 'misto' }))
    .sort((a, b) => (a.inizio + a.ds).localeCompare(b.inizio + b.ds));
}

/** Ripartizione per giorno, per viste a mese di calendario e settimana ISO.
 *  P1: esatto per giorno. P2: importo settimanale ripartito sui giorni in proporzione alle rotte del giorno (nel P2). */
export function ripartisciPerGiorno(righe: RigaCalcolo[], rotte: RotteGiorno[], p: ParametriPeak, cr: CrGiorno[] = []) {
  const crMap = new Map(cr.map(c => [`${c.data}|${c.ds}|${c.linea}`, c.cr100]));
  const idx = new Map(righe.map(r => [`${r.inizio}|${r.ds}|${r.linea}`, r]));
  const out: { data: string; ds: string; linea: Linea; rotte: number; p1: number; p2: number }[] = [];
  for (const g of rotte) {
    const r = idx.get(`${inizioSettimana(g.data)}|${g.ds}|${g.linea}`);
    if (!r || g.rotte <= 0) continue;
    const inP1 = g.data >= p.p1.da && g.data <= p.p1.a, inP2 = g.data >= p.p2.da && g.data <= p.p2.a;
    const ok = crMap.get(`${g.data}|${g.ds}|${g.linea}`) ?? true;
    const p1 = inP1 && r.rotteP1 > 0 && ok ? g.rotte * p.p1EuroRotta[g.linea] : 0;
    const p2 = inP2 && r.rotteSettimana > 0 ? (r.p2 * g.rotte) / r.rotteSettimana : 0;
    out.push({ data: g.data, ds: g.ds, linea: g.linea, rotte: g.rotte, p1, p2 });
  }
  return out;
}
