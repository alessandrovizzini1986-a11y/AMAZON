/**
 * La riga «Totale» delle tabelle (regola del titolare, 17/12/2026): somme e conteggi scritti sempre allo stesso modo.
 * Dove ogni riga è una persona, un file o una richiesta il totale è un conteggio.
 */
export const sommaDi = <T>(xs: readonly T[], f: (x: T) => number | null | undefined): number => xs.reduce((a, x) => a + (f(x) ?? 0), 0);

/** «1 persona», «1.234 persone». */
export const quante = (n: number, una: string, tante: string) => `${n.toLocaleString("it-IT", { useGrouping: "always" } as Intl.NumberFormatOptions)} ${n === 1 ? una : tante}`;

/** Quanti valori diversi ci sono: persone in un elenco dove la stessa persona può avere più righe. */
export const diversi = <T>(xs: readonly T[], f: (x: T) => string): number => new Set(xs.map(f)).size;

/** Amazon e GLS non si sommano mai: con tutti e due nell'elenco le righe di totale sono due, altrimenti una sola. */
export function totaliPerAppalto<T>(xs: readonly T[], eGls: (x: T) => boolean): { nome: string; righe: T[] }[] {
  const gls = xs.filter(eGls), amazon = xs.filter((x) => !eGls(x));
  if (gls.length && amazon.length) return [{ nome: "Totale Amazon", righe: amazon }, { nome: "Totale GLS", righe: gls }];
  return xs.length ? [{ nome: "Totale", righe: [...xs] }] : [];
}
