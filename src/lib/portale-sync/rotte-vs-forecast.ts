// Rotte che Amazon ci sta dando contro il forecast, settimana Amazon in corso (dom-sab), «mele con mele».
// Richieste del titolare: 11/12/2026 (non interessa l'avanzamento delle consegne, interessa se Amazon ci dà più o meno rotte del
// forecast) e 13/12/2026 (il lunedì non deve uscire «sotto del 90%»: si confrontano solo i giorni per cui le rotte ci sono, per
// ogni station; totale in alto e, sotto, station per station il delta di next day, same day e MFN pickup in valore e in %).
// Prompt: docs/portale/PROMPT_dati_amazon_e_forecast.md. Puro: niente rete, niente database.

import { settimanaAmazon, intervalloPeriodo, addGiorni } from '@/lib/costo-pacco/periods';
import { classifica } from '@/domain/fatture/classifica';

export const SOGLIA_PACCHI_DEFAULT = 10;
export type Categoria = 'next' | 'same' | 'mfn';
export const CATEGORIE: Categoria[] = ['next', 'same', 'mfn'];
export const NOMI_CATEGORIA: Record<Categoria, string> = { next: 'Next day', same: 'Same day', mfn: 'MFN pickup' };

/** Una riga = una rotta del portale (data, station, route code). `partenza` = partenza pianificata ISO UTC. */
export interface RigaRotta { data: string; stazione: string; transporter_id: string; tipo_servizio: string; pacchi_consegnati: number; partenza?: string | null; /** rotte di oggi: pacchi ancora da consegnare */ pacchi_rimanenti?: number; /** rotte di oggi: quando il giro ha letto la rotta (ISO) */ letta?: string | null }
/** Forecast per DS e giorno, già diviso nei tre tipi (next = nd − swa, mfn = swa, same = sdA + max(sdB, sdC)). */
export interface RigaForecast { data: string; stazione: string; next: number; same: number; mfn: number; /** dentro `next`: le rotte in cargo bike che Amazon prevede (il Micro Oversize nel forecast non c'è) */ cargo?: number }

export interface Confronto { rotte: number; forecast: number; differenza: number; differenzaPct: number | null }
export type PerTipo = Record<Categoria | 'tutte', Confronto>;
/** Un giorno confrontato di una DS (o di tutte): le rotte e il forecast che entrano nei totali, tipo per tipo. */
export interface GiornoConfronto { data: string; fonte: 'harmony' | 'giro' | 'misto'; rotte: Record<Categoria, number>; forecast: Record<Categoria, number>; /** dentro `rotte.next`: cargo bike (2 blocchi = 1 rotta) e Micro Oversize, che hanno una tariffa loro */ dentroNext: DentroNext; /** dentro `forecast.next`: il cargo bike previsto */ forecastCargo: number }
/** Le rotte dentro le next che hanno una tariffa loro. */
export type DentroNext = { cargo: number; micro: number };
export interface ConfrontoStazione extends PerTipo {
  /** i giorni confrontati uno per uno: sommati danno i totali della riga (nel totale: somma delle DS per giorno) */
  dettaglio: GiornoConfronto[];
  stazione: string;            // DS, '*' = totale
  giorni: string[];            // giorni confrontati (rotte scaricate)
  mancanti: string[];          // giorni chiusi con forecast ma senza rotte scaricate: non entrano nel confronto
  /** giorni in cui le rotte sono quelle PAGATE secondo Harmony (contate come la fattura); negli altri sono quelle eseguite del giro */
  giorniHarmony: string[];
  /** negli stessi giorni di Harmony, le rotte eseguite secondo il giro (null = il giro non le ha): la differenza sono rotte fatte e non pagate, o pagate e non viste */
  eseguiteGiro: number | null;
  /** rotte pagate secondo Harmony nei suoi giorni (per metterle accanto a `eseguiteGiro`) */
  pagateHarmony: number;
  /** tra le next, quante hanno un tipo di servizio non riconosciuto (solo nei giorni del giro: Harmony le ha già fuori dalle rotte) */
  ignote?: number;
  /** dentro le next dei giorni confrontati: cargo bike e Micro Oversize (hanno una tariffa loro), e il cargo bike previsto da Amazon */
  dentroNext: DentroNext; forecastCargo: number;
}
export interface SettimanaVsForecast {
  settimana: string; da: string; a: string;
  giorni: string[];                     // giorni chiusi confrontati in almeno una station
  stazioni: ConfrontoStazione[];        // una per DS, ordinate
  totale: ConfrontoStazione;            // somma delle station, solo sui loro giorni confrontati
  oggi: { data: string; perStazione: { stazione: string; rotte: Record<Categoria, number>; forecast: Record<Categoria, number>; /** tra le next, quante hanno un tipo non riconosciuto */ ignote?: number; /** dentro le next: cargo bike e Micro Oversize, e il cargo bike previsto */ dentroNext?: DentroNext; forecastCargo?: number; /** tra le rotte contate, quante non avevano ancora l'autista sul portale quando il giro le ha lette */ daAssegnare?: number }[] } | null;
  forecastSettimanaIntera: number;
  /** tutti i giorni della settimana, per il grafico: nei giorni confrontati rotte e forecast delle stesse DS; negli altri il forecast di tutte le station e le rotte vuote (oggi: quelle in programma, provvisorie). null = non c'è, mai zero */
  grafico: { data: string; forecast: number | null; rotte: number | null; stato: 'chiuso' | 'manca' | 'oggi' | 'futuro'; /** DS con il forecast ma senza le rotte scaricate in un giorno chiuso: restano fuori dalle due colonne di quel giorno */ senza?: string[] }[];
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

/**
 * Un tipo di servizio che il sito riconosce: è nel file del forecast, o si chiama same day o MFN pickup, o le fatture lo conoscono
 * come rotta next day. Gli altri (di solito il tipo vuoto) `categoriaServizio` li conta tra le next: il connettore li dà a parte
 * come «altro» (titolare 21/12/2026: «se una rotta non ha un tipo riconosciuto, non metterla in nessuno dei tre»).
 */
export function tipoRiconosciuto(tipo: string, mappa: Map<string, Categoria> = new Map()): boolean {
  const t = tipo.trim();
  if (!t) return false;
  if (mappa.has(t) || /same ?day|multi-use/i.test(t) || /\bmfn\b|pickup/i.test(t)) return true;
  return classifica(t).startsWith('ND_');
}

/** Dalla classe del forecast (ND_*, SD_*) al tipo. ND_SWA = MFN Pickup – Large Full Van. */
export const categoriaClasse = (classe: string): Categoria => (classe.startsWith('SD_') ? 'same' : classe === 'ND_SWA' ? 'mfn' : 'next');

const oraRoma = (iso: string) => Number(new Date(iso).toLocaleString('en-GB', { hour: '2-digit', hour12: false, timeZone: 'Europe/Rome' }));
const eCargo = (tipo: string) => /cargo|bicycle/i.test(tipo);
const eMicro = (tipo: string) => /micro oversize/i.test(tipo);

/**
 * Rotte per giorno, station e tipo, contate come le paga Amazon e come le conta il forecast (verificato sulle fatture della
 * settimana 29/11-04/12/2026: next e MFN uguali o quasi alle rotte fatturate).
 * - Next day: rotte con un driver e più di `soglia` pacchi consegnati (via annullate e rescue minimi); cargo bike 2 blocchi = 1 rotta.
 * - MFN pickup: rotte con un driver (i pickup non consegnano pacchi).
 * - Same day: rotte con un driver; ciclo A = partenza prima delle 12 (ora di Roma), più il maggiore dei cicli del pomeriggio
 *   (B = Multi-Use, C = Sameday del pomeriggio: si paga uno dei due), la regola A + max(B, C) di fatture e forecast.
 * `assegnate` = senza la soglia dei pacchi (rotte di oggi, a metà giornata). Oggi conta anche una rotta ancora senza driver
 * se è in programma e non è ancora partita (`inProgramma`): il secondo giro di partenze prende l'autista sul portale poco
 * prima di uscire, e un giro del portale fatto la mattina lo trovava a zero (titolare 22/12/2026: DER2 «uscita con 74 rotte»,
 * il sito ne contava 62). Una next senza driver deve avere più di `soglia` pacchi da consegnare; una rotta senza driver con
 * l'orario di partenza già passato non conta (non è uscita).
 */
/** Una rotta di oggi ancora senza driver, ma in programma: parte dopo il momento in cui il giro l'ha letta. */
export const inProgramma = (r: RigaRotta) => !!r.partenza && !!r.letta && Date.parse(r.partenza) > Date.parse(r.letta);

export function rottePerGiorno(rotte: RigaRotta[], opz: { soglia?: number; mappa?: Map<string, Categoria>; assegnate?: boolean; /** se c'è, si riempie con le rotte contate tra le next che hanno un tipo non riconosciuto, per "data|station" */ ignote?: Map<string, number>; /** se c'è, si riempie con cargo bike e Micro Oversize contati dentro le next, per "data|station" */ dentro?: Map<string, DentroNext> } = {}): Map<string, number> {
  const soglia = opz.soglia ?? SOGLIA_PACCHI_DEFAULT;
  const out = new Map<string, number>();
  const piu = (k: string, n: number) => out.set(k, (out.get(k) ?? 0) + n);
  const pomeriggio = new Map<string, Map<string, number>>(); // data|station -> tipo di servizio -> rotte
  for (const r of rotte) {
    const senzaDriver = !r.transporter_id;
    if (senzaDriver && !(opz.assegnate && inProgramma(r))) continue;
    const cat = categoriaServizio(r.tipo_servizio, opz.mappa);
    const g = `${r.data}|${r.stazione}`;
    if (cat === 'next') {
      if (senzaDriver ? r.pacchi_consegnati + (r.pacchi_rimanenti ?? 0) > soglia : opz.assegnate || r.pacchi_consegnati > soglia) {
        piu(`${g}|next`, eCargo(r.tipo_servizio) ? 0.5 : 1);
        if (opz.dentro && (eCargo(r.tipo_servizio) || eMicro(r.tipo_servizio))) { const x = opz.dentro.get(g) ?? opz.dentro.set(g, { cargo: 0, micro: 0 }).get(g)!; if (eCargo(r.tipo_servizio)) x.cargo += 0.5; else x.micro += 1; }
        if (opz.ignote && !tipoRiconosciuto(r.tipo_servizio, opz.mappa)) opz.ignote.set(g, (opz.ignote.get(g) ?? 0) + 1);
      }
      continue;
    }
    if (cat === 'mfn') { piu(`${g}|mfn`, 1); continue; }
    if (r.partenza && oraRoma(r.partenza) < 12) { piu(`${g}|same`, 1); continue; }
    const m = pomeriggio.get(g) ?? pomeriggio.set(g, new Map()).get(g)!;
    m.set(r.tipo_servizio.trim(), (m.get(r.tipo_servizio.trim()) ?? 0) + 1);
  }
  for (const [g, m] of pomeriggio) piu(`${g}|same`, Math.max(...m.values()));
  for (const [k, n] of out) out.set(k, Math.floor(n)); // mezzo cargo bike (un blocco solo) non fa una rotta
  if (opz.dentro) for (const x of opz.dentro.values()) x.cargo = Math.floor(x.cargo); // stesso arrotondamento: next − cargo − micro resta il numero delle next a blocco pieno
  return out;
}

const vuoto = (): Record<Categoria, number> => ({ next: 0, same: 0, mfn: 0 });

/**
 * Confronto della settimana Amazon in corso. Per ogni DS entrano solo i giorni chiusi (fino a ieri) con le rotte scaricate
 * (`coperti`: chiavi "data|DS"); il forecast si prende degli stessi giorni. Oggi (rotte del giro, provvisorie) sta a parte.
 * Una sola verità per giorno e DS (titolare 16/12/2026): dove c'è Harmony (`pagate`, chiave "data|DS", rotte contate come la
 * fattura) valgono le rotte che Amazon paga; dove non c'è, le rotte eseguite del giro.
 */
/** Le rotte di oggi (in programma, provvisorie, fuori dai totali) di una DS o, senza DS, di tutte: null se oggi non c'è. */
export type OggiProvvisorio = { data: string; rotte: Record<Categoria, number>; forecast: Record<Categoria, number> };
export function oggiDi(oggi: SettimanaVsForecast['oggi'], stazione?: string): OggiProvvisorio | null {
  if (!oggi) return null;
  const righe = stazione ? oggi.perStazione.filter((x) => x.stazione === stazione) : oggi.perStazione;
  if (!righe.length) return null;
  const somma = (k: 'rotte' | 'forecast') => righe.reduce((t, x) => ({ next: t.next + x[k].next, same: t.same + x[k].same, mfn: t.mfn + x[k].mfn }), { next: 0, same: 0, mfn: 0 });
  return { data: oggi.data, rotte: somma('rotte'), forecast: somma('forecast') };
}

/** I giorni di più DS sommati giorno per giorno: la fonte è «misto» se nello stesso giorno una DS ha Harmony e un'altra il giro. */
export function perGiorno(stazioni: Pick<ConfrontoStazione, 'dettaglio'>[]): GiornoConfronto[] {
  const m = new Map<string, GiornoConfronto>();
  for (const g of stazioni.flatMap((x) => x.dettaglio)) {
    const t = m.get(g.data);
    if (!t) { m.set(g.data, { data: g.data, fonte: g.fonte, rotte: { ...g.rotte }, forecast: { ...g.forecast }, dentroNext: { ...g.dentroNext }, forecastCargo: g.forecastCargo }); continue; }
    if (t.fonte !== g.fonte) t.fonte = 'misto';
    t.dentroNext.cargo += g.dentroNext.cargo; t.dentroNext.micro += g.dentroNext.micro; t.forecastCargo += g.forecastCargo;
    for (const c of CATEGORIE) { t.rotte[c] += g.rotte[c]; t.forecast[c] += g.forecast[c]; }
  }
  return [...m.values()].sort((a, b) => a.data.localeCompare(b.data));
}

export function confrontoSettimana(rotte: RigaRotta[], forecast: RigaForecast[], oggi: string,
  opz: { soglia?: number; mappa?: Map<string, Categoria>; coperti: Set<string>; live?: RigaRotta[]; pagate?: Map<string, Record<Categoria, number> & Partial<DentroNext>>; /** una settimana Amazon già passata, al posto di quella di `oggi` */ settimana?: string }): SettimanaVsForecast {
  const sett = opz.settimana ?? settimanaAmazon(oggi).etichetta;
  const { da, a } = intervalloPeriodo(sett, 'settimana_amazon');
  const ieri = addGiorni(oggi, -1);
  const ignoteFatte = new Map<string, number>(), ignoteOggi = new Map<string, number>(), dentroFatte = new Map<string, DentroNext>();
  const fatte = rottePerGiorno(rotte.filter((r) => r.data >= da && r.data <= ieri), { ...opz, ignote: ignoteFatte, dentro: dentroFatte });
  const fc = forecast.filter((f) => f.data >= da && f.data <= a);
  const stazioni = [...new Set([...fc.map((f) => f.stazione), ...[...fatte.keys()].map((k) => k.split('|')[1])])].sort();
  const fCargo = (d: string, s: string) => fc.filter((f) => f.data === d && f.stazione === s).reduce((t, f) => t + (f.cargo ?? 0), 0);
  const fAt = (d: string, s: string) => fc.filter((f) => f.data === d && f.stazione === s).reduce((t, f) => ({ next: t.next + f.next, same: t.same + f.same, mfn: t.mfn + f.mfn }), vuoto());

  const stazioni2 = [...new Set([...stazioni, ...[...(opz.pagate?.keys() ?? [])].filter((k) => k >= da && k.slice(0, 10) <= ieri).map((k) => k.split('|')[1])])].sort();
  const perStazione = stazioni2.map((s): ConfrontoStazione => {
    const r = vuoto(), f = vuoto(), giorni: string[] = [], mancanti: string[] = [], giorniHarmony: string[] = [], dettaglio: GiornoConfronto[] = [], dentroNext = { cargo: 0, micro: 0 };
    let forecastCargo = 0;
    let eseguite = 0, conGiro = 0, pagateHarmony = 0, ignote = 0;
    for (let d = da; d <= ieri && d <= a; d = addGiorni(d, 1)) {
      const fd = fAt(d, s), pagate = opz.pagate?.get(`${d}|${s}`), delGiro = opz.coperti.has(`${d}|${s}`);
      if (!pagate && !delGiro) { if (fd.next + fd.same + fd.mfn > 0) mancanti.push(d); continue; }
      giorni.push(d);
      if (pagate) {
        giorniHarmony.push(d); pagateHarmony += CATEGORIE.reduce((t, c) => t + pagate[c], 0);
        if (delGiro) { conGiro++; eseguite += CATEGORIE.reduce((t, c) => t + (fatte.get(`${d}|${s}|${c}`) ?? 0), 0); }
      }
      if (!pagate) ignote += ignoteFatte.get(`${d}|${s}`) ?? 0;
      const rd = vuoto();
      for (const c of CATEGORIE) { rd[c] = pagate ? pagate[c] : fatte.get(`${d}|${s}|${c}`) ?? 0; r[c] += rd[c]; f[c] += fd[c]; }
      const dn = pagate ? { cargo: pagate.cargo ?? 0, micro: pagate.micro ?? 0 } : dentroFatte.get(`${d}|${s}`) ?? { cargo: 0, micro: 0 };
      const fcg = fCargo(d, s);
      dentroNext.cargo += dn.cargo; dentroNext.micro += dn.micro; forecastCargo += fcg;
      dettaglio.push({ data: d, fonte: pagate ? 'harmony' : 'giro', rotte: rd, forecast: fd, dentroNext: { ...dn }, forecastCargo: fcg });
    }
    return { stazione: s, giorni, mancanti, giorniHarmony, pagateHarmony, dettaglio, ignote, dentroNext, forecastCargo, eseguiteGiro: giorniHarmony.length && conGiro === giorniHarmony.length ? eseguite : null,
      next: confronto(r.next, f.next), same: confronto(r.same, f.same), mfn: confronto(r.mfn, f.mfn), tutte: confronto(r.next + r.same + r.mfn, f.next + f.same + f.mfn) };
  });
  const somma = (c: Categoria | 'tutte') => confronto(perStazione.reduce((t, x) => t + x[c].rotte, 0), perStazione.reduce((t, x) => t + x[c].forecast, 0));
  const totale: ConfrontoStazione = {
    stazione: '*', ignote: perStazione.reduce((t, x) => t + (x.ignote ?? 0), 0), dentroNext: { cargo: perStazione.reduce((t, x) => t + x.dentroNext.cargo, 0), micro: perStazione.reduce((t, x) => t + x.dentroNext.micro, 0) }, forecastCargo: perStazione.reduce((t, x) => t + x.forecastCargo, 0), dettaglio: perGiorno(perStazione), giorni: [...new Set(perStazione.flatMap((x) => x.giorni))].sort(), mancanti: [...new Set(perStazione.flatMap((x) => x.mancanti))].sort(),
    giorniHarmony: [...new Set(perStazione.flatMap((x) => x.giorniHarmony))].sort(), pagateHarmony: perStazione.reduce((t, x) => t + x.pagateHarmony, 0),
    eseguiteGiro: perStazione.some((x) => x.giorniHarmony.length) && perStazione.every((x) => !x.giorniHarmony.length || x.eseguiteGiro !== null) ? perStazione.reduce((t, x) => t + (x.eseguiteGiro ?? 0), 0) : null,
    next: somma('next'), same: somma('same'), mfn: somma('mfn'), tutte: somma('tutte'),
  };

  let oggiOut: SettimanaVsForecast['oggi'] = null;
  const live = (opz.live ?? []).filter((x) => x.data === oggi);
  if (live.length && oggi <= a) {
    const dentroOggi = new Map<string, DentroNext>();
    const ass = rottePerGiorno(live, { ...opz, assegnate: true, ignote: ignoteOggi, dentro: dentroOggi });
    // quante delle rotte contate non hanno ancora l'autista: la differenza con lo stesso conto fatto sulle sole rotte con il driver
    const conDriver = rottePerGiorno(live.filter((x) => x.transporter_id), { ...opz, assegnate: true, ignote: undefined });
    const tre = (m: Map<string, number>, s: string) => (m.get(`${oggi}|${s}|next`) ?? 0) + (m.get(`${oggi}|${s}|same`) ?? 0) + (m.get(`${oggi}|${s}|mfn`) ?? 0);
    const st = [...new Set([...live.map((x) => x.stazione), ...fc.filter((f) => f.data === oggi).map((f) => f.stazione)])].sort();
    oggiOut = { data: oggi, perStazione: st.map((s) => ({ stazione: s, rotte: { next: ass.get(`${oggi}|${s}|next`) ?? 0, same: ass.get(`${oggi}|${s}|same`) ?? 0, mfn: ass.get(`${oggi}|${s}|mfn`) ?? 0 }, forecast: fAt(oggi, s), ignote: ignoteOggi.get(`${oggi}|${s}`) ?? 0, dentroNext: dentroOggi.get(`${oggi}|${s}`) ?? { cargo: 0, micro: 0 }, forecastCargo: fCargo(oggi, s), daAssegnare: Math.max(0, tre(ass, s) - tre(conDriver, s)) })) };
  }
  const somma3 = (x: Record<Categoria, number>) => x.next + x.same + x.mfn;
  const grafico: SettimanaVsForecast['grafico'] = [];
  for (let d = da; d <= a; d = addGiorni(d, 1)) {
    const g = totale.dettaglio.find((x) => x.data === d);
    if (g) { const senza = perStazione.filter((x) => x.mancanti.includes(d)).map((x) => x.stazione); grafico.push({ data: d, forecast: somma3(g.forecast), rotte: somma3(g.rotte), stato: 'chiuso', ...(senza.length ? { senza } : {}) }); continue; }
    const f = fc.filter((x) => x.data === d).reduce((t, x) => t + x.next + x.same + x.mfn, 0);
    const vive = oggiOut && d === oggi ? oggiOut.perStazione.reduce((t, x) => t + somma3(x.rotte), 0) : null;
    grafico.push({ data: d, forecast: f > 0 ? f : null, rotte: vive, stato: vive !== null ? 'oggi' : d <= ieri ? 'manca' : 'futuro' });
  }
  return { settimana: sett, da, a, grafico, giorni: totale.giorni, stazioni: perStazione, totale, oggi: oggiOut, forecastSettimanaIntera: fc.reduce((t, f) => t + f.next + f.same + f.mfn, 0) };
}
