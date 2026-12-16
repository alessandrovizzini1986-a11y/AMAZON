// Rotte che Amazon ci sta dando contro il forecast, settimana Amazon in corso (dom-sab), «mele con mele».
// Richieste del titolare: 11/12/2026 (non interessa l'avanzamento delle consegne, interessa se Amazon ci dà più o meno rotte del
// forecast) e 13/12/2026 (il lunedì non deve uscire «sotto del 90%»: si confrontano solo i giorni per cui le rotte ci sono, per
// ogni station; totale in alto e, sotto, station per station il delta di next day, same day e MFN pickup in valore e in %).
// Prompt: docs/portale/PROMPT_dati_amazon_e_forecast.md. Puro: niente rete, niente database.

import { settimanaAmazon, intervalloPeriodo, addGiorni } from '@/lib/costo-pacco/periods';

export const SOGLIA_PACCHI_DEFAULT = 10;
export type Categoria = 'next' | 'same' | 'mfn';
export const CATEGORIE: Categoria[] = ['next', 'same', 'mfn'];
export const NOMI_CATEGORIA: Record<Categoria, string> = { next: 'Next day', same: 'Same day', mfn: 'MFN pickup' };

/** Una riga = una rotta del portale (data, station, route code). `partenza` = partenza pianificata ISO UTC. */
export interface RigaRotta { data: string; stazione: string; transporter_id: string; tipo_servizio: string; pacchi_consegnati: number; partenza?: string | null }
/** Forecast per DS e giorno, già diviso nei tre tipi (next = nd − swa, mfn = swa, same = sdA + max(sdB, sdC)). */
export interface RigaForecast { data: string; stazione: string; next: number; same: number; mfn: number }

export interface Confronto { rotte: number; forecast: number; differenza: number; differenzaPct: number | null }
export type PerTipo = Record<Categoria | 'tutte', Confronto>;
export interface ConfrontoStazione extends PerTipo {
  stazione: string;            // DS, '*' = totale
  giorni: string[];            // giorni confrontati (rotte scaricate)
  mancanti: string[];          // giorni chiusi con forecast ma senza rotte scaricate: non entrano nel confronto
  /** giorni in cui le rotte sono quelle PAGATE secondo Harmony (contate come la fattura); negli altri sono quelle eseguite del giro */
  giorniHarmony: string[];
  /** negli stessi giorni di Harmony, le rotte eseguite secondo il giro (null = il giro non le ha): la differenza sono rotte fatte e non pagate, o pagate e non viste */
  eseguiteGiro: number | null;
  /** rotte pagate secondo Harmony nei suoi giorni (per metterle accanto a `eseguiteGiro`) */
  pagateHarmony: number;
}
export interface SettimanaVsForecast {
  settimana: string; da: string; a: string;
  giorni: string[];                     // giorni chiusi confrontati in almeno una station
  stazioni: ConfrontoStazione[];        // una per DS, ordinate
  totale: ConfrontoStazione;            // somma delle station, solo sui loro giorni confrontati
  oggi: { data: string; perStazione: { stazione: string; rotte: Record<Categoria, number>; forecast: Record<Categoria, number> }[] } | null;
  forecastSettimanaIntera: number;
}

export const confronto = (rotte: number, forecast: number): Confronto => ({
  rotte, forecast, differenza: rotte - forecast,
  differenzaPct: forecast ? Math.round(((rotte - forecast) / forecast) * 1000) / 10 : null,
});

/** Tipo della rotta del portale: stessa classificazione del file forecast (service type → classe), poi il nome. */
export function categoriaServizio(tipo: string, mappa: Map<string, Categoria> = new Map()): Categoria {
  const t = tipo.trim();
  const m = mappa.get(t);
  if (m) return m;
  if (/same ?day|multi-use/i.test(t)) return 'same';
  if (/\bmfn\b|pickup/i.test(t)) return 'mfn';
  return 'next';
}

/** Dalla classe del forecast (ND_*, SD_*) al tipo. ND_SWA = MFN Pickup – Large Full Van. */
export const categoriaClasse = (classe: string): Categoria => (classe.startsWith('SD_') ? 'same' : classe === 'ND_SWA' ? 'mfn' : 'next');

const oraRoma = (iso: string) => Number(new Date(iso).toLocaleString('en-GB', { hour: '2-digit', hour12: false, timeZone: 'Europe/Rome' }));
const eCargo = (tipo: string) => /cargo|bicycle/i.test(tipo);

/**
 * Rotte per giorno, station e tipo, contate come le paga Amazon e come le conta il forecast (verificato sulle fatture della
 * settimana 29/11-04/12/2026: next e MFN uguali o quasi alle rotte fatturate).
 * - Next day: rotte con un driver e più di `soglia` pacchi consegnati (via annullate e rescue minimi); cargo bike 2 blocchi = 1 rotta.
 * - MFN pickup: rotte con un driver (i pickup non consegnano pacchi).
 * - Same day: rotte con un driver; ciclo A = partenza prima delle 12 (ora di Roma), più il maggiore dei cicli del pomeriggio
 *   (B = Multi-Use, C = Sameday del pomeriggio: si paga uno dei due), la regola A + max(B, C) di fatture e forecast.
 * `assegnate` = senza la soglia dei pacchi (rotte di oggi, a metà giornata).
 */
export function rottePerGiorno(rotte: RigaRotta[], opz: { soglia?: number; mappa?: Map<string, Categoria>; assegnate?: boolean } = {}): Map<string, number> {
  const soglia = opz.soglia ?? SOGLIA_PACCHI_DEFAULT;
  const out = new Map<string, number>();
  const piu = (k: string, n: number) => out.set(k, (out.get(k) ?? 0) + n);
  const pomeriggio = new Map<string, Map<string, number>>(); // data|station -> tipo di servizio -> rotte
  for (const r of rotte) {
    if (!r.transporter_id) continue;
    const cat = categoriaServizio(r.tipo_servizio, opz.mappa);
    const g = `${r.data}|${r.stazione}`;
    if (cat === 'next') { if (opz.assegnate || r.pacchi_consegnati > soglia) piu(`${g}|next`, eCargo(r.tipo_servizio) ? 0.5 : 1); continue; }
    if (cat === 'mfn') { piu(`${g}|mfn`, 1); continue; }
    if (r.partenza && oraRoma(r.partenza) < 12) { piu(`${g}|same`, 1); continue; }
    const m = pomeriggio.get(g) ?? pomeriggio.set(g, new Map()).get(g)!;
    m.set(r.tipo_servizio.trim(), (m.get(r.tipo_servizio.trim()) ?? 0) + 1);
  }
  for (const [g, m] of pomeriggio) piu(`${g}|same`, Math.max(...m.values()));
  for (const [k, n] of out) out.set(k, Math.floor(n)); // mezzo cargo bike (un blocco solo) non fa una rotta
  return out;
}

const vuoto = (): Record<Categoria, number> => ({ next: 0, same: 0, mfn: 0 });

/**
 * Confronto della settimana Amazon in corso. Per ogni DS entrano solo i giorni chiusi (fino a ieri) con le rotte scaricate
 * (`coperti`: chiavi "data|DS"); il forecast si prende degli stessi giorni. Oggi (rotte del giro, provvisorie) sta a parte.
 * Una sola verità per giorno e DS (titolare 16/12/2026): dove c'è Harmony (`pagate`, chiave "data|DS", rotte contate come la
 * fattura) valgono le rotte che Amazon paga; dove non c'è, le rotte eseguite del giro.
 */
export function confrontoSettimana(rotte: RigaRotta[], forecast: RigaForecast[], oggi: string,
  opz: { soglia?: number; mappa?: Map<string, Categoria>; coperti: Set<string>; live?: RigaRotta[]; pagate?: Map<string, Record<Categoria, number>> }): SettimanaVsForecast {
  const sett = settimanaAmazon(oggi).etichetta;
  const { da, a } = intervalloPeriodo(sett, 'settimana_amazon');
  const ieri = addGiorni(oggi, -1);
  const fatte = rottePerGiorno(rotte.filter((r) => r.data >= da && r.data <= ieri), opz);
  const fc = forecast.filter((f) => f.data >= da && f.data <= a);
  const stazioni = [...new Set([...fc.map((f) => f.stazione), ...[...fatte.keys()].map((k) => k.split('|')[1])])].sort();
  const fAt = (d: string, s: string) => fc.filter((f) => f.data === d && f.stazione === s).reduce((t, f) => ({ next: t.next + f.next, same: t.same + f.same, mfn: t.mfn + f.mfn }), vuoto());

  const stazioni2 = [...new Set([...stazioni, ...[...(opz.pagate?.keys() ?? [])].filter((k) => k >= da && k.slice(0, 10) <= ieri).map((k) => k.split('|')[1])])].sort();
  const perStazione = stazioni2.map((s): ConfrontoStazione => {
    const r = vuoto(), f = vuoto(), giorni: string[] = [], mancanti: string[] = [], giorniHarmony: string[] = [];
    let eseguite = 0, conGiro = 0, pagateHarmony = 0;
    for (let d = da; d <= ieri && d <= a; d = addGiorni(d, 1)) {
      const fd = fAt(d, s), pagate = opz.pagate?.get(`${d}|${s}`), delGiro = opz.coperti.has(`${d}|${s}`);
      if (!pagate && !delGiro) { if (fd.next + fd.same + fd.mfn > 0) mancanti.push(d); continue; }
      giorni.push(d);
      if (pagate) {
        giorniHarmony.push(d); pagateHarmony += CATEGORIE.reduce((t, c) => t + pagate[c], 0);
        if (delGiro) { conGiro++; eseguite += CATEGORIE.reduce((t, c) => t + (fatte.get(`${d}|${s}|${c}`) ?? 0), 0); }
      }
      for (const c of CATEGORIE) { r[c] += pagate ? pagate[c] : fatte.get(`${d}|${s}|${c}`) ?? 0; f[c] += fd[c]; }
    }
    return { stazione: s, giorni, mancanti, giorniHarmony, pagateHarmony, eseguiteGiro: giorniHarmony.length && conGiro === giorniHarmony.length ? eseguite : null,
      next: confronto(r.next, f.next), same: confronto(r.same, f.same), mfn: confronto(r.mfn, f.mfn), tutte: confronto(r.next + r.same + r.mfn, f.next + f.same + f.mfn) };
  });
  const somma = (c: Categoria | 'tutte') => confronto(perStazione.reduce((t, x) => t + x[c].rotte, 0), perStazione.reduce((t, x) => t + x[c].forecast, 0));
  const totale: ConfrontoStazione = {
    stazione: '*', giorni: [...new Set(perStazione.flatMap((x) => x.giorni))].sort(), mancanti: [...new Set(perStazione.flatMap((x) => x.mancanti))].sort(),
    giorniHarmony: [...new Set(perStazione.flatMap((x) => x.giorniHarmony))].sort(), pagateHarmony: perStazione.reduce((t, x) => t + x.pagateHarmony, 0),
    eseguiteGiro: perStazione.some((x) => x.giorniHarmony.length) && perStazione.every((x) => !x.giorniHarmony.length || x.eseguiteGiro !== null) ? perStazione.reduce((t, x) => t + (x.eseguiteGiro ?? 0), 0) : null,
    next: somma('next'), same: somma('same'), mfn: somma('mfn'), tutte: somma('tutte'),
  };

  let oggiOut: SettimanaVsForecast['oggi'] = null;
  const live = (opz.live ?? []).filter((x) => x.data === oggi);
  if (live.length && oggi <= a) {
    const ass = rottePerGiorno(live, { ...opz, assegnate: true });
    const st = [...new Set([...live.map((x) => x.stazione), ...fc.filter((f) => f.data === oggi).map((f) => f.stazione)])].sort();
    oggiOut = { data: oggi, perStazione: st.map((s) => ({ stazione: s, rotte: { next: ass.get(`${oggi}|${s}|next`) ?? 0, same: ass.get(`${oggi}|${s}|same`) ?? 0, mfn: ass.get(`${oggi}|${s}|mfn`) ?? 0 }, forecast: fAt(oggi, s) })) };
  }
  return { settimana: sett, da, a, giorni: totale.giorni, stazioni: perStazione, totale, oggi: oggiOut, forecastSettimanaIntera: fc.reduce((t, f) => t + f.next + f.same + f.mfn, 0) };
}
