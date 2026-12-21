/**
 * «Altri costi» di Amazon nel Conto economico (titolare 21/12/2026, «sì»): il gruppo «Altri costi» del consuntivo contabile
 * (formazioni e visite mediche, telefoniche, consulenze, attrezzature, DPI…), che prima per Amazon non si contava mentre per GLS sì.
 * Regola, una sola per tutte le pagine:
 *  - nei mesi in cui la contabilità Amazon c'è, vale lei (una DS senza righe ha speso zero: è un dato vero);
 *  - nei mesi senza contabilità è una **stima dichiarata**: la media degli ultimi mesi con la contabilità (fino a tre) per la
 *    stessa DS, come per i furgoni (canoni) e i parcheggi (Parametri). Va tra le stime della riga, mai tra i dati certi;
 *  - se prima non c'è nessun mese con la contabilità, il dato manca: null, non zero.
 * Le righe senza DS restano «non attribuito» (non si assegnano d'ufficio). Puro: niente database.
 */
export const GRUPPO_ALTRI = "ALTRO";
/** Su quanti mesi con la contabilità si fa la media per stimare un mese che non ce l'ha. */
export const MESI_PER_STIMA = 3;

export type RigaContabile = { mese: string; ds: string; gruppo: string; importo: number };
export type AltriCosti = { valore: number | null; /** true = media dei mesi con la contabilità, non il dato del mese */ stima: boolean; /** i mesi da cui viene la stima */ mesi: string[] };

const r2 = (x: number) => Math.round(x * 100) / 100;

/** Prepara la lettura una volta sola: quali mesi hanno la contabilità e quanto vale il gruppo per mese e DS. */
export function altriCostiAmazon(contabilita: RigaContabile[]): (mese: string, ds: string) => AltriCosti {
  const mesiCont = [...new Set(contabilita.map((c) => c.mese))].sort();
  const per = new Map<string, number>();
  for (const c of contabilita) if (c.gruppo === GRUPPO_ALTRI && c.ds) per.set(`${c.mese}|${c.ds}`, (per.get(`${c.mese}|${c.ds}`) ?? 0) + c.importo);
  const haCont = new Set(mesiCont);
  return (mese, ds) => {
    if (haCont.has(mese)) return { valore: r2(per.get(`${mese}|${ds}`) ?? 0), stima: false, mesi: [mese] };
    const prima = mesiCont.filter((m) => m < mese).slice(-MESI_PER_STIMA);
    if (!prima.length) return { valore: null, stima: false, mesi: [] };
    return { valore: r2(prima.reduce((t, m) => t + (per.get(`${m}|${ds}`) ?? 0), 0) / prima.length), stima: true, mesi: prima };
  };
}
