/**
 * La risposta in testa a Fatture: fino a che numero arrivano e se ne aspetta qualcuna. «In attesa» = arrivate dal giro del
 * portale e non ancora prese per il proprio file (`DAL_GIRO`): non dice se ne manca una né se una è da contestare, quindi non
 * si scrive mai «niente da fare». Null = il sito non è riuscito a leggere.
 */
export function fraseFatture(x: { ultimo: string | null; inAttesa: number | null }): { testo: string; daPrendere: boolean } {
  const fino = x.ultimo ? `Sul sito ci sono le fatture fino alla n. ${x.ultimo}. ` : "", n = x.inAttesa;
  if (n === null) return { testo: `${fino}Non riesco a leggere se ce ne sono in attesa: riprova tra poco.`, daPrendere: false };
  if (!n) return { testo: `${fino}Nessuna fattura del giro in attesa.`, daPrendere: false };
  return { testo: `${fino}${n === 1 ? "1 fattura arrivata dal giro aspetta: se tieni il tuo file, prendi le righe." : `${n} fatture arrivate dal giro aspettano: se tieni il tuo file, prendi le righe.`}`, daPrendere: true };
}
