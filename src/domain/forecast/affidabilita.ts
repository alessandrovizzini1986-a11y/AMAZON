/**
 * Affidabilità del forecast (prompt «sito intelligente», fase 3, titolare 15/12/2026): per ogni DS quanto ha sbagliato il
 * forecast nei mesi chiusi, con il forecast com'era il giorno prima che il mese cominciasse (mai una versione arrivata dopo).
 * Da lì: scarto medio (il forecast tende a stare sopra o sotto), errore medio assoluto (quanto sbaglia di solito), un
 * intervallo sulla parte ancora prevista del mese e un'affidabilità alta/media/bassa con il perché in una riga.
 * Regole pure: le letture stanno in src/app/(app)/fatture-amazon/forecast/dati.ts.
 */

/** Soglie dell'affidabilità sull'errore medio assoluto mensile (proposta, da confermare dal titolare). */
export const SOGLIE_AFFIDABILITA = { alta: 3, media: 7 } as const;
/** Servono almeno tanti mesi chiusi per dire qualcosa. */
export const MESI_MINIMI = 3;

export type ErroreMese = { mese: string; ds: string; previsto: number; reale: number };
export type Livello = "alta" | "media" | "bassa" | "nd";
export type Affidabilita = {
  ds: string; mesi: string[];
  /** errore % medio con il segno: + = il forecast sta sopra il fatturato */
  scarto: number | null;
  /** errore % medio assoluto */
  mae: number | null;
  /** errore % più grande (in valore assoluto) */
  peggiore: number | null;
  livello: Livello; perche: string;
};

const r1 = (x: number) => Math.round(x * 10) / 10;
export const erroreMese = (e: ErroreMese) => (e.reale ? ((e.previsto - e.reale) / e.reale) * 100 : null);
const nomeMese = (m: string) => ["gen", "feb", "mar", "apr", "mag", "giu", "lug", "ago", "set", "ott", "nov", "dic"][Number(m.slice(5, 7)) - 1] + " " + m.slice(2, 4);

/** Affidabilità per DS e per il totale («Totale» = somma delle DS mese per mese, non la media delle DS). */
export function affidabilita(errori: ErroreMese[], soglie = SOGLIE_AFFIDABILITA): Affidabilita[] {
  const ds = [...new Set(errori.map((e) => e.ds))].sort();
  const tot = new Map<string, ErroreMese>();
  for (const e of errori) { const t = tot.get(e.mese) ?? { mese: e.mese, ds: "Totale", previsto: 0, reale: 0 }; t.previsto += e.previsto; t.reale += e.reale; tot.set(e.mese, t); }
  return [...ds.map((d) => errori.filter((e) => e.ds === d)), [...tot.values()]].map((xs) => {
    const d = xs[0]?.ds ?? "Totale";
    const es = xs.map((x) => ({ m: x.mese, e: erroreMese(x) })).filter((x): x is { m: string; e: number } => x.e !== null).sort((a, b) => a.m.localeCompare(b.m));
    if (es.length < MESI_MINIMI) return { ds: d, mesi: es.map((x) => x.m), scarto: null, mae: null, peggiore: null, livello: "nd" as Livello, perche: `servono almeno ${MESI_MINIMI} mesi chiusi con forecast e fatture (ce ne sono ${es.length})` };
    const scarto = r1(es.reduce((a, x) => a + x.e, 0) / es.length), mae = r1(es.reduce((a, x) => a + Math.abs(x.e), 0) / es.length);
    const p = es.reduce((a, x) => (Math.abs(x.e) > Math.abs(a.e) ? x : a));
    const livello: Livello = mae <= soglie.alta ? "alta" : mae <= soglie.media ? "media" : "bassa";
    const verso = Math.abs(scarto) >= 1 ? `, tende a stare ${scarto > 0 ? "sopra" : "sotto"} (${scarto > 0 ? "+" : ""}${scarto.toLocaleString("it-IT", { useGrouping: "always" })}% in media)` : "";
    return { ds: d, mesi: es.map((x) => x.m), scarto, mae, peggiore: r1(p.e), livello,
      perche: `negli ultimi ${es.length} mesi chiusi il forecast ha sbagliato in media del ${mae.toLocaleString("it-IT", { useGrouping: "always" })}%${verso}; il mese peggiore ${nomeMese(p.m)} con ${p.e > 0 ? "+" : ""}${r1(p.e).toLocaleString("it-IT", { useGrouping: "always" })}%` };
  });
}

/** Intervallo del mese: la parte già fatturata è certa, sulla parte ancora prevista si applica l'errore medio assoluto. */
export function intervallo(certo: number, previsto: number, mae: number | null): { basso: number; alto: number } | null {
  if (mae === null) return null;
  const d = previsto * (mae / 100);
  return { basso: Math.round(certo + previsto - d), alto: Math.round(certo + previsto + d) };
}

/**
 * Perché il fatturato si scosta dal forecast nelle settimane già fatturate: effetto rotte (rotte in più o in meno al prezzo
 * previsto) + effetto prezzo (€ per rotta, extra compresi, diverso dal previsto, sulle rotte vere). La somma fa lo scostamento.
 */
export function scomponi(p: { previsto: number; rotte: number }, r: { reale: number; rotte: number }): { scostamento: number; effettoRotte: number; effettoPrezzo: number } | null {
  if (!p.rotte || !r.rotte) return null;
  const prezzoPrev = p.previsto / p.rotte, prezzoVero = r.reale / r.rotte;
  const effettoRotte = (r.rotte - p.rotte) * prezzoPrev, effettoPrezzo = (prezzoVero - prezzoPrev) * r.rotte;
  return { scostamento: Math.round(r.reale - p.previsto), effettoRotte: Math.round(effettoRotte), effettoPrezzo: Math.round(effettoPrezzo) };
}
