import { SOSTA_MIN, durataMin, tappeDelGiorno, type Tappa } from "@/domain/telematica";
import { mediana } from "@/domain/gls/giornataTipo";

/**
 * La giornata di un autista GLS vista dalla telematica, da mettere accanto al log scritto a mano (titolare 28/12/2026: «fare extra
 * match»). La vede solo chi ha `gls.telematica`. Partenza e rientro sono il primo e l'ultimo tratto di almeno un chilometro: gli
 * spostamenti in piazzale non sono un giro. Provato su 1.601 uscite: di mezzo 7 minuti dopo la partenza del log e 1 dopo il rientro.
 * Le soste (tre minuti o più, come nelle pagine della telematica) si contano solo tra quella partenza e quel rientro. Mai vie né luoghi.
 */
export type GiornoGps = { data: string; targa: string; /** gli orari del log di quella targa in quel giorno */ u1: number | null; e2: number | null; parte: number | null; rientra: number | null; km: number; guida: number; fermoAcceso: number; soste: number; sostaLunga: number | null };
export const KM_GIRO = 1;
const minuti = (o: string) => Number(o.slice(0, 2)) * 60 + Number(o.slice(3, 5));
export function giornoGps(r: { data: string; targa: string; u1: number | null; e2: number | null; km: number; guidaSec: number; fermoMotoreAccSec: number; tappe: Tappa[] | null }): GiornoGps {
  const tappe = tappeDelGiorno(r.tappe), giri = tappe.filter((t) => t.t === "G" && t.km >= KM_GIRO && durataMin(t) > 0);
  const soste = giri.length ? tappe.slice(tappe.indexOf(giri[0]), tappe.indexOf(giri[giri.length - 1])).filter((t) => t.t === "S").map(durataMin).filter((m) => m >= SOSTA_MIN) : [];
  return { data: r.data, targa: r.targa, u1: r.u1, e2: r.e2, parte: giri.length ? minuti(giri[0].da) : null, rientra: giri.length ? minuti(giri[giri.length - 1].a) : null, km: r.km, guida: Math.round(r.guidaSec / 60), fermoAcceso: Math.round(r.fermoMotoreAccSec / 60), soste: soste.length, sostaLunga: soste.length ? Math.max(...soste) : null };
}
export type TipoGps = { giorni: number; parte: number | null; rientra: number | null; km: number | null; guida: number | null; fermoAcceso: number | null; soste: number | null; sostaLunga: number | null };
/** La giornata tipo: il valore di mezzo di ogni voce, come per il log. */
export function tipoGps(xs: readonly GiornoGps[]): TipoGps {
  const m = (f: (g: GiornoGps) => number | null) => mediana(xs.map(f).filter((x): x is number => x !== null));
  return { giorni: xs.length, parte: m((g) => g.parte), rientra: m((g) => g.rientra), km: m((g) => g.km), guida: m((g) => g.guida || null), fermoAcceso: m((g) => (g.guida ? g.fermoAcceso : null)), soste: m((g) => (g.parte === null ? null : g.soste)), sostaLunga: m((g) => g.sostaLunga) };
}
/** Il log scritto a mano e la telematica dicono orari lontani: è da guardare, non un errore certo. */
export const DIVERSI_MINUTI = 30;
export const scartoOrari = (g: GiornoGps) => ({ parte: g.u1 === null || g.parte === null ? null : g.parte - g.u1, rientra: g.e2 === null || g.rientra === null ? null : g.rientra - g.e2 });
