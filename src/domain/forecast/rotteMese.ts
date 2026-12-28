import { addGiorni, inizioSettimana } from "@/domain/forecast/settimane";
import { andamento, storicoDiTipo, TIPI_ROTTA, type GiornoStorico, type TipoRotta } from "@/domain/forecast/previsioneRotte";

/**
 * Un mese «in base all'anno prima» (titolare 28/12/2026: «la previsione rotte e rotta max di gennaio in base al 2026?»).
 * Regola, tipo per tipo e station per station: rotte fatte nello stesso mese dell'anno prima × andamento delle ultime otto settimane
 * (le stesse otto settimane di un anno fa, `andamento`). La massima è il giorno più pieno di quel mese, con la stessa correzione.
 * È una seconda opinione da mettere accanto alle rotte previste da Amazon, che comandano dove ci sono.
 */
export type TipoBase = { annoFa: number | null; fattore: number | null; stima: number | null };
export type BaseAnnoPrima = {
  tipi: Record<TipoRotta, TipoBase>;
  /** somma dei tipi che un anno fa c'erano; null se manca la base delle Next */ rotte: number | null;
  /** tipi che oggi si fanno e un anno fa no (o quasi): qui non ci sono, e la stima è più bassa del vero */ nuovi: TipoRotta[];
  massima: number | null;
};

const meseDi = (m: string) => { const [a, n] = m.split("-").map(Number); return { dal: `${m}-01`, al: new Date(Date.UTC(a, n, 0)).toISOString().slice(0, 10) }; };
const annoPrima = (m: string) => `${Number(m.slice(0, 4)) - 1}${m.slice(4)}`;
const vero = (g: GiornoStorico, oggi: string) => g.rotte !== null && g.fonte !== "oggi" && g.data < oggi;
/** rotte vere di un mese; null se il mese non è finito, o se un giorno con rotte previste non le ha ancora */
const fatte = (xs: GiornoStorico[], m: string, oggi: string): number | null => {
  const { dal, al } = meseDi(m); if (al >= oggi) return null;
  const del = xs.filter((g) => g.data >= dal && g.data <= al), con = del.filter((g) => vero(g, oggi));
  return !con.length || del.some((g) => !vero(g, oggi) && (g.uso ?? 0) > 0) ? null : con.reduce((a, g) => a + g.rotte!, 0);
};

/** Oltre il triplo di un anno fa non è un andamento: è un tipo di rotta cominciato dopo, e non si può moltiplicare. */
const TROPPO = 3;
/** Un tipo conta come «nuovo» solo se oggi pesa almeno il 3% delle rotte della station: qualche rotta isolata non cambia la stima. */
const PESA = 0.03;

export function baseAnnoPrima(storico: GiornoStorico[], oggi: string, ds: string, mese: string, fino = inizioSettimana(oggi)): BaseAnnoPrima {
  const a = annoPrima(mese), { dal, al } = meseDi(a), nuovi: TipoRotta[] = [], adesso = (xs: GiornoStorico[]) => xs.reduce((x, g) => x + (g.ds === ds && vero(g, oggi) && g.data >= addGiorni(fino, -56) && g.data < fino ? g.rotte! : 0), 0), tutte = adesso(storico);
  const tipi = Object.fromEntries(TIPI_ROTTA.map((t): [TipoRotta, TipoBase] => {
    const xs = storicoDiTipo(storico, t).filter((g) => g.ds === ds), annoFa = fatte(xs, a, oggi), f = andamento(xs, oggi, [ds], 8, fino).fattore, cominciato = annoFa !== null && t !== "next" && (annoFa === 0 || (f !== null && f > TROPPO));
    if (cominciato && adesso(xs) > tutte * PESA) nuovi.push(t);
    return [t, { annoFa, fattore: cominciato ? null : f, stima: cominciato ? 0 : annoFa !== null && f !== null ? annoFa * f : null }];
  })) as Record<TipoRotta, TipoBase>;
  const next = tipi.next.stima, rotte = !next ? null : TIPI_ROTTA.some((t) => tipi[t].stima === null) ? null : TIPI_ROTTA.reduce((x, t) => x + tipi[t].stima!, 0);
  let massima: number | null = null;
  if (rotte !== null) for (const g of storico) if (g.ds === ds && g.data >= dal && g.data <= al && g.furgoniTipi) {
    const v = TIPI_ROTTA.reduce((x, t) => x + g.furgoniTipi![t] * (tipi[t].fattore ?? 0), 0);
    if (v > (massima ?? 0)) massima = v;
  }
  return { tipi, rotte: rotte === null ? null : Math.round(rotte), nuovi, massima: massima === null ? null : Math.round(massima) };
}

/** Quanto avrebbe sbagliato questa stima nei mesi chiusi (andamento noto all'inizio del mese): errore medio in %, sulle station sommate. */
export function provaAnnoPrima(storico: GiornoStorico[], oggi: string, ds: readonly string[]): { errore: number | null; mesi: number } {
  const errori: number[] = [], primo = storico.reduce((a, g) => (g.data < a ? g.data : a), oggi);
  for (let k = 1; k <= 11; k++) {
    const m = new Date(Date.UTC(Number(oggi.slice(0, 4)), Number(oggi.slice(5, 7)) - 1 - k, 1)).toISOString().slice(0, 7);
    if (`${annoPrima(m)}-01` < primo) break;
    let stima = 0, reale = 0, n = 0;
    for (const s of ds) {
      const r = fatte(storico.filter((g) => g.ds === s), m, oggi), b = baseAnnoPrima(storico, oggi, s, m, inizioSettimana(`${m}-01`)).rotte;
      if (r === null || b === null) continue; // una station che un anno prima non c'era resta fuori da tutti e due i lati
      stima += b; reale += r; n++;
    }
    if (n && reale > 0) errori.push(Math.abs(stima - reale) / reale * 100);
  }
  return { errore: errori.length >= 3 ? errori.reduce((a, x) => a + x, 0) / errori.length : null, mesi: errori.length };
}
