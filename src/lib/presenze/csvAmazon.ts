import "server-only";
import { db } from "@/lib/db";
import { codiciDs, DS_FATTURATO } from "@/domain/fatture/fatturato";
import { coperturaMese, csvAddetti, nomeCsvAddetti, type CoperturaMese } from "@/domain/presenze/csvAddetti";

const oggiRoma = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" });

/**
 * Fino a che giorno il giro del portale ha i pacchi per driver del mese, per DS: giorni con righe (somma fatta dal database) o
 * letti dal giro anche se vuoti (registro). Poche righe: serve alla griglia di Presenze Amazon → Archivio file e al nome del file.
 */
export async function coperturaPortaleMese(mese: string, oggi = oggiRoma()): Promise<CoperturaMese> {
  const tra = { gte: `${mese}-01`, lte: `${mese}-31` };
  const [righe, letti] = await Promise.all([
    db.volumeDriverGiorno.groupBy({ by: ["stazione", "data"], where: { data: tra } }),
    db.portaleSyncPeriodo.findMany({ where: { fonte: "driver_giorno", periodo: tra, esito: { in: ["ok", "vuoto"] } }, select: { stazione: true, periodo: true } }),
  ]);
  return coperturaMese(mese, [...righe.map((r) => `${r.stazione}|${r.data}`), ...letti.map((r) => `${r.stazione}|${r.periodo}`)], oggi);
}

/** Il CSV «Addetti alla consegna» del mese (tutte le DS, o una con le sue figlie), dai dati del giro del portale. */
export async function csvAmazonMese(mese: string, stazione: string | null): Promise<{ nome: string; testo: string; righe: number }> {
  const codici = stazione ? codiciDs(stazione) : DS_FATTURATO.flatMap(codiciDs);
  const [v, cop] = await Promise.all([
    db.volumeDriverGiorno.findMany({ where: { data: { gte: `${mese}-01`, lte: `${mese}-31` }, stazione: { in: codici } }, select: { data: true, stazione: true, transporterId: true, spediti: true, consegnati: true, dnr: true, rts: true } }),
    coperturaPortaleMese(mese),
  ]);
  const ids = [...new Set(v.map((r) => r.transporterId))];
  const nomi = new Map((ids.length ? await db.transporterAmazon.findMany({ where: { transporterId: { in: ids } }, select: { transporterId: true, nomeAmazon: true } }) : []).map((t) => [t.transporterId, t.nomeAmazon]));
  const testo = csvAddetti(v.map((r) => ({ ...r, nome: nomi.get(r.transporterId) ?? "" })), !stazione);
  return { nome: nomeCsvAddetti(cop, stazione), testo, righe: v.length };
}
