/**
 * Carico delle scadenze per settimana (prompt «sito intelligente», fase 3): non solo l'elenco delle date, ma quante cose
 * scadono ogni settimana e quali settimane sono colli di bottiglia. Regola dichiarata: collo di bottiglia = settimana con
 * almeno `minimo` scadenze e almeno `fattore` volte la media delle settimane guardate (proposta, da confermare).
 */
export type TipoScadenza = "std" | "sic" | "compliance" | "mezzi";
export const NOME_TIPO: Record<TipoScadenza, string> = { std: "Contratti STD che finiscono", sic: "Contratti a termine SIC", compliance: "Documenti Compliance", mezzi: "Bollo, revisione, assicurazione" };
export const SOGLIE_CARICO = { minimo: 10, fattore: 1.5 } as const;

export type Evento = { giorno: string; tipo: TipoScadenza };
export type RigaCarico = { settimana: string; perTipo: Record<TipoScadenza, number>; totale: number; collo: boolean };

const addGiorni = (iso: string, n: number) => { const d = new Date(`${iso}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

const gm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
/** La riga chiusa del carico: quante scadenze, quale settimana è la più piena, e se ce ne sono di molto più piene del solito. */
export function riassuntoCarico(righe: Pick<RigaCarico, "settimana" | "totale" | "collo">[]): { testo: string; avviso?: string } | null {
  const totale = righe.reduce((a, r) => a + r.totale, 0);
  if (!totale) return null;
  const max = Math.max(...righe.map((r) => r.totale)), piene = righe.filter((r) => r.totale === max).map((r) => gm(r.settimana)), colli = righe.filter((r) => r.collo).length;
  const n = (x: number) => x.toLocaleString("it-IT", { useGrouping: "always" });
  // a pari merito non c'è «la settimana più piena»: due si nominano tutte e due, di più si dice solo quante al massimo
  const dove = piene.length === 1 ? `la settimana più piena è quella dal ${piene[0]}, con ${n(max)}` : piene.length === 2 ? `le settimane più piene sono quelle dal ${piene[0]} e dal ${piene[1]}, con ${n(max)} ognuna` : `al massimo ${n(max)} in una settimana`;
  return {
    testo: totale === 1 ? `Una scadenza, nella settimana dal ${piene[0]}.` : `${n(totale)} scadenze; ${dove}.`,
    ...(colli ? { avviso: colli === 1 ? "Una settimana è molto più piena delle altre." : `${colli} settimane sono molto più piene delle altre.` } : {}),
  };
}

export function carico(eventi: Evento[], settimane: string[], soglie = SOGLIE_CARICO): RigaCarico[] {
  const righe = settimane.map((w) => {
    const fine = addGiorni(w, 6);
    const dentro = eventi.filter((e) => e.giorno >= w && e.giorno <= fine);
    const perTipo = { std: 0, sic: 0, compliance: 0, mezzi: 0 } as Record<TipoScadenza, number>;
    for (const e of dentro) perTipo[e.tipo]++;
    return { settimana: w, perTipo, totale: dentro.length, collo: false };
  });
  const media = righe.length ? righe.reduce((a, r) => a + r.totale, 0) / righe.length : 0;
  for (const r of righe) r.collo = r.totale >= soglie.minimo && r.totale >= soglie.fattore * media;
  return righe;
}
