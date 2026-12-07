/**
 * Archivio dei cedolini (tabella BustaCedolino): tipi e piccoli calcoli puri per la pagina Buste paga → Archivio.
 * Le righe arrivano dal lettore dei LUL (scripts/leggi_lul.py), una per voce stampata sul cedolino.
 */
export type VoceCedolino = {
  sezione: string; codice: string; descrizione: string; unita?: string;
  quantita?: number; unitario?: number; figurato?: number; competenza?: number; trattenuta?: number;
  nota?: string;
  /** riga stampata ma fuori dai totali: "totale" (riepilogo 730), "azienda" (quota a carico azienda), "compensata" */
  esclusa?: string;
};
export type GiornoCedolino = { g: number; ore: number; str: number; giust: [string, number][] };
export type CalendarioCedolino = { mese: string | null; giorni: GiornoCedolino[]; riepilogo: { codice: string; descrizione: string; quantita: number }[] };

export const SEZIONI: Record<string, string> = {
  VOCI: "Voci retributive", PREVIDENZIALI: "Trattenute previdenziali", IRPEF: "Imposta sul reddito del mese", ADDIZIONALI: "Addizionali", TFR: "Imposta sul TFR", RATEI: "Ratei",
};
export const ORDINE_SEZIONI = ["VOCI", "PREVIDENZIALI", "IRPEF", "ADDIZIONALI", "TFR"];

const r2 = (x: number) => Math.round(x * 100) / 100;
/** Posto della sezione nell'ordine del cedolino (quelle non previste in fondo). */
export const posto = (sezione: string) => { const i = ORDINE_SEZIONI.indexOf(sezione); return i < 0 ? ORDINE_SEZIONI.length : i; };

/** Voci raggruppate per sezione, nell'ordine del cedolino. */
export function perSezione(voci: VoceCedolino[]): { sezione: string; titolo: string; voci: VoceCedolino[]; competenze: number; trattenute: number }[] {
  const ordine = [...ORDINE_SEZIONI, ...new Set(voci.map((v) => v.sezione).filter((s) => !ORDINE_SEZIONI.includes(s)))];
  return ordine.map((s) => {
    const vs = voci.filter((v) => v.sezione === s);
    const validi = vs.filter((v) => !v.esclusa);
    return { sezione: s, titolo: SEZIONI[s] ?? s, voci: vs, competenze: r2(validi.reduce((a, v) => a + (v.competenza ?? 0), 0)), trattenute: r2(validi.reduce((a, v) => a + (v.trattenuta ?? 0), 0)) };
  }).filter((x) => x.voci.length > 0);
}

export type TotaleVoce = { sezione: string; codice: string; descrizione: string; persone: number; quantita: number; competenze: number; trattenute: number };

/** Totali per voce di un insieme di cedolini (stessa voce = stessa sezione e stesso codice). */
export function totaliPerVoce(cedolini: { id: string; voci: VoceCedolino[] }[]): TotaleVoce[] {
  const m = new Map<string, TotaleVoce & { chi: Set<string> }>();
  for (const c of cedolini) for (const v of c.voci) {
    if (v.esclusa || (!v.competenza && !v.trattenuta && !v.quantita)) continue;
    const k = `${v.sezione}|${v.codice}`;
    const x = m.get(k) ?? { sezione: v.sezione, codice: v.codice, descrizione: v.descrizione, persone: 0, quantita: 0, competenze: 0, trattenute: 0, chi: new Set<string>() };
    x.quantita += v.quantita ?? 0; x.competenze += v.competenza ?? 0; x.trattenute += v.trattenuta ?? 0; x.chi.add(c.id);
    m.set(k, x);
  }
  return [...m.values()].map(({ chi, ...x }) => ({ ...x, persone: chi.size, quantita: r2(x.quantita), competenze: r2(x.competenze), trattenute: r2(x.trattenute) }))
    .sort((a, b) => posto(a.sezione) - posto(b.sezione) || Math.abs(b.competenze) + Math.abs(b.trattenute) - Math.abs(a.competenze) - Math.abs(a.trattenute));
}

/** Etichette dei ratei come sono in busta (SIC e STD usano sigle diverse). */
export function nomeRateo(k: string): string {
  const x = k.toUpperCase().replace(/\s+/g, "");
  if (x.startsWith("FERAGG")) return "Ferie aggiuntive";
  if (x.startsWith("FERIE")) return "Ferie";
  if (x.startsWith("R.O.L")) return "ROL";
  if (x.startsWith("EXFES")) return "Ex festività";
  if (x.startsWith("B.ORE") || x.startsWith("BAN.OR")) return "Banca ore";
  if (x.startsWith("P.ASS")) return "Permessi";
  return k;
}
