import "server-only";
import { db } from "@/lib/db";
import type { RigaRecap } from "@/domain/personale/recapBuste";

/**
 * Righe del recap dalle buste in archivio: per mese, gruppo e station le persone con una busta (cedolini con importi),
 * il totale di competenze e netto, chi è stato assunto nel mese della busta e chi ha la data di cessazione nel mese.
 * È la fonte unica per "quante persone ogni mese": la usano l'Archivio buste e il Cruscotto.
 */
export async function righeRecapBuste(daMese?: string, opz: { /** true = un errore di lettura si rilancia invece di diventare «nessuna busta» (chi chiama lo deve sapere) */ rilancia?: boolean } = {}): Promise<RigaRecap[]> {
  const seFallisce = <T,>(vuoto: T) => (e: unknown): T => { if (opz.rilancia) throw e; return vuoto; };
  const dove = { totCompetenze: { not: null }, ...(daMese ? { meseBusta: { gte: daMese } } : {}) };
  const [tot, ced] = await Promise.all([
    db.bustaCedolino.groupBy({ by: ["meseBusta", "gruppo", "station"], where: dove, _count: { _all: true }, _sum: { totCompetenze: true, netto: true } }).catch(seFallisce([] as never[])),
    db.bustaCedolino.findMany({ where: { ...dove, OR: [{ dataAssunzione: { not: null } }, { dataCessazione: { not: null } }] }, select: { meseBusta: true, gruppo: true, station: true, dataAssunzione: true, dataCessazione: true } }).catch(seFallisce([] as never[])),
  ]);
  const mov = new Map<string, { e: number; u: number }>();
  for (const c of ced) {
    const k = `${c.meseBusta}|${c.gruppo}|${c.station}`, x = mov.get(k) ?? { e: 0, u: 0 };
    if (c.dataAssunzione?.startsWith(c.meseBusta)) x.e++;
    if (c.dataCessazione?.startsWith(c.meseBusta)) x.u++;
    mov.set(k, x);
  }
  return tot.map((t) => { const m = mov.get(`${t.meseBusta}|${t.gruppo}|${t.station}`); return { mese: t.meseBusta, gruppo: t.gruppo, station: t.station, teste: t._count._all, competenze: t._sum.totCompetenze ?? 0, netto: t._sum.netto ?? 0, entrati: m?.e ?? 0, usciti: m?.u ?? 0 }; });
}
