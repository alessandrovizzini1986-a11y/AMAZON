import type { Griglia } from "@/domain/fatture/fatturato";

const eur = (x: number) => `${Math.round(x).toLocaleString("it-IT", { useGrouping: "always" } as Intl.NumberFormatOptions)} €`;
const gma = (d: string) => d.split("-").reverse().join("/");

export type TestaFatturato = {
  frase: string;
  /** l'ultimo mese chiuso dell'anno con il suo fatturato; null = nessun mese dell'anno è ancora chiuso */
  mese: { numero: number; valore: number } | null;
  /** lo stesso mese un anno prima; null = non c'è */
  annoPrima: { valore: number; delta: number } | null;
};

/**
 * La risposta in testa al Fatturato, dalle griglie Mese × DS dell'anno e di quello prima (sempre quelle, qualunque vista sia
 * aperta sotto). `parziale` = la regola della pagina per un mese non ancora chiuso: un mese parziale non si confronta.
 */
export function testaFatturato(x: { anno: number; g: Griglia; prec: Griglia | null; parziale: (mese: number) => boolean; annoChiuso: boolean; ultimoGiorno: string; station: string | null }): TestaFatturato {
  const chiusi = x.g.righe.map(Number).filter((m) => !x.parziale(m) && x.g.totRiga[String(m)]), numero = chiusi[chiusi.length - 1];
  const mese = numero ? { numero, valore: x.g.totRiga[String(numero)] } : null;
  const prima = mese ? x.prec?.totRiga[String(mese.numero)] || null : null;
  return {
    frase: `Nel ${x.anno} ${x.station ? `${x.station} ha` : "abbiamo"} fatturato ad Amazon ${eur(x.g.totale)} senza IVA${x.annoChiuso || !x.ultimoGiorno ? "" : `, fino al ${gma(x.ultimoGiorno)}`}.`,
    mese, annoPrima: mese && prima ? { valore: prima, delta: ((mese.valore - prima) / prima) * 100 } : null,
  };
}
