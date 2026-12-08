/**
 * Le assenze per persona e mese in forma compatta per mandarle al browser: una riga = una lista di numeri, con mesi,
 * station e persone scritti una volta sola; gli zeri in fondo alla riga non si scrivono. Mandate com'erano (un oggetto
 * con dodici campi per ogni persona e mese) la pagina pesava 1,5 MB. Non si perde nulla: `espandi(compatta(righe))`
 * ridà le stesse righe, nello stesso ordine.
 */
import type { RigaPersona } from "@/domain/personale/analisi";

export type PersoneCompatte = { mesi: string[]; stations: string[]; persone: [codice: string, nome: string][]; righe: number[][] };
/** i primi quattro numeri ci sono sempre: mese, station, gruppo (0 = SIC, 1 = STD), persona */
const FISSI = 4;

export function compatta(righe: RigaPersona[]): PersoneCompatte {
  const mesi: string[] = [], stations: string[] = [], persone: [string, string][] = [];
  const iMese = new Map<string, number>(), iStation = new Map<string, number>(), iPersona = new Map<string, number>();
  const indice = <T,>(m: Map<string, number>, lista: T[], chiave: string, valore: T) => { let i = m.get(chiave); if (i === undefined) { i = lista.push(valore) - 1; m.set(chiave, i); } return i; };
  return {
    mesi, stations, persone,
    righe: righe.map((r) => {
      const t = [
        indice(iMese, mesi, r.mese, r.mese), indice(iStation, stations, r.station, r.station), r.gruppo === "STD" ? 1 : 0, indice(iPersona, persone, `${r.codice}\u0000${r.nome}`, [r.codice, r.nome]),
        r.ggLavorati, r.ggMalattia, r.ggInfortunio, r.ggAltre, r.ggNonRetribuite ?? 0, r.ggIngiustificate ?? 0, r.ggMalattiaFiglio ?? 0,
      ];
      while (t.length > FISSI && t[t.length - 1] === 0) t.pop();
      return t;
    }),
  };
}

export function espandi(c: PersoneCompatte): RigaPersona[] {
  return c.righe.map((t) => {
    const [codice, nome] = c.persone[t[3]];
    return {
      mese: c.mesi[t[0]], station: c.stations[t[1]], gruppo: t[2] === 1 ? "STD" : "SIC", codice, nome,
      ggLavorati: t[4] ?? 0, ggMalattia: t[5] ?? 0, ggInfortunio: t[6] ?? 0, ggAltre: t[7] ?? 0, ggNonRetribuite: t[8] ?? 0, ggIngiustificate: t[9] ?? 0, ggMalattiaFiglio: t[10] ?? 0,
    };
  });
}
