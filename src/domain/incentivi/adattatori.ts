/**
 * Incentivi Peak: dai dati del sito agli input della libreria del kit (`src/lib/incentivi-peak`). Funzioni pure, senza
 * database: le letture stanno in src/lib/incentivi-peak/dati.ts. Decisioni del titolare in docs/incentivi-peak/DECISIONI.md.
 *
 * Ordine delle fonti per un giorno, una DS e una linea: fattura > Harmony (rotte pagate) > rotte del giro > forecast.
 * - Fino all'ultimo giorno fatturato della DS valgono solo le fatture: un giorno senza righe è 0, non si riempie.
 * - Dopo, Harmony se ha il giorno della DS, altrimenti le rotte del giro (contate come le paga Amazon), altrimenti il forecast
 *   (solo dopo `consuntivoFinoA`, regola `unisciFonti` del kit).
 * - Le correzioni a mano vincono su tutto (SPEC del kit: «le correzioni manuali vincono sulle fonti automatiche»).
 */
import { classificaServizio, unisciFonti, type CrGiorno, type FatturaIncentivo, type Linea, type ParametriPeak, type RigaFatturaServizio, type RotteGiorno } from "@/lib/incentivi-peak";
import { inizioSettimana } from "@/lib/incentivi-peak/calcolo";
import { DS_ACCORPATE } from "@/domain/fatture/fatturato";

/** DS da usare per gli incentivi: quella scritta sulla fattura (DVN5, DVN6, DLZ3) se c'è, altrimenti quella del sito. */
export const dsIncentivo = (ds: string, dsFattura: string | null | undefined) => dsFattura || ds;

/** Righe delle fatture settimanali (somme per DS della fattura, giorno e descrizione) → righe di servizio della libreria. */
export function righeServizio(righe: { ds: string; dsFattura: string | null; data: string; descrizione: string; quantita: number }[]): RigaFatturaServizio[] {
  return righe.map((r) => ({ ds: dsIncentivo(r.ds, r.dsFattura), data: r.data, descrizione: r.descrizione, quantita: r.quantita, numero: "" }));
}

/**
 * Fatture «Incentivo stagionale» → pagato. La data di emissione vale solo per le fatture lette dal PDF: quelle dello storico
 * (fonte AGGREGATO) hanno una data ricostruita, quindi la scadenza del ricorso non si calcola e il sito lo dice.
 */
export function fattureIncentivo(righe: { numero: string; ds: string; dsFattura: string | null; data: string; dataFattura: string; fonte: string; avere: number; descrizione: string }[]): FatturaIncentivo[] {
  const per = new Map<string, FatturaIncentivo>();
  for (const r of righe) {
    const k = `${r.numero}|${r.data}`;
    const x = per.get(k) ?? { numero: r.numero, ds: dsIncentivo(r.ds, r.dsFattura), dataPeriodo: r.data, dataEmissione: r.fonte === "PDF" ? r.dataFattura : null, importoNetto: 0, descrizione: r.descrizione };
    x.importoNetto = Math.round((x.importoNetto + r.avere) * 100) / 100;
    per.set(k, x);
  }
  return [...per.values()].sort((a, b) => a.dataPeriodo.localeCompare(b.dataPeriodo) || a.ds.localeCompare(b.ds) || a.numero.localeCompare(b.numero));
}

/** Rotte pagate di Harmony (conteggio per giorno, station e tipo di servizio, comprese le escluse non SWA, che il titolare vuole contate come pagate) → rotte idonee. */
export function rotteDaHarmony(righe: { data: string; stazione: string; tipoServizio: string; rotte: number }[]): { rotte: RotteGiorno[]; nonRiconosciuti: string[] } {
  const acc = new Map<string, RotteGiorno>();
  const non = new Set<string>();
  for (const r of righe) {
    const c = classificaServizio(r.tipoServizio);
    if (!c.idonea) { if (c.motivo.startsWith("Servizio non riconosciuto")) non.add(r.tipoServizio); continue; }
    const k = `${r.data}|${r.stazione}|${c.linea}`;
    const x = acc.get(k) ?? { data: r.data, ds: r.stazione, linea: c.linea, rotte: 0, fonte: "portale" as const };
    x.rotte += r.rotte;
    acc.set(k, x);
  }
  return { rotte: [...acc.values()], nonRiconosciuti: [...non].sort() };
}

/** Rotte del giro contate come le paga Amazon (`rottePerGiorno`: chiavi "data|DS|next|same|mfn") → ND = next + MFN, SD = same. */
export function rotteDaGiro(perGiorno: Map<string, number>): RotteGiorno[] {
  const acc = new Map<string, RotteGiorno>();
  for (const [k, n] of perGiorno) {
    const [data, ds, cat] = k.split("|");
    const linea: Linea = cat === "same" ? "SD" : "ND";
    const kk = `${data}|${ds}|${linea}`;
    const x = acc.get(kk) ?? { data, ds, linea, rotte: 0, fonte: "portale" as const };
    x.rotte += n;
    acc.set(kk, x);
  }
  return [...acc.values()].filter((x) => x.rotte > 0);
}

/** Harmony batte le rotte del giro: per un giorno e una DS che Harmony ha, il giro non conta (Harmony ha tutti i tipi del giorno). */
export function portaleUnito(harmony: RotteGiorno[], giro: RotteGiorno[]): RotteGiorno[] {
  const coperti = new Set(harmony.map((r) => `${r.data}|${r.ds}`));
  return [...harmony, ...giro.filter((r) => !coperti.has(`${r.data}|${r.ds}`))];
}

/** Forecast in uso (rotte per station e giorno di una linea) → rotte della libreria; le station fuori perimetro si scartano. */
export function rotteDaForecastInUso(righe: { station: string; data: string; routes: number }[], linea: Linea, stazioni: string[]): { rotte: RotteGiorno[]; scartate: string[] } {
  const scartate = new Set<string>();
  const rotte: RotteGiorno[] = [];
  for (const r of righe) {
    if (!stazioni.includes(r.station)) { scartate.add(`stazione ${r.station} (forecast ${linea})`); continue; }
    if (r.routes) rotte.push({ data: r.data, ds: r.station, linea, rotte: r.routes, fonte: "forecast" });
  }
  return { rotte, scartate: [...scartate].sort() };
}

/**
 * Ultimo giorno coperto dalle fatture settimanali per tutte le DS principali con baseline: il più piccolo degli ultimi giorni
 * fatturati. Le DS accorpate (DVN5, DVN6, DLZ3) hanno fatture solo ogni tanto e non contano. Null se una DS principale non ha
 * ancora fatture nel periodo (allora il forecast non sostituisce niente prima di sapere dove arrivano).
 */
export function consuntivoFinoA(ultimoPerDs: Record<string, string | null | undefined>, p: ParametriPeak): string | null {
  const ds = [...new Set(Object.keys(p.baseline).map((k) => k.split(" ")[0]))].filter((d) => !DS_ACCORPATE[d]);
  const giorni = ds.map((d) => ultimoPerDs[d] ?? null);
  if (giorni.some((g) => !g)) return null;
  return (giorni as string[]).sort()[0];
}

/**
 * Una data dell'elenco fatture del portale. Amazon la scrive anche all'americana («12/19/2026» = 19 dicembre), e fino al giorno 12
 * i due modi si confondono: le fatture in revisione sono recenti, quindi vale la data più vicina al giorno in cui il giro l'ha
 * letta, senza superarlo. Una data che non esiste in nessuno dei due modi è null: non deve fermare il calcolo.
 */
export function dataPortale(s: string | null | undefined, lettaIl: string): string | null {
  const vera = (a: string, m: string, g: string) => { const iso = `${a}-${m}-${g}`, d = new Date(`${iso}T00:00:00Z`); return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== iso ? null : iso; };
  const i = /^(\d{4})-(\d{2})-(\d{2})/.exec(s ?? "");
  if (i) return vera(i[1], i[2], i[3]);
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(s ?? "");
  if (!m) return null;
  const x = m[1].padStart(2, "0"), y = m[2].padStart(2, "0");
  const date = [vera(m[3], y, x), vera(m[3], x, y)].filter((d): d is string => !!d), passate = date.filter((d) => d <= lettaIl).sort();
  return passate.at(-1) ?? date.sort()[0] ?? null;
}

/** Fatture in revisione annotate dal giro (data = emissione, il sabato della settimana servita) → settimane provvisorie. */
export function settimaneProvvisorie(revisione: { ds: string; data: string | null; /** il giorno del giro che l'ha letta */ lettaIl: string }[]): { ds: string; inizio: string }[] {
  const out = new Map<string, { ds: string; inizio: string }>();
  for (const r of revisione) {
    const iso = dataPortale(r.data, r.lettaIl);
    if (!iso || !r.ds) continue;
    const inizio = inizioSettimana(iso);
    out.set(`${r.ds}|${inizio}`, { ds: r.ds, inizio });
  }
  return [...out.values()].sort((a, b) => a.inizio.localeCompare(b.inizio) || a.ds.localeCompare(b.ds));
}

/** CR inserita a mano: per giorno, DS e linea vale l'ultima (le righe arrivano in ordine di inserimento). */
export function crDelGiorno(righe: { data: string; ds: string; linea: string; cr100: boolean; creatoIl: string }[]): CrGiorno[] {
  const per = new Map<string, CrGiorno & { quando: string }>();
  for (const r of righe) {
    if (r.linea !== "ND" && r.linea !== "SD") continue;
    const k = `${r.data}|${r.ds}|${r.linea}`;
    const x = per.get(k);
    if (!x || r.creatoIl >= x.quando) per.set(k, { data: r.data, ds: r.ds, linea: r.linea, cr100: r.cr100, quando: r.creatoIl });
  }
  return [...per.values()].map(({ quando: _q, ...c }) => c);
}

/** Correzioni a mano delle rotte: l'ultima per giorno, DS e linea sostituisce il valore delle fonti automatiche. */
export function applicaCorrezioni(rotte: RotteGiorno[], correzioni: { data: string; ds: string; linea: string; rotte: number; creatoIl: string }[]): RotteGiorno[] {
  const ultime = new Map<string, { rotte: number; quando: string; data: string; ds: string; linea: Linea }>();
  for (const c of correzioni) {
    if (c.linea !== "ND" && c.linea !== "SD") continue;
    const k = `${c.data}|${c.ds}|${c.linea}`;
    const x = ultime.get(k);
    if (!x || c.creatoIl >= x.quando) ultime.set(k, { rotte: c.rotte, quando: c.creatoIl, data: c.data, ds: c.ds, linea: c.linea });
  }
  const out = new Map(rotte.map((r) => [`${r.data}|${r.ds}|${r.linea}`, r]));
  for (const [k, c] of ultime) out.set(k, { data: c.data, ds: c.ds, linea: c.linea, rotte: c.rotte, fonte: "manuale" });
  return [...out.values()].filter((r) => r.rotte !== 0).sort((a, b) => (a.data + a.ds + a.linea).localeCompare(b.data + b.ds + b.linea));
}

/**
 * Tutte le rotte per il calcolo: fatture; dopo l'ultimo giorno fatturato di ogni DS, Harmony o giro; dopo `consuntivoFinoA`,
 * il forecast dove non c'è altro; infine le correzioni a mano.
 */
export function rotteIncentivi(input: {
  fatture: RotteGiorno[]; portale: RotteGiorno[]; forecast: RotteGiorno[]; ultimoPerDs: Record<string, string | null | undefined>;
  consuntivoFinoA: string | null; correzioni: { data: string; ds: string; linea: string; rotte: number; creatoIl: string }[];
}): RotteGiorno[] {
  // un giorno già fatturato per la DS resta della fattura, anche se lì non ha righe (vale 0): né portale né forecast lo riempiono
  const dopoFattura = (r: RotteGiorno) => { const u = input.ultimoPerDs[r.ds]; return !u || r.data > u; };
  return applicaCorrezioni(unisciFonti([...input.fatture, ...input.portale.filter(dopoFattura)], input.forecast.filter(dopoFattura), input.consuntivoFinoA), input.correzioni);
}
