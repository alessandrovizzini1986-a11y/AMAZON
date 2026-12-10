import { isRotta, normalizzaVoce } from "./classifica";
import { dsAmazon } from "./fatturato";

/**
 * Rotte pagate meno della tariffa (richiesta del titolare del 10/12/2026: "è un errore che costa soldi").
 *
 * Amazon paga la stessa voce (es. "Standard Parcel - Block of 9 Hours") allo stesso prezzo in tutte le station nella
 * stessa settimana. Una riga pagata meno è quasi sempre una tariffa sbagliata da contestare. Regola:
 *  - prezzo della riga = imponibile ÷ quantità;
 *  - prezzo giusto = il prezzo più pagato (pesato sulle rotte) per la stessa voce nelle ALTRE station, entro 3 giorni;
 *    se nessun'altra station la fa in quei giorni si allarga a 15 e poi a 45 giorni; senza confronto la riga non si giudica;
 *  - da contestare se il prezzo è sotto il giusto di oltre l'1% (i cambi di tariffa sono sotto l'1%: 277 → 279,28);
 *  - si giudicano solo le righe con un numero di fattura vero (INV-…) e prezzo positivo: lo storico senza numero non si
 *    può contestare riga per riga e fa solo da confronto.
 * Le "Modifiche - <rotta> - <stessa rotta>" (quantità 0) sono correzioni già arrivate: tolgono dalla differenza.
 */

export type RigaTariffa = { ds: string; data: string; descrizione: string; quantita: number; avere: number; numero: string; classe: string };
export type RottaPagataMeno = {
  ds: string; numero: string; descrizione: string; mese: string; dal: string; al: string; giorni: string[];
  rotte: number; pagato: number; giusto: number; differenza: number; corretto: number; daRecuperare: number;
};

export const SOGLIA_TARIFFA = 0.01;
const FINESTRE = [3, 15, 45];
const GIORNO = 864e5;
const t = (d: string) => Date.parse(d.slice(0, 10) + "T00:00:00Z");
const c2 = (x: number) => Math.round(x * 100) / 100;

/** "Modifiche - X - X" → X (la correzione del prezzo della rotta X), altrimenti null. */
export function rottaCorretta(descrizione: string): string | null {
  const m = /^modifiche - (.+)$/i.exec(normalizzaVoce(descrizione));
  if (!m) return null;
  const r = m[1].trim(), n = (r.length - 3) / 2;
  return Number.isInteger(n) && n > 0 && r.slice(n, n + 3) === " - " && r.slice(0, n) === r.slice(n + 3) ? r.slice(0, n) : null;
}

/** Prezzo più pagato (pesato sulle rotte) tra le righe date. */
function moda(righe: { prezzo: number; quantita: number }[]): number | null {
  const m = new Map<number, number>();
  for (const r of righe) m.set(r.prezzo, (m.get(r.prezzo) ?? 0) + r.quantita);
  let best: number | null = null, peso = -1;
  for (const [p, q] of m) if (q > peso || (q === peso && best !== null && p > best)) { best = p; peso = q; }
  return best;
}

export function rottePagateMeno(righe: RigaTariffa[]): RottaPagataMeno[] {
  type R = RigaTariffa & { ds: string; voce: string; prezzo: number; ms: number };
  const rotte: R[] = [], correzioni: { ds: string; voce: string; ms: number; avere: number }[] = [];
  for (const r of righe) {
    if (!isRotta(r.classe)) continue;
    const ds = dsAmazon(r.ds), ms = t(r.data);
    if (r.quantita > 0 && r.avere > 0) rotte.push({ ...r, ds, voce: normalizzaVoce(r.descrizione), prezzo: c2(r.avere / r.quantita), ms });
    else { const v = rottaCorretta(r.descrizione); if (v && r.avere > 0) correzioni.push({ ds, voce: v, ms, avere: r.avere }); }
  }
  const perVoce = new Map<string, R[]>();
  for (const r of rotte) (perVoce.get(r.voce) ?? perVoce.set(r.voce, []).get(r.voce)!).push(r);

  const casi = new Map<string, RottaPagataMeno & { ms: number; voce: string }>();
  for (const lista of perVoce.values()) {
    for (const r of lista) {
      if (!/^INV-/i.test(r.numero)) continue; // storico senza numero: solo confronto
      let giusto: number | null = null;
      for (const f of FINESTRE) {
        const altre = lista.filter((x) => x.ds !== r.ds && Math.abs(x.ms - r.ms) <= f * GIORNO);
        if (altre.length) { giusto = moda(altre); break; }
      }
      if (giusto === null || r.prezzo >= giusto * (1 - SOGLIA_TARIFFA)) continue;
      const k = `${r.ds}|${r.numero}|${r.voce}|${r.prezzo}`, g = r.data.slice(0, 10);
      const c = casi.get(k) ?? { ds: r.ds, numero: r.numero, descrizione: r.voce, voce: r.voce, mese: g.slice(0, 7), dal: g, al: g, giorni: [], rotte: 0, pagato: r.prezzo, giusto, differenza: 0, corretto: 0, daRecuperare: 0, ms: r.ms };
      c.dal = g < c.dal ? g : c.dal; c.al = g > c.al ? g : c.al; c.ms = Math.min(c.ms, r.ms);
      if (!c.giorni.includes(g)) c.giorni.push(g);
      c.rotte += r.quantita; c.giusto = Math.max(c.giusto, giusto); c.differenza = c2(c.differenza + (giusto - r.prezzo) * r.quantita);
      casi.set(k, c);
    }
  }
  // le correzioni già pagate da Amazon chiudono i casi più vecchi della stessa station e voce
  const lista = [...casi.values()].sort((a, b) => a.ms - b.ms);
  for (const corr of correzioni.sort((a, b) => a.ms - b.ms)) {
    let resto = corr.avere;
    for (const c of lista) {
      if (resto <= 0) break;
      if (c.ds !== corr.ds || c.voce !== corr.voce || c.ms > corr.ms) continue;
      const presa = Math.min(resto, c.differenza - c.corretto);
      c.corretto = c2(c.corretto + presa); resto = c2(resto - presa);
    }
  }
  return lista.map(({ ms: _ms, voce: _v, ...c }) => ({ ...c, giorni: c.giorni.sort(), daRecuperare: c2(c.differenza - c.corretto) }))
    .sort((a, b) => b.dal.localeCompare(a.dal) || a.ds.localeCompare(b.ds));
}

/** Chiave stabile del caso (per "gestito" e per gli avvisi). */
export const chiaveTariffa = (x: { numero: string; descrizione: string; pagato: number }) => `${x.numero}|${x.descrizione}|${x.pagato.toFixed(2)}`;
