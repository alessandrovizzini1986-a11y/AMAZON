/**
 * Quando è stata letta l'ultima Lista Targhe: dal registro, dalla riga più recente che ne ha davvero applicata una. La pagina
 * scrive i nomi dei file in `fonte`, lo script della sessione in `lista`: una riga senza il nome della Lista non conta.
 */
export function giornoUltimaLista(righe: { action: string; meta: unknown; createdAt: Date }[]): Date | null {
  const conLista = righe.filter((r) => { const m = r.meta as { fonte?: unknown; lista?: unknown } | null; const nome = r.action === "flotta.riconciliazione" ? m?.lista : m?.fonte; return typeof nome === "string" && nome.trim() !== ""; });
  return conLista.reduce<Date | null>((m, r) => (!m || r.createdAt > m ? r.createdAt : m), null);
}
