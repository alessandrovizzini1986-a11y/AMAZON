/**
 * Forma compatta dei punti dello storico per mandarli al browser: una riga di numeri per punto, con station e date
 * in un elenco a parte. Non si perde niente: `espandi(comprimi(p))` ridà gli stessi punti, numero per numero.
 * I campi che si ricavano dagli altri (numero di settimana, anticipo, rotte = next + same, furgoni = picco next + picco same)
 * non viaggiano e si ricalcolano con la stessa formula di `src/domain/forecast/storico.ts`.
 */
import { numeroSettimana } from "@/domain/forecast/settimane";
import type { PuntoVersione } from "@/domain/forecast/storico";

/** [station, settimana, versione, rotteND, rotteSD, piccoND, piccoSD, piccoStessoGiorno, swaSimulate, parziale, eur, eurND, eurSD, giorniND, giorniSD]; giorni = 0 se tutti a zero */
type Riga = [number, number, number, number, number, number, number, number, number, 0 | 1, number, number, number, number[] | 0, number[] | 0];
export type PuntiCompatti = { stations: string[]; date: string[]; righe: Riga[] };

const giorni = (g: number[]): number[] | 0 => (g.length === 7 && g.every((x) => x === 0) ? 0 : g);

export function comprimi(punti: PuntoVersione[]): PuntiCompatti {
  const stations: string[] = [], date: string[] = [];
  const iS = new Map<string, number>(), iD = new Map<string, number>();
  const indice = (m: Map<string, number>, elenco: string[], v: string) => { let i = m.get(v); if (i === undefined) { i = elenco.length; elenco.push(v); m.set(v, i); } return i; };
  const righe = punti.map((x): Riga => [
    indice(iS, stations, x.station), indice(iD, date, x.settimana), indice(iD, date, x.versione),
    x.rotteND, x.rotteSD, x.piccoND, x.piccoSD, x.piccoStessoGiorno, x.swaSimulate, x.parziale ? 1 : 0,
    x.eur, x.eurND, x.eurSD, giorni(x.giorniND), giorni(x.giorniSD),
  ]);
  return { stations, date, righe };
}

export function espandi(c: PuntiCompatti): PuntoVersione[] {
  const week = c.date.map((d) => numeroSettimana(d));
  return c.righe.map(([s, w, v, rotteND, rotteSD, piccoND, piccoSD, piccoStessoGiorno, swaSimulate, parziale, eur, eurND, eurSD, gND, gSD]) => {
    const settimana = c.date[w], versione = c.date[v];
    return {
      station: c.stations[s], settimana, week: week[w], rotte: rotteND + rotteSD, rotteND, rotteSD,
      furgoni: piccoND + piccoSD, piccoND, piccoSD, piccoStessoGiorno, swaSimulate, parziale: parziale === 1,
      giorniND: gND === 0 ? Array<number>(7).fill(0) : gND, giorniSD: gSD === 0 ? Array<number>(7).fill(0) : gSD,
      versione, versioneWeek: week[v], anticipo: Math.round((Date.parse(settimana) - Date.parse(versione)) / (7 * 864e5)), eur, eurND, eurSD,
    };
  });
}
