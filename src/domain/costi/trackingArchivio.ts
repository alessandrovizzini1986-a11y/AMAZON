/**
 * I tracking che servono ai costi (Fine mese e Metà mese): quanti ci sono nell'archivio delle Presenze e quali mancano. Si
 * caricano in un posto solo, Presenze → Archivio file (titolare 24/12/2026): qui c'è lo stato, non una seconda porta.
 */
export type TrackingArchivio = { station: string; tipo: string; hash: string };
export const TIPI_TRACKING = ["SIC", "STD"] as const;

export type StatoTracking = { ci: number; attesi: number; /** «DER1 SIC» */ mancano: string[]; /** «Tracking 12 su 14: mancano DER1 SIC e DLO4 STD» */ frase: string };

export function statoTracking(archivio: Pick<TrackingArchivio, "station" | "tipo">[], stations: readonly string[]): StatoTracking {
  const qui = new Set(archivio.map((a) => `${a.station} ${a.tipo}`));
  const tutti = stations.flatMap((s) => TIPI_TRACKING.map((t) => `${s} ${t}`)), mancano = tutti.filter((x) => !qui.has(x));
  const ci = tutti.length - mancano.length, testa = `Tracking ${ci} su ${tutti.length}`;
  const elenco = mancano.length > 1 ? `${mancano.slice(0, -1).join(", ")} e ${mancano[mancano.length - 1]}` : mancano[0];
  return { ci, attesi: tutti.length, mancano, frase: !ci ? `${testa}: non ce n'è ancora nessuno` : mancano.length ? `${testa}: ${mancano.length === 1 ? "manca" : "mancano"} ${elenco}` : `${testa}: ci sono tutti` };
}

/** L'impronta dei tracking in archivio: se dopo il calcolo è un'altra, il calcolo è stato fatto con file che non sono più quelli. */
export const firmaTracking = (archivio: Pick<TrackingArchivio, "hash">[]) => archivio.map((a) => a.hash).sort().join("|");
