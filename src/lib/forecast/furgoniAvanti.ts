import "server-only";
import { storicoRotte } from "@/lib/portale-sync/previsioneRotte";
import { storicoMassime } from "@/domain/forecast/previsioneRotte";
import { furgoniAvanti, type FurgoniAvanti } from "@/domain/forecast/furgoniAvanti";
import { furgoniRiunione } from "@/domain/riunione";
import { pianoRiconsegne } from "@/lib/flotta/riconsegne";
import { DS_FATTURATO } from "@/domain/fatture/fatturato";

export type DatiFurgoniAvanti = { station: FurgoniAvanti[]; /** furgoni a piano delle riconsegne finito, per station; null = il piano non si legge adesso */ dopo: Record<string, number | null> | null };

/** `ho` = i furgoni che possono uscire oggi, per station (già contati dalla pagina). null = lo storico delle rotte non si legge adesso: non è «niente». */
export async function datiFurgoniAvanti(oggi: string, ho: Record<string, number>): Promise<DatiFurgoniAvanti | null> {
  const [st, piano] = await Promise.all([
    storicoRotte(oggi).catch((e) => { console.error("[furgoni avanti] storico", e); return null; }),
    pianoRiconsegne().then((x) => x.righe).catch((e) => { console.error("[furgoni avanti] riconsegne", e); return null; }),
  ]);
  if (!st) return null;
  const flotta = DS_FATTURATO.map((ds) => ({ ds, ho: ho[ds] ?? null, servono: null }));
  return {
    station: furgoniAvanti(storicoMassime(st.giorni, oggi, st.fatturatoFinoAl), oggi, DS_FATTURATO),
    dopo: piano && Object.fromEntries(furgoniRiunione(flotta, piano, oggi).map((f) => [f.ds, f.dopo])),
  };
}
