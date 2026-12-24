import { MARCA_SIC_MESE } from "./sic";

/** Il totale di una station in una stima salvata (voce TOTALE), già sommato dal database. */
export type TotaleStima = { mese: string; popolazione: string; creataIl: string; versioneParametri: string | null; station: string; importo: number };

const mesePrima = (m: string) => { const [a, b] = m.split("-").map(Number); return b === 1 ? `${a - 1}-12` : `${a}-${String(b - 1).padStart(2, "0")}`; };

/**
 * I totali delle stime salvate, tutti da una lettura sola (prima la pagina rileggeva ogni mese una o due volte).
 * `stazioni` = i codici da contare (DVN1 con DVN5 e DVN6); senza, tutti.
 */
export function totaliStime(righe: TotaleStima[], stazioni?: string[]) {
  const conta = (r: TotaleStima) => !stazioni || stazioni.includes(r.station);
  const ultima = (rs: TotaleStima[]) => rs.reduce<string | null>((m, r) => (m === null || r.creataIl > m ? r.creataIl : m), null);
  const di = (mese: string, pop: string) => righe.filter((r) => r.mese === mese && r.popolazione === pop);
  const somma = (rs: TotaleStima[]) => rs.filter(conta).reduce((t, r) => t + r.importo, 0);
  /** L'ultima stima salvata del mese che ha almeno una delle station scelte; null se non ce n'è. */
  const delMese = (mese: string, pop: string): number | null => {
    const rs = di(mese, pop).filter(conta), u = ultima(rs);
    return u === null ? null : somma(rs.filter((r) => r.creataIl === u));
  };
  /** La busta SIC pagata nel mese, con la stessa regola di `stimaSicPagataNel` (costi/dati.ts). */
  const sicPagataNel = (mesePaga: string): number | null => {
    const salvata = (m: string) => { const rs = di(m, "SIC"), u = ultima(rs); return u === null ? null : rs.filter((r) => r.creataIl === u); };
    const marcata = (rs: TotaleStima[]) => !!rs[0].versioneParametri?.includes(MARCA_SIC_MESE);
    const s = salvata(mesePaga);
    if (s && marcata(s)) return somma(s);
    const vecchia = salvata(mesePrima(mesePaga));
    return vecchia && !marcata(vecchia) ? somma(vecchia) : null;
  };
  return { mesi: [...new Set(righe.filter(conta).map((r) => r.mese))], delMese, sicPagataNel };
}
