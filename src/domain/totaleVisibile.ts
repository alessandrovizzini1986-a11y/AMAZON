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
