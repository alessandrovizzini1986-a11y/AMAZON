/** Quanti avvisi personali arrivano in pagina, dal più recente. */
export const AVVISI_IN_PAGINA = 10;

/**
 * Il conto degli avvisi non ancora letti. `totale` = quelli non letti sul sito, compresi quelli che in pagina non ci stanno;
 * `chiusi` = quelli appena chiusi qui, che il sito può non aver ancora tolto dal suo conto.
 */
export function contoAvvisi(ricevuti: readonly { id: string }[], chiusi: readonly string[], totale: number): { nonLetti: number; piuVecchi: number } {
  const inPagina = ricevuti.filter((x) => !chiusi.includes(x.id)).length;
  const nonLetti = Math.max(inPagina, totale - (ricevuti.length - inPagina));
  return { nonLetti, piuVecchi: nonLetti - inPagina };
}
