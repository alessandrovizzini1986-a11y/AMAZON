import "server-only";
import { db } from "@/lib/db";
import { GIUSTIFICATIVI_DEFAULT } from "@/domain/presenze/regole";
import { DISPATCHER_DEFAULT } from "@/domain/presenze/dispatcher";

/**
 * Liste usate dai controlli: giustificativi e dispatcher attivi, referenti per
 * station. Lette dalle tabelle gestite da ADMIN; se le tabelle non esistono
 * ancora su questo database si usano i valori del kit.
 */
export async function configPresenze(soloStation?: readonly string[]) {
  try {
    const [g, d, r] = await Promise.all([
      db.presenzeGiustificativo.findMany({ orderBy: { codice: "asc" } }),
      // a un operations arrivano solo i nomi delle sue station (o senza station: valgono ovunque)
      db.presenzeDispatcher.findMany({ where: { attivo: true, ...(soloStation ? { OR: [{ station: null }, { station: { in: [...soloStation] } }] } : {}) }, orderBy: [{ cognome: "asc" }, { nome: "asc" }] }),
      db.presenzeReferente.findMany(),
    ]);
    return {
      giustificativi: g.filter((x) => x.attivo && x.giustifica).map((x) => x.codice),
      // sigle che il sito conosce e che non giustificano: quelle imparate così e quelle spente a mano. Non si richiedono più
      sigleNote: g.filter((x) => !x.attivo || !x.giustifica).map((x) => x.codice),
      dispatcher: d.filter((x) => x.ruolo !== "MEZZI").map((x) => `${x.cognome} ${x.nome}`),
      mezzi: d.filter((x) => x.ruolo === "MEZZI").map((x) => `${x.cognome} ${x.nome}`),
      referenti: Object.fromEntries(r.filter((x) => x.nome.trim()).map((x) => [x.station, x.nome.trim()])) as Record<string, string>,
    };
  } catch {
    return {
      giustificativi: GIUSTIFICATIVI_DEFAULT.map((g) => g.codice),
      sigleNote: [] as string[],
      dispatcher: DISPATCHER_DEFAULT,
      mezzi: [] as string[],
      referenti: {} as Record<string, string>,
    };
  }
}

/** Esecuzioni salvate (ultime 20) con il numero di righe ancora aperte; null se la lettura non è riuscita: non è «nessuna». */
export async function esecuzioni(tipo: "SETTIMANALE" | "FINE_MESE") {
  try {
    const runs = await db.presenzeRun.findMany({
      where: { tipo }, orderBy: { eseguitoIl: "desc" }, take: 20,
      include: { _count: { select: { risultati: { where: { esitoOps: "aperto" } } } } },
    });
    return runs.map((r) => ({
      id: r.id, station: r.station, da: r.periodoDa.toISOString().slice(0, 10), a: r.periodoA.toISOString().slice(0, 10),
      nAlert: r.nAlert, eseguitoDa: r.eseguitoDa, eseguitoIl: r.eseguitoIl.toISOString(), aperti: r._count.risultati,
    }));
  } catch {
    return null; // il database non ha risposto, o le tabelle non ci sono ancora
  }
}
