import type { NonAttribuito } from "@/lib/consuntivo/nonAttribuito";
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

/** «Non attribuito», chiusa: i costi della contabilità Amazon senza station del mese e dell'anno. Un mese senza righe non è «zero». */
export function riassuntoNonAttribuito(righe: NonAttribuito[], mese: string): string {
  const qui = righe.find((x) => x.mese === mese), anno = mese.slice(0, 4), tot = righe.reduce((s, x) => s + x.importo, 0);
  const segno = (x: number) => `${x < 0 ? "−" : ""}${eur(x)}`;
  return `${qui ? `${segno(qui.importo)} ${aMese(mese)}` : `Nessuna riga ${aMese(mese)}`}, ${segno(tot)} in tutto il ${anno}: fuori dai conti delle station e dal totale Amazon.`;
}

/** Tra le stime di una riga ce n'è almeno una che sparisce caricando il file della contabilità (parcheggi e incentivi no). */
export const stimaDaContabilita = (stime: string[]) => stime.some((s) => /^(personale|mezzi|altri costi|ricavi \(fattura open book)/.test(s));
