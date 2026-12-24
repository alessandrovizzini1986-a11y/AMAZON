import "server-only";
import type { VociTelepass } from "@/domain/telepass/telepass";
import { db } from "@/lib/db";

/** Mappa codice dispositivo → station (solo dispositivi ancora presenti nell'ultimo file). */
export async function mappaTelepass(): Promise<Record<string, string>> {
  try {
    const d = await db.telepassDispositivo.findMany({ where: { nonPiuInFile: false }, select: { codice: true, station: true } });
    return Object.fromEntries(d.map((x) => [x.codice, x.station]));
  } catch {
    return {};
  }
}

/** Censimento per l'abbinamento Q8 (solo carte ancora presenti nell'ultimo file). */
export async function censimento() {
  try {
    const c = await db.cartaCarburante.findMany({ where: { nonPiuInFile: false }, orderBy: { ordine: "asc" } });
    return c.map((x) => ({
      pan: x.pan, numeroCarta: x.numeroCarta, identificativo: x.identificativo, targa: x.targa, bloccata: x.bloccata,
      dataBlocco: x.dataBlocco ? x.dataBlocco.toISOString().slice(0, 10) : null, centroCosto: x.centroCosto, appalto: x.appalto, ds: x.ds, ordine: x.ordine,
    }));
  } catch {
    return [];
  }
}

export async function ultimiImport() {
  try {
    const r = await db.anagraficaImport.findMany({ orderBy: { eseguitoIl: "desc" }, take: 30 });
    return r.map((x) => ({ ...x, eseguitoIl: x.eseguitoIl.toISOString() }));
  } catch {
    return [];
  }
}

export type RunRiga = { id: string; anno: number; mese: number; nomeFile: string; righe: number; anomalie: number; totale: number; totali: Record<string, Record<string, number>>; eseguitoDa: string; eseguitoIl: string; /** solo Telepass: totali per station divisi in pedaggi, Area C, altro (null nelle elaborazioni salvate prima) */ voci?: Record<string, VociTelepass> | null };

/** L'ultima elaborazione salvata di ognuno degli ultimi 24 mesi (non le ultime 24 in assoluto: un mese rielaborato più volte non spinge fuori gli altri). */
export const runTelepass = async (): Promise<RunRiga[]> => (await leggiRunTelepass()) ?? [];

/** Come runTelepass, ma null se la lettura non riesce: «non lo so» non è «da fare». */
export async function leggiRunTelepass(): Promise<RunRiga[] | null> {
  try {
    const r = await db.telepassRun.findMany({ orderBy: [{ anno: "desc" }, { mese: "desc" }, { eseguitoIl: "desc" }], distinct: ["anno", "mese"], take: 24 });
    return r.map((x) => ({ id: x.id, anno: x.anno, mese: x.mese, nomeFile: x.nomeFile, righe: x.righe, anomalie: x.nonMappati + x.ricondotti, totale: x.totale, totali: x.totaliJson as RunRiga["totali"], voci: (x.vociJson ?? null) as RunRiga["voci"], eseguitoDa: x.eseguitoDa, eseguitoIl: x.eseguitoIl.toISOString() }));
  } catch {
    return null;
  }
}

/** Come runTelepass: l'ultima elaborazione di ogni mese, per gli ultimi 24 mesi. */
export const runQ8 = async (): Promise<RunRiga[]> => (await leggiRunQ8()) ?? [];

/** Come runQ8, ma null se la lettura non riesce: «non lo so» non è «da fare». */
export async function leggiRunQ8(): Promise<RunRiga[] | null> {
  try {
    const r = await db.q8Run.findMany({ orderBy: [{ anno: "desc" }, { mese: "desc" }, { eseguitoIl: "desc" }], distinct: ["anno", "mese"], take: 24 });
    return r.map((x) => ({ id: x.id, anno: x.anno, mese: x.mese, nomeFile: x.nomeFile, righe: x.tenute, anomalie: x.nonCensite + x.perIdentificativo, totale: x.totale, totali: x.totaliJson as RunRiga["totali"], eseguitoDa: x.eseguitoDa, eseguitoIl: x.eseguitoIl.toISOString() }));
  } catch {
    return null;
  }
}

export type ZtlSalvato = { nome: string; il: string; permessi: { ztl: string; targa: string; richiesta: string | null; dal: string | null; al: string | null; importo: number | null }[] };

/** Permessi ZTL Rimini/Cesena dell'ultimo file caricato (null se non è mai stato caricato). */
export const permessiZtl = async (): Promise<ZtlSalvato | null> => leggiPermessiZtl().catch(() => null);

/** Come permessiZtl, ma se la lettura non riesce dà errore: «non lo so» non è «il file non c'è». */
export async function leggiPermessiZtl(): Promise<ZtlSalvato | null> {
  const d = await db.ztlPermesso.findMany({ orderBy: [{ richiesta: "asc" }, { targa: "asc" }] });
  if (!d.length) return null;
  return { nome: d[0].nomeFile, il: d[0].caricatoIl.toISOString(), permessi: d.map((x) => ({ ztl: x.ztl, targa: x.targa, richiesta: x.richiesta, dal: x.dal, al: x.al, importo: x.importo === null ? null : Number(x.importo) })) };
}

export type RmppSalvato = { mese: string; nome: string; il: string; righe: import("@/domain/telepass/rmpp").RigaRmpp[] };

/** Rapporti RMPP salvati, per mese del file (gli ultimi 18 mesi). Null = la lettura non è riuscita: non vuol dire che i file mancano. */
export async function rmppSalvati(): Promise<RmppSalvato[] | null> {
  try {
    const d = await db.rmppRiga.findMany({ orderBy: [{ mese: "desc" }, { ordine: "asc" }], take: 6000 });
    const per = new Map<string, RmppSalvato>();
    for (const x of d) {
      if (!per.has(x.mese)) per.set(x.mese, { mese: x.mese, nome: x.nomeFile, il: x.caricatoIl.toISOString(), righe: [] });
      per.get(x.mese)!.righe.push({ data: x.data, rapporto: x.rapporto, targa: x.targa, dsFile: x.dsFile, station: x.station, classe: x.classe, entrata: x.entrata, oraEntrata: x.oraEntrata, uscita: x.uscita, oraUscita: x.oraUscita, importo: Number(x.importo), versato: Number(x.versato), speseFisse: Number(x.speseFisse), speseVisura: Number(x.speseVisura), dovuto: Number(x.dovuto), progressivo: x.progressivo });
    }
    return [...per.values()].slice(0, 18);
  } catch {
    return null;
  }
}
