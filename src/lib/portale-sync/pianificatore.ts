// Pianificatore: decide COSA scaricare a ogni giro dell'agente, senza toccare la rete.
// Regole:
//  1. prima i periodi che stanno per sparire dal portale (finestra mobile: driver 53 sett., rotte 92 gg, Harmony 35 gg);
//  2. poi gli ultimi periodi (rilettura: Amazon corregge i dati nei giorni successivi);
//  3. poi lo storico mancante, dal piu' recente al piu' vecchio;
//  4. mai oltre il budget di chiamate del giro (il resto va al giro dopo);
//  5. una rilettura al giorno (titolare 20/12/2026: «mi aspetto che scarichi solo le cose nuove»): un periodo recente
//     già letto bene oggi non si rilegge in un secondo giro della stessa giornata.
// Periodi: giorno = 'YYYY-MM-DD'; settimana = settimana Amazon (dom-sab) 'YYYY-Www', come portale e fatture.

import { addGiorni, settimanaAmazon, intervalloPeriodo } from '@/lib/costo-pacco/periods';
import type { Fonte } from './catalogo';

export type Motivo = 'in_scadenza' | 'recente' | 'storico';

export interface Chiamata {
  fonte: string;
  stazione: string;
  periodi: string[];
  /** Valori da passare al portale come from/to (date o etichette settimana). */
  da: string;
  a: string;
  motivo: Motivo;
}

/** Periodi gia' sincronizzati con esito OK, per chiave `${fonte}|${stazione}`. */
export type Fatti = Map<string, Set<string>>;

const GIORNI_ALLARME_SCADENZA = 14;

/** Elenco dei periodi completi disponibili oggi sul portale per una fonte, dal piu' vecchio al piu' recente. */
export function periodiDisponibili(f: Fonte, oggi: string): string[] {
  const ieri = addGiorni(oggi, -1);
  if (f.granularita === 'giorno') {
    let primo = f.inizioStorico;
    if (f.ritenzione !== null) {
      const limite = addGiorni(oggi, -(f.ritenzione - 2)); // 2 giorni di margine dal bordo della finestra
      if (limite > primo) primo = limite;
    }
    const out: string[] = [];
    for (let d = primo; d <= ieri; d = addGiorni(d, 1)) out.push(d);
    return out;
  }
  // settimana Amazon: completa se il suo sabato e' prima di oggi
  let primoGiorno = f.inizioStorico;
  if (f.ritenzione !== null) {
    const limite = addGiorni(oggi, -7 * (f.ritenzione - 1)); // 1 settimana di margine
    if (limite > primoGiorno) primoGiorno = limite;
  }
  const out: string[] = [];
  const primaSett = settimanaAmazon(primoGiorno).etichetta;
  let { da } = intervalloPeriodo(primaSett, 'settimana_amazon');
  if (f.ritenzione !== null && da < primoGiorno) da = addGiorni(da, 7); // vicino al bordo della finestra la settimana potrebbe essere gia' parziale
  for (let d = da; addGiorni(d, 6) < oggi; d = addGiorni(d, 7)) out.push(settimanaAmazon(d).etichetta);
  return out;
}

function inScadenza(f: Fonte, periodo: string, oggi: string): boolean {
  if (f.ritenzione === null) return false;
  const inizio = f.granularita === 'giorno' ? periodo : intervalloPeriodo(periodo, 'settimana_amazon').da;
  const giorniFinestra = f.granularita === 'giorno' ? f.ritenzione : f.ritenzione * 7;
  const scade = addGiorni(inizio, giorniFinestra);
  return scade <= addGiorni(oggi, GIORNI_ALLARME_SCADENZA);
}

/** Raggruppa periodi consecutivi (nell'ordine di `tutti`) in blocchi da massimo n. */
function blocchi(periodi: string[], tutti: string[], n: number): string[][] {
  const idx = new Map(tutti.map((p, i) => [p, i]));
  const ord = [...periodi].sort((a, b) => idx.get(a)! - idx.get(b)!);
  const out: string[][] = [];
  for (const p of ord) {
    const ultimo = out[out.length - 1];
    if (ultimo && ultimo.length < n && idx.get(p)! === idx.get(ultimo[ultimo.length - 1])! + 1) ultimo.push(p);
    else out.push([p]);
  }
  return out;
}

/** `lettiOggi`: periodi già letti bene oggi (stessa forma di `fatti`): la rilettura dei recenti per oggi è già fatta. */
export function pianificaFonte(f: Fonte, stazioni: string[], fatti: Fatti, oggi: string, lettiOggi: Fatti = new Map()): Chiamata[] {
  const tutti = periodiDisponibili(f, oggi);
  const recenti = new Set(f.rilettura > 0 ? tutti.slice(-f.rilettura) : []);
  const out: Chiamata[] = [];
  for (const stazione of (f.perStazione ? stazioni : ['*'])) {
    const ok = fatti.get(`${f.id}|${stazione}`) ?? new Set<string>();
    const fattoOggi = lettiOggi.get(`${f.id}|${stazione}`) ?? new Set<string>();
    const daFare = tutti.filter(p => (recenti.has(p) && !fattoOggi.has(p)) || !ok.has(p));
    const gruppi: Record<Motivo, string[]> = { in_scadenza: [], recente: [], storico: [] };
    for (const p of daFare) {
      if (recenti.has(p)) gruppi.recente.push(p);
      else if (inScadenza(f, p, oggi)) gruppi.in_scadenza.push(p);
      else gruppi.storico.push(p);
    }
    for (const motivo of ['in_scadenza', 'recente', 'storico'] as Motivo[]) {
      let bl = blocchi(gruppi[motivo], tutti, f.maxPerChiamata);
      if (motivo === 'storico') bl = bl.reverse(); // storico: dal piu' recente al piu' vecchio
      for (const b of bl) out.push({ fonte: f.id, stazione, periodi: b, da: b[0], a: b[b.length - 1], motivo });
    }
  }
  return out;
}

const PESO_MOTIVO: Record<Motivo, number> = { in_scadenza: 0, recente: 1, storico: 2 };

/** Piano completo del giro, ordinato per urgenza e tagliato al budget di chiamate. */
export function pianificaGiro(fonti: Fonte[], stazioni: string[], fatti: Fatti, oggi: string, budget: number, lettiOggi: Fatti = new Map()): { chiamate: Chiamata[]; rimandate: number } {
  const prio = new Map(fonti.map(f => [f.id, f.priorita]));
  const tutte = fonti.flatMap(f => pianificaFonte(f, stazioni, fatti, oggi, lettiOggi));
  // sort stabile: motivo, poi priorita' fonte; dentro lo stesso gruppo resta l'ordine di pianificaFonte
  const ordinate = tutte
    .map((c, i) => ({ c, i }))
    .sort((x, y) => PESO_MOTIVO[x.c.motivo] - PESO_MOTIVO[y.c.motivo] || prio.get(x.c.fonte)! - prio.get(y.c.fonte)! || x.i - y.i)
    .map(x => x.c);
  return { chiamate: ordinate.slice(0, budget), rimandate: Math.max(0, ordinate.length - budget) };
}

/** Avvisi per il sito: dati che spariranno dal portale senza essere stati salvati. */
export function avvisiScadenza(fonti: Fonte[], stazioni: string[], fatti: Fatti, oggi: string): { fonte: string; stazione: string; periodi: string[] }[] {
  const out: { fonte: string; stazione: string; periodi: string[] }[] = [];
  for (const f of fonti) {
    if (f.ritenzione === null) continue;
    for (const s of (f.perStazione ? stazioni : ['*'])) {
      const ok = fatti.get(`${f.id}|${s}`) ?? new Set<string>();
      const mancanti = periodiDisponibili(f, oggi).filter(p => !ok.has(p) && inScadenza(f, p, oggi));
      if (mancanti.length) out.push({ fonte: f.id, stazione: s, periodi: mancanti });
    }
  }
  return out;
}
