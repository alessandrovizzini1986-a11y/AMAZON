import type { NonAttribuito } from "@/lib/consuntivo/nonAttribuito";
import type { ContoMese, PersonaleFuori } from "@/lib/conto/dati";
import type { PercheDs } from "@/lib/conto/perche";
import { aMese } from "@/lib/mesi";

/** Le righe chiuse del Conto economico: solo numeri che la pagina ha già, nessun conto nuovo. */
const eur = (x: number) => `${Math.round(Math.abs(x)).toLocaleString("it-IT", { useGrouping: "always" } as Intl.NumberFormatOptions)} €`;
const station = (n: number) => (n === 1 ? "1 station" : `${n} station`);

/** «Perché si muove il margine», chiusa: in quante station sale e scende, in quante non si può dire, e la differenza più grande. */
export function riassuntoPerche(perche: PercheDs[]): string {
  const con = perche.filter((x) => x.spiegazione), senza = perche.length - con.length;
  if (!con.length) {
    // il motivo vero, se è uno solo: non è sempre un mese incompleto (può mancare il mese prima, o le rotte in fattura)
    const motivi = new Set(perche.map((x) => x.motivo)), motivo = motivi.size === 1 ? perche[0].motivo : null;
    return `Non si può ancora dire: ${motivo ?? "apri per sapere perché"}.`;
  }
  if (perche.length === 1) return con[0].spiegazione!.frase;
  const su = con.filter((x) => x.spiegazione!.delta >= 1).length, giu = con.filter((x) => x.spiegazione!.delta <= -1).length;
  const parti = [su ? `sale in ${station(su)}` : "", giu ? `scende in ${station(giu)}` : "", !su && !giu ? "resta uguale" : "", senza ? `in ${station(senza)} non si può ancora dire` : ""].filter(Boolean);
  const primo = con.reduce((a, b) => (Math.abs(b.spiegazione!.delta) > Math.abs(a.spiegazione!.delta) ? b : a)), d = primo.spiegazione!.delta;
  return `Il margine ${parti.join(", ")}.${Math.abs(d) >= 1 ? ` La differenza più grande è a ${primo.ds}: ${d > 0 ? "+" : "−"}${eur(d)}.` : ""}`;
}

/** `pop` null = una riga della contabilità; `furgoni` e `righe` null = lì il dato non c'è; `importo` null = la contabilità non si legge. */
export type RigaNonAttribuita = { mese: string; fonte: string; pop: PersonaleFuori["pop"] | null; importo: number | null; personale: number; furgoni: number | null; righe: number | null; tipologie: string[] };

/**
 * Tutti i costi Amazon senza una station, mese per mese: la contabilità senza DS e, nei mesi in cui il personale non viene
 * dalla contabilità, le persone che non sono nell'anagrafica dei costi. `personale` e `furgoni` sono le cifre che il
 * Cruscotto scrive in «Non attribuito» (`personaleFuori` e `mezziFuori` del Conto economico): qui si ritrovano tutte. Una
 * riga della contabilità può valere di più o di meno della loro somma, perché ci sono anche gli altri costi: per questo, se la
 * contabilità non si è letta (`contabilita` null), il suo importo manca e non diventa quella somma.
 */
export function righeNonAttribuite(contabilita: NonAttribuito[] | null, conti: Pick<ContoMese, "mese" | "personaleFuori" | "mezziFuori">[]): RigaNonAttribuita[] {
  const somma = (xs: PersonaleFuori[]) => Math.round(xs.reduce((t, x) => t + x.importo, 0) * 100) / 100;
  return conti.flatMap((c) => {
    const cont = contabilita?.find((x) => x.mese === c.mese), personale = somma(c.personaleFuori.filter((x) => x.fonte === "contabilità"));
    const dellaContabilita: RigaNonAttribuita[] = cont?.importo || personale || c.mezziFuori
      ? [{ mese: c.mese, fonte: "contabilità", pop: null, importo: contabilita === null ? null : cont?.importo ?? Math.round((personale + c.mezziFuori) * 100) / 100, personale, furgoni: c.mezziFuori, righe: cont?.righe ?? null, tipologie: cont?.tipologie ?? [] }] : [];
    const altre = c.personaleFuori.filter((x) => x.fonte !== "contabilità" && x.importo !== 0);
    return [...dellaContabilita, ...altre.map((x) => ({ mese: c.mese, fonte: x.fonte, pop: x.pop, importo: x.importo, personale: x.importo, furgoni: null, righe: null, tipologie: [] }))];
  });
}

/** «Non attribuito», chiusa: i costi Amazon senza station del mese e dell'anno. Un mese senza righe non è «zero», e senza la contabilità (`letta` false) il totale non si sa. */
export function riassuntoNonAttribuito(righe: { mese: string; importo: number | null }[], mese: string, letta = true): string {
  if (!letta) return "Quanto valgono in tutto non lo so dire: in questo momento la contabilità non si legge. Ricarica la pagina.";
  const delMese = righe.filter((x) => x.mese === mese), qui = delMese.length ? { importo: delMese.reduce((s, x) => s + (x.importo ?? 0), 0) } : null, anno = mese.slice(0, 4), tot = righe.reduce((s, x) => s + (x.importo ?? 0), 0);
  const segno = (x: number) => `${x < 0 ? "−" : ""}${eur(x)}`;
  return `${qui ? `${segno(qui.importo)} ${aMese(mese)}` : `Nessuna riga ${aMese(mese)}`}, ${segno(tot)} in tutto il ${anno}: fuori dai conti delle station e dal totale Amazon.`;
}

/** Tra le stime di una riga ce n'è almeno una che sparisce caricando il file della contabilità (parcheggi e incentivi no). */
export const stimaDaContabilita = (stime: string[]) => stime.some((s) => /^(personale|mezzi|altri costi|ricavi \(fattura open book)/.test(s));
