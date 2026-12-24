import "server-only";
import { unstable_cache } from "next/cache";
import { db } from "@/lib/db";
import { CACHE_MAX_SECONDI, versioneDati } from "@/lib/versioneDati";
import { dsAmazon } from "@/domain/fatture/fatturato";
import { impacchetta, spacchetta, type Pacco } from "@/domain/forecast/impacchetta";
import type { RigaStorico } from "@/domain/forecast/storico";
import type { RigaCalibrazione } from "@/domain/forecast/tariffe";

/*
 * Le due letture pesanti di Forecast e Storico forecast: tutte le rotte di tutti i file di forecast e le righe di fattura da
 * cui si ricavano le tariffe. Le somma il database (una riga per giorno e gruppo, i conti delle pagine sono gli stessi) e
 * restano in cache finché i dati non cambiano. In cache va la lettura, non il risultato: quello passerebbe i 2 MB.
 */

const inCache = (v: string, nome: string, leggi: () => Promise<Pacco>): Promise<Pacco> =>
  // senza versione non si può sapere se i dati sono cambiati: si legge dal database
  v ? unstable_cache(leggi, [nome, "1", v], { revalidate: CACHE_MAX_SECONDI })() : leggi();

/**
 * `rotte`: le rotte di tutti i forecast caricati, per file, giorno, station, ciclo e classe. `righe`: le righe di fattura dal
 * giorno `da` in poi, per station, giorno e classe. Le station sono già quelle che fanno le rotte (DVN5 e DVN6 in DVN1, DLZ3 in DLZ2).
 */
export async function lettureForecast(da: string): Promise<{ rotte: RigaStorico[]; righe: RigaCalibrazione[] }> {
  const v = await versioneDati();
  const [rotte, fatture] = await Promise.all([
    inCache(v, "forecast-rotte", async () => {
      const g = await db.forecastRoute.groupBy({ by: ["fileId", "station", "cycle", "classe", "data"], _sum: { routes: true }, orderBy: [{ station: "asc" }, { classe: "asc" }, { cycle: "asc" }, { fileId: "asc" }, { data: "asc" }] });
      return impacchetta(g.map((r) => ({ chiave: [r.fileId, r.station, r.cycle, r.classe], data: r.data.toISOString().slice(0, 10), valori: [r._sum.routes ?? 0] })), 1);
    }),
    // gli importi viaggiano in centesimi interi: così tornano identici
    inCache(v, `forecast-fatture-${da}`, async () => {
      const g = await db.amazonInvoiceLine.groupBy({ by: ["ds", "classe", "data"], where: { data: { gte: new Date(`${da}T00:00:00Z`) } }, _sum: { quantita: true, avere: true }, orderBy: [{ ds: "asc" }, { classe: "asc" }, { data: "asc" }] });
      return impacchetta(g.map((r) => ({ chiave: [r.ds, r.classe], data: r.data.toISOString().slice(0, 10), valori: [r._sum.quantita ?? 0, Math.round(Number(r._sum.avere ?? 0) * 100)] })), 2);
    }),
  ]);
  return {
    rotte: spacchetta(rotte).map((r) => ({ fileId: r.chiave[0], data: r.data, station: dsAmazon(r.chiave[1]), cycle: r.chiave[2], classe: r.chiave[3], routes: r.valori[0] })),
    righe: spacchetta(fatture).map((r) => ({ ds: dsAmazon(r.chiave[0]), data: r.data, classe: r.chiave[1], quantita: r.valori[0], avere: r.valori[1] / 100 })),
  };
}
