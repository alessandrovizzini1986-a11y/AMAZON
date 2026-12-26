/**
 * La risposta in testa a Fatture: fino a che numero arrivano e se ne aspetta qualcuna. «In attesa» = arrivate dal giro del
 * portale e non ancora prese per il proprio file (`DAL_GIRO`): non dice se ne manca una né se una è da contestare, quindi non
 * si scrive mai «niente da fare». Null = il sito non è riuscito a leggere.
 */
export function fraseFatture(x: { ultimo: string | null; inAttesa: number | null }): { testo: string; daPrendere: boolean } {
  const fino = x.ultimo ? `Nel sito ci sono le fatture fino alla ${x.ultimo}. ` : "", n = x.inAttesa;
  if (n === null) return { testo: `${fino}Non riesco a leggere se ce ne sono di nuove. Ricarica la pagina.`, daPrendere: false };
  if (!n) return { testo: `${fino}Dal giro del portale non ne è arrivata nessuna da copiare.`, daPrendere: false };
  return { testo: `${fino}${n === 1 ? "Una è nuova: se tieni il tuo file, copiala." : `${n} sono nuove: se tieni il tuo file, copiale.`}`, daPrendere: true };
}
