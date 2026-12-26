/** Le pagine in cui «un file delle rotte previste aspetta di essere salvato» sta in cima (titolare 26/12/2026: altrove solo nella campanella). */
export const PAGINE_AVVISO_FORECAST = ["/inizio", "/home", "/fatture-amazon/forecast"];

/**
 * Un avviso sta in cima a questa pagina? Tutti sì, tranne quello del file di rotte previste non salvato, che si riconosce
 * dall'indirizzo con l'impronta del file (`segnoFile`) e fuori dalle sue tre pagine resta solo nella campanella.
 */
export function staInCima(avviso: { href: string | null }, percorso: string): boolean {
  const delForecast = /^\/fatture-amazon\/forecast\?(.*&)?file=/.test(avviso.href ?? "");
  return !delForecast || PAGINE_AVVISO_FORECAST.includes(percorso);
}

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
