import "server-only";
import { unstable_cache } from "next/cache";
import { db } from "@/lib/db";
import { getConfigRaw, getConfigStringArray } from "@/lib/config";
import { finestraLive, riepilogoLive, type StationLive } from "@/domain/telematicaLive";
import { posizioniLive, type EsitoPosizioni } from "@/lib/telematica/posizioni";

/** ok = tutti e due i portali GPS hanno risposto; parziale = uno solo; assente = nessuno (i conteggi GPS sono null) */
export type FlottaLive = { versione: 1; lettoIl: string; gps: "ok" | "parziale" | "assente"; station: StationLive[] };

/** il telefono aspetta 15 secondi: se i portali GPS sono lenti si risponde senza di loro */
const ATTESA_GPS_MS = 10_000;

async function gps(): Promise<EsitoPosizioni | null> {
  let t: ReturnType<typeof setTimeout> | undefined;
  const limite = new Promise<null>((r) => { t = setTimeout(() => r(null), ATTESA_GPS_MS); });
  try { return await Promise.race([posizioniLive().catch(() => null), limite]); } finally { clearTimeout(t); }
}

async function calcola(): Promise<FlottaLive> {
  const [gruppi, stazioni, nonAmazon, esito] = await Promise.all([
    db.vehicle.groupBy({ by: ["stationId", "stato"], where: { stato: { not: "DISMESSO" } }, _count: { _all: true } }),
    db.station.findMany({ where: { active: true }, select: { id: true, code: true } }),
    getConfigStringArray("appalto.nonAmazon.stationCodes"),
    gps(),
  ]);
  const codice = new Map(stazioni.map((s) => [s.id, s.code]));
  const errori = esito?.errori.length ?? 2;
  return {
    versione: 1,
    lettoIl: new Date().toISOString(),
    gps: errori === 0 ? "ok" : errori === 1 ? "parziale" : "assente",
    station: riepilogoLive({
      mezzi: gruppi.flatMap((g) => (codice.has(g.stationId) ? [{ station: codice.get(g.stationId)!, stato: g.stato, n: g._count._all }] : [])),
      posizioni: errori >= 2 ? null : esito!.posizioni,
      nonAmazon,
      adesso: Date.now(),
    }),
  };
}

/** Conteggi della flotta per chi ha già l'accesso (connettore per Claude): non dipende da `widget.attivo`. */
export async function flottaAdesso(): Promise<FlottaLive> {
  return unstable_cache(calcola, ["flotta-live", finestraLive(new Date())], { revalidate: 3600 })();
}

/** Gli stessi conteggi per l'indirizzo pubblico del widget; null = spento in Impostazioni (`widget.attivo`). */
export async function flottaLive(): Promise<FlottaLive | null> {
  const attivo = await unstable_cache(() => getConfigRaw("widget.attivo"), ["widget-attivo", finestraLive(new Date())], { revalidate: 3600 })();
  return attivo === "true" ? flottaAdesso() : null;
}
