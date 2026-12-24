/**
 * Costi per rotta, voce per voce, di Amazon e di GLS (titolare 21/12/2026: «clicco Amazon e vedo costo gasolio per rotta,
 * costo furgone eccetera, poi clicco GLS e come per Amazon vedo tutti i costi spacchettati»).
 *
 * Nessun costo nuovo: sono le voci del Conto economico divise per le rotte dello stesso mese.
 *  - Amazon: rotte fatturate (regola di Fatturato). GLS: rotte dei mandati (src/domain/gls/rotte.ts).
 *  - Ogni voce divisa per **tutte** le rotte: così le voci sommate danno il costo totale per rotta.
 *  - In più, per GLS (regola del titolare): il **carburante solo sulle rotte normali** e l'**elettricità solo sulle rotte dei
 *    furgoni elettrici**. Servono a rispondere a «quanto costa di gasolio una rotta a gasolio»; non si sommano alle altre.
 *  - Un mese entra nelle medie solo se è «buono»: rotte di tutto il mese e nessuna voce mancante. Mancante non è zero.
 * Puro.
 */

import type { RigaConto } from "@/domain/conto/economico";
import { fineMese } from "@/domain/fatture/carburanteKm";

export const VOCI_ROTTA = ["personale", "furgoni", "carburante", "elettricita", "pedaggi", "parcheggi", "altri"] as const;
export type VoceRotta = (typeof VOCI_ROTTA)[number];
export const ETICHETTA_ROTTA: Record<VoceRotta, string> = { personale: "Personale", furgoni: "Furgoni", carburante: "Carburante", elettricita: "Elettricità", pedaggi: "Pedaggi", parcheggi: "Parcheggi", altri: "Altri costi" };
/**
 * Il nome della voce per cliente: per Amazon «pedaggi» è tutto il totale Telepass del mese, Area C compresa, e si chiama così
 * anche in pagina; per GLS sono i pedaggi della contabilità.
 */
export const nomeVoceRotta = (v: VoceRotta, cliente: "amazon" | "gls"): string => (v === "pedaggi" && cliente === "amazon" ? "Pedaggi e Area C" : ETICHETTA_ROTTA[v]);

export type MeseCosti = {
  mese: string;
  /** rotte del mese; null = il sito non le ha */
  rotte: number | null;
  /** le rotte e i ricavi coprono tutto il mese */
  intero: boolean;
  ricavi: number | null;
  /** voce assente = il cliente non ce l'ha, o nel mese non è separata dalle altre (l'elettricità GLS senza contabilità); null = del mese manca */
  costi: Partial<Record<VoceRotta, number | null>>;
  /** rotte fatte con un furgone elettrico e con gli altri; null = la divisione non si sa */
  elettriche: number | null; normali: number | null;
  /** perché il mese non è buono (voci o rotte che mancano) */
  mancanti: string[];
  /** voci stimate: il mese vale, ma si dice */
  stime: string[];
};

/**
 * Un mese fatturato fino all'ultimo giorno conta come intero solo quando c'è già una fattura del mese dopo (regola del Conto
 * economico): finché non arriva, del mese non manca niente e si scrive così, non «fatture solo fino al 31».
 */
export const ASPETTA_FATTURE = "le fatture del mese dopo (quelle del mese ci sono tutte)";

/**
 * Un mese di Amazon (tutta, o una station) dal Conto economico, con le sue rotte fatturate. La usano «Quanto costa una rotta»
 * e il Cruscotto: così i mesi della media sono gli stessi (`meseBuono`). null = in quel mese non c'è niente.
 */
export function meseAmazon(mese: string, riga: RigaConto, rotte: number): MeseCosti | null {
  if (riga.ricavi.valore === null && !rotte) return null;
  const k = riga.completezza, c = riga.costi;
  return {
    mese, rotte: rotte || null, intero: riga.ricavi.valore !== null && k?.stato !== "parziale" && !k?.ricaviFinoAl, ricavi: riga.ricavi.valore,
    costi: { personale: c.personale.valore, furgoni: c.mezzi.valore, carburante: c.carburante.valore, pedaggi: c.pedaggi.valore, parcheggi: c.parcheggi.valore, ...(c.altri.valore === null ? {} : { altri: c.altri.valore }) },
    elettriche: null, normali: null,
    mancanti: [...(k?.mancanti ?? []), ...(k?.ricaviFinoAl ? [k.ricaviFinoAl >= fineMese(mese) ? ASPETTA_FATTURE : `fatture solo fino al ${k.ricaviFinoAl.split("-").reverse().join("/")}`] : [])], stime: k?.stime ?? [],
  };
}

const r2 = (x: number) => Math.round(x * 100) / 100;
const div = (a: number | null | undefined, b: number | null | undefined) => (a === null || a === undefined || !b ? null : r2(a / b));

/** Il mese entra nelle medie: ha le rotte di tutto il mese e nessuna voce mancante. */
export const meseBuono = (m: MeseCosti) => m.rotte !== null && m.rotte > 0 && m.intero && m.mancanti.length === 0 && totaleCosti(m) !== null;

export type PerRotta = {
  voci: Partial<Record<VoceRotta, number | null>>; totale: number | null; ricavo: number | null; margine: number | null;
  /** carburante ÷ rotte normali ed elettricità ÷ rotte elettriche; null se la divisione o il costo non ci sono */
  carburanteNormale: number | null; elettricitaElettrica: number | null;
};

/** Euro per rotta di un mese (o di un periodo sommato). Il totale c'è solo se nessuna voce manca. */
export function perRotta(m: Pick<MeseCosti, "rotte" | "ricavi" | "costi" | "elettriche" | "normali">): PerRotta {
  const voci: PerRotta["voci"] = {};
  for (const v of VOCI_ROTTA) if (v in m.costi) voci[v] = div(m.costi[v] ?? null, m.rotte);
  const totale = div(totaleCosti(m), m.rotte), ricavo = div(m.ricavi, m.rotte);
  return {
    voci, totale, ricavo, margine: totale === null || ricavo === null ? null : r2(ricavo - totale),
    carburanteNormale: div(m.costi.carburante, m.normali), elettricitaElettrica: div(m.costi.elettricita, m.elettriche),
  };
}

export type VocePeriodo = { euro: number; rotte: number; perRotta: number | null; /** quanti mesi buoni hanno questa voce */ mesi: number };
export type Periodo = {
  /** i mesi buoni sommati */
  mesi: string[]; rotte: number; ricavi: number | null; totaleCosti: number;
  totale: number | null; ricavo: number | null; margine: number | null;
  /**
   * Ogni voce sui mesi buoni che ce l'hanno, divisa per le rotte di quegli stessi mesi. Una voce che non c'è in tutti i mesi
   * (l'elettricità, nota solo dove c'è la contabilità) ha `mesi` più basso: lì le voci non sommano al totale, e si dice.
   */
  voci: Partial<Record<VoceRotta, VocePeriodo>>;
  /**
   * carburante sulle rotte normali: solo i mesi buoni dove si sa quali rotte sono elettriche. `tutte`: lo stesso costo,
   * negli stessi mesi, diviso per tutte le rotte (per confrontare mele con mele).
   */
  carburante: { mesi: string[]; euro: number; rotte: number; perRotta: number | null; tutte: { rotte: number; perRotta: number | null } };
  /** elettricità sulle rotte elettriche: solo i mesi buoni con la divisione e con il costo dell'energia */
  elettricita: { mesi: string[]; euro: number; rotte: number; perRotta: number | null; tutte: { rotte: number; perRotta: number | null } };
  /** carburante + elettricità + pedaggi su tutte le rotte dei mesi che hanno tutti e tre */
  energiaPedaggi: { mesi: string[]; euro: number; rotte: number; perRotta: number | null };
};

const n = (x: number | null | undefined): x is number => typeof x === "number";
/** Costo totale del mese: la somma delle voci che il cliente ha; null se una manca. */
export function totaleCosti(m: Pick<MeseCosti, "costi">): number | null {
  let s = 0;
  for (const v of VOCI_ROTTA) { if (!(v in m.costi)) continue; const c = m.costi[v]; if (!n(c)) return null; s += c; }
  return r2(s);
}

/** Somma i mesi buoni: il costo per rotta del periodo è la somma dei costi divisa per la somma delle rotte (non la media delle medie). */
export function periodo(mesi: MeseCosti[]): Periodo {
  const buoni = mesi.filter(meseBuono);
  const pezzo = (ok: (m: MeseCosti) => boolean, euro: (m: MeseCosti) => number, den: (m: MeseCosti) => number) => {
    const mm = buoni.filter(ok), e = r2(mm.reduce((s, m) => s + euro(m), 0)), r = mm.reduce((s, m) => s + den(m), 0);
    const t = mm.reduce((s, m) => s + (m.rotte ?? 0), 0);
    return { mesi: mm.map((m) => m.mese), euro: e, rotte: r, perRotta: mm.length ? div(e, r) : null, tutte: { rotte: t, perRotta: mm.length ? div(e, t) : null } };
  };
  const voci: Periodo["voci"] = {};
  for (const v of VOCI_ROTTA) {
    const x = pezzo((m) => n(m.costi[v]), (m) => m.costi[v] as number, (m) => m.rotte as number);
    if (x.mesi.length) voci[v] = { euro: x.euro, rotte: x.rotte, perRotta: x.perRotta, mesi: x.mesi.length };
  }
  const rotte = buoni.reduce((s, m) => s + (m.rotte ?? 0), 0);
  const tot = r2(buoni.reduce((s, m) => s + (totaleCosti(m) ?? 0), 0));
  const ricavi = buoni.length && buoni.every((m) => m.ricavi !== null) ? r2(buoni.reduce((s, m) => s + (m.ricavi ?? 0), 0)) : null;
  const totale = buoni.length ? div(tot, rotte) : null, ricavo = div(ricavi, rotte);
  return {
    mesi: buoni.map((m) => m.mese), rotte, ricavi, totaleCosti: tot, totale, ricavo, margine: totale === null || ricavo === null ? null : r2(ricavo - totale), voci,
    carburante: pezzo((m) => n(m.costi.carburante) && n(m.normali) && m.normali > 0, (m) => m.costi.carburante as number, (m) => m.normali as number),
    elettricita: pezzo((m) => n(m.costi.elettricita) && n(m.elettriche) && m.elettriche > 0, (m) => m.costi.elettricita as number, (m) => m.elettriche as number),
    energiaPedaggi: pezzo((m) => n(m.costi.carburante) && n(m.costi.pedaggi) && n(m.costi.elettricita), (m) => (m.costi.carburante as number) + (m.costi.pedaggi as number) + (m.costi.elettricita as number), (m) => m.rotte as number),
  };
}
