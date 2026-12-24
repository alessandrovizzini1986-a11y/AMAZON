/**
 * Totale sempre visibile (richiesta del titolare, 15/12/2026): nelle tabelle lunghe la riga del totale, quando è più giù
 * dello schermo, si vede in una striscia fissa in basso. Regole pure: quale riga è il totale e quali coppie mostrare.
 */

/** È una riga di totale: la prima cella comincia con «Totale» (o «Tot.»). */
export const eTotale = (primaCella: string) => /^\s*(totale|tot\.)/i.test(primaCella);

/**
 * Le coppie «colonna: valore» della riga del totale, con la colonna di ogni cella (le celle che occupano più colonne
 * prendono il nome della prima). Si saltano la prima cella (l'etichetta) e le celle vuote o «—».
 */
export function coppieTotale(etichette: string[], celle: { testo: string; colSpan: number }[]): { colonna: string; valore: string }[] {
  const out: { colonna: string; valore: string }[] = [];
  let c = 0;
  celle.forEach((x, i) => {
    const v = x.testo.replace(/\s+/g, " ").trim();
    if (i > 0 && v && v !== "—" && v !== "-") out.push({ colonna: etichette[c] || `Colonna ${c + 1}`, valore: v });
    c += Math.max(1, x.colSpan || 1);
  });
  return out;
}

/**
 * Quali righe del piede sono totali: con Amazon e GLS nello stesso elenco sono due («Totale Amazon», «Totale GLS») e nella
 * striscia vanno tutte, ognuna con la sua etichetta. `primeCelle` = la prima cella di ogni riga del piede.
 */
export const righeDiTotale = (primeCelle: string[]): number[] => primeCelle.flatMap((c, i) => (eTotale(c) ? [i] : []));

type Misura = { top: number; bottom: number };
/**
 * La striscia serve? Sì quando la tabella è sullo schermo e il suo totale non si vede ancora. `basso` = dove finisce la
 * parte di schermo libera. Una tabella dentro un riquadro che scorre (`riquadro`) si vede solo dentro il riquadro: il
 * totale è nascosto anche se sta sotto il suo bordo, e quando il riquadro è salito oltre metà schermo la striscia sparisce,
 * per non coprire quello che c'è sotto.
 */
export function totaleNascosto({ tabella, totale, riquadro, basso }: { tabella: Misura; totale: { top: number }; riquadro?: Misura | null; basso: number }): boolean {
  const top = Math.max(tabella.top, riquadro?.top ?? -Infinity), bottom = Math.min(tabella.bottom, riquadro?.bottom ?? Infinity);
  return top < basso - 80 && bottom > basso / 2 && totale.top > Math.min(basso, riquadro?.bottom ?? Infinity);
}

/**
 * Dove scorrere per portare il totale a metà: prima dentro il riquadro (`riquadro` = nuovo scrollTop, null se non c'è),
 * poi la pagina, contando di quanto la riga si è già spostata scorrendo il riquadro.
 */
export function versoIlTotale({ totale, riquadro, pagina }: { totale: { top: number }; riquadro?: { top: number; altezza: number; scroll: number; scrollMax: number } | null; pagina: { scroll: number; altezza: number } }): { riquadro: number | null; pagina: number } {
  const r = riquadro ? Math.min(riquadro.scrollMax, Math.max(0, riquadro.scroll + totale.top - riquadro.top - riquadro.altezza / 2)) : null;
  const top = totale.top - (riquadro && r !== null ? r - riquadro.scroll : 0);
  return { riquadro: r, pagina: Math.max(0, pagina.scroll + top - pagina.altezza / 2) };
}
