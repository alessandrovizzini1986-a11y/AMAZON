/**
 * Le righe del costo per rotta in forma compatta per mandarle al browser: una riga = una lista di numeri, con i nomi
 * (mesi, station, persone) scritti una volta sola. Mandate com'erano (un oggetto con venti campi per riga) la pagina
 * pesava quasi 2 MB. Non si perde nulla di quello che la pagina usa: `espandi(compatta(righe))` ridà le stesse righe,
 * nello stesso ordine, tranne la mansione, che il browser non usa (sono già solo driver).
 */
import type { RigaRotta } from "@/domain/personale/costoRotta";

const FONTI = ["payroll", "buste", "misto"] as const;
export type RigheCompatte = { mesi: string[]; stations: string[]; persone: [matr: string, nome: string][]; righe: (number | null)[][] };

export function compatta(righe: RigaRotta[]): RigheCompatte {
  const mesi: string[] = [], stations: string[] = [], persone: [string, string][] = [];
  const iMese = new Map<string, number>(), iStation = new Map<string, number>(), iPersona = new Map<string, number>();
  const indice = <T,>(m: Map<string, number>, lista: T[], chiave: string, valore: T) => { let i = m.get(chiave); if (i === undefined) { i = lista.push(valore) - 1; m.set(chiave, i); } return i; };
  return {
    mesi, stations, persone,
    righe: righe.map((r) => [
      indice(iMese, mesi, r.mese, r.mese), indice(iPersona, persone, `${r.matr}\u0000${r.nome}`, [r.matr, r.nome]), indice(iStation, stations, r.station, r.station),
      r.pctPt, FONTI.indexOf(r.fonte), r.costo, r.rotte, r.rotteStimate ? 1 : 0, r.ggMalattia, r.ggInfortunio, r.ggAltre, r.ggAssenze, r.ggFerieRol,
      r.costoRotta, r.costoRottaSenzaAssenze, r.costoAssenze,
    ]),
  };
}

export function espandi(c: RigheCompatte): RigaRotta[] {
  return c.righe.map((t) => {
    const n = (i: number) => t[i] ?? 0, [matr, nome] = c.persone[n(1)];
    return {
      mese: c.mesi[n(0)], matr, nome, station: c.stations[n(2)], mansione: "", pctPt: n(3), fonte: FONTI[n(4)], costo: n(5), rotte: n(6), rotteStimate: t[7] === 1,
      ggMalattia: n(8), ggInfortunio: n(9), ggAltre: n(10), ggAssenze: n(11), ggFerieRol: n(12), costoRotta: t[13], costoRottaSenzaAssenze: t[14], costoAssenze: n(15),
    };
  });
}
