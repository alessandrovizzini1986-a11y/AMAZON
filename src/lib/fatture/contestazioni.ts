import "server-only";
import { db } from "@/lib/db";
import { codiciDs, dsAmazon } from "@/domain/fatture/fatturato";
import { blocchiDaFattura, perBlocco, type BloccoGiorno } from "@/domain/fatture/contestazioni";

export type Segnata = {
  id: string; ds: string; giorno: string; titolo: string; cosa: string; testo: string; importo: number | null; chiestaDa: string | null; creataIl: Date; creataDa: string | null;
  /** le rotte di quel giorno per durata del blocco nei dati di Amazon del giorno dopo (Harmony); null = non scaricati */
  harmony: BloccoGiorno[] | null;
  /** la fattura che copre quel giorno, se è già nel sito: numeri e rotte per durata del blocco */
  fattura: { numeri: string[]; blocchi: BloccoGiorno[] } | null;
};

/**
 * Le contestazioni segnate a mano, dalla più recente, ognuna con quello che il sito sa di quel giorno: le rotte per durata
 * del blocco nei dati di Amazon (Harmony) e, quando arriva, nella fattura. Poche righe: due letture piccole per i giorni
 * segnati, niente tabelle intere.
 */
export async function contestazioniSegnate(solo?: string | null): Promise<Segnata[]> {
  const righe = await db.contestazioneFattura.findMany({ where: solo ? { ds: solo } : undefined, orderBy: [{ giorno: "desc" }, { creataIl: "desc" }] });
  if (!righe.length) return [];
  const giorni = [...new Set(righe.map((r) => r.giorno))];
  const [harmony, fatture] = await Promise.all([
    db.harmonyRotta.groupBy({ by: ["data", "stazione", "durataMin"], where: { data: { in: giorni }, daVerificare: false }, _count: { _all: true } }),
    db.amazonInvoiceLine.findMany({
      where: { OR: giorni.map((g) => ({ data: { gte: new Date(`${g}T00:00:00Z`), lt: new Date(new Date(`${g}T00:00:00Z`).getTime() + 86_400_000) } })), AND: { OR: [{ classe: { startsWith: "ND_" } }, { classe: { startsWith: "SD_" } }] } },
      select: { ds: true, data: true, descrizione: true, quantita: true, invoice: { select: { numero: true } } },
    }),
  ]);
  return righe.map((r) => {
    const h = harmony.filter((x) => x.data === r.giorno && codiciDs(r.ds).includes(x.stazione));
    const f = fatture.filter((x) => x.data.toISOString().slice(0, 10) === r.giorno && dsAmazon(x.ds) === r.ds);
    return {
      id: r.id, ds: r.ds, giorno: r.giorno, titolo: r.titolo, cosa: r.cosa, testo: r.testo, importo: r.importo === null ? null : Number(r.importo), chiestaDa: r.chiestaDa, creataIl: r.creataIl, creataDa: r.creataDa,
      harmony: h.length ? perBlocco(h.map((x) => ({ minuti: x.durataMin, rotte: x._count._all }))) : null,
      fattura: f.length ? { numeri: [...new Set(f.map((x) => x.invoice.numero))].sort(), blocchi: perBlocco(blocchiDaFattura(f)) } : null,
    };
  });
}

/** Per il semaforo: le contestazioni segnate (solo id, station, giorno e importo). */
export const contestazioniPerSemaforo = async () =>
  (await db.contestazioneFattura.findMany({ select: { id: true, ds: true, giorno: true, importo: true } })).map((r) => ({ ...r, importo: r.importo === null ? null : Number(r.importo) }));
