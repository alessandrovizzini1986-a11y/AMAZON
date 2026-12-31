import { eMalattia } from "./eventiMalattia";

/**
 * Malattia nel tracking, ma lavoro in busta (titolare 31/12/2026: a un dipendente 14 giorni di malattia di novembre erano
 * stati pagati come lavorati, e il sito lo diceva solo in una riga tra 32 differenze di ore). Si guarda giorno per giorno:
 * nel tracking quel giorno c'è solo malattia, nel calendario della busta ci sono ore di lavoro e nessuna malattia.
 * Una malattia finita in busta come ferie, permesso, infortunio o visita medica non è questo caso: lì il giorno non risulta
 * lavorato. Puro: le letture sono in src/lib/personale/malattiaPagata.ts.
 */
export type GiornoLavoratoInBusta = {
  id: string; codice: string; nome: string; station: string;
  /** mese di lavoro e mese della busta, AAAA-MM */ meseLavoro: string; mese: string;
  /** giorno del mese */ g: number; ore: number;
  /** i codici di assenza scritti quel giorno nel calendario della busta */ codici: string[];
  /** la paga di un giorno scritta in busta («Retribuzione»); null = non si legge */ euroGiorno: number | null;
};
export type MalattiaPagata = {
  id: string; codice: string; nome: string; station: string; meseLavoro: string; mese: string;
  /** AAAA-MM-GG, in ordine */ giorni: string[]; ore: number;
  /** paga di un giorno × giorni, senza trasferte; null = la paga di un giorno non si legge */ euro: number | null;
  /** in quanti di quei giorni ha consegnato su Amazon: se più di zero può essere sbagliato il tracking; null = non si sa chi è sul portale */ consegne: number | null;
};

export function malattiaPagata(righe: readonly GiornoLavoratoInBusta[], consegne: ReadonlyMap<string, ReadonlySet<string>> = new Map()): MalattiaPagata[] {
  const per = new Map<string, { r: GiornoLavoratoInBusta; giorni: Map<string, number> }>();
  for (const r of righe) {
    if (!(r.ore > 0) || r.codici.some(eMalattia)) continue;
    const k = `${r.mese}|${r.station}|${r.codice}`, d = `${r.meseLavoro}-${String(r.g).padStart(2, "0")}`;
    const x = per.get(k) ?? { r, giorni: new Map<string, number>() };
    x.giorni.set(d, r.ore); // la stessa persona in due file del tracking: il giorno conta una volta sola
    per.set(k, x);
  }
  return [...per.values()].map(({ r, giorni }) => {
    const gg = [...giorni.keys()].sort(), c = consegne.get(r.codice);
    return {
      id: r.id, codice: r.codice, nome: r.nome, station: r.station, meseLavoro: r.meseLavoro, mese: r.mese, giorni: gg,
      ore: Math.round([...giorni.values()].reduce((a, x) => a + x, 0) * 100) / 100,
      euro: r.euroGiorno === null ? null : Math.round(r.euroGiorno * gg.length * 100) / 100,
      consegne: c ? gg.filter((d) => c.has(d)).length : null,
    };
  }).sort((a, b) => b.mese.localeCompare(a.mese) || b.giorni.length - a.giorni.length || a.nome.localeCompare(b.nome));
}

/** «dal 2 al 6, dal 9 al 13, il 16»: i giorni di fila insieme. */
export function giorniInParole(giorni: readonly string[]): string {
  const n = giorni.map((d) => Number(d.slice(8))), pezzi: [number, number][] = [];
  for (const g of n) { const u = pezzi.at(-1); if (u && g === u[1] + 1) u[1] = g; else pezzi.push([g, g]); }
  const il = (g: number) => (g === 8 || g === 11 ? `l'${g}` : `il ${g}`), dal = (g: number) => (g === 8 || g === 11 ? `dall'${g}` : `dal ${g}`), al = (g: number) => (g === 8 || g === 11 ? `all'${g}` : `al ${g}`);
  return pezzi.map(([a, b]) => (a === b ? il(a) : `${dal(a)} ${al(b)}`)).join(", ");
}
