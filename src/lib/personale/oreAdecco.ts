import "server-only";
import { db } from "@/lib/db";
import { confrontaMese, type GiornoAdecco, type RigaMeseAdecco } from "@/domain/personale/oreAdecco";

/** Giorni pagati da Adecco nel mese (tutte le station o quelle indicate). */
export async function giorniAdecco(mese: string, stations?: string[]): Promise<GiornoAdecco[]> {
  return db.adeccoOreGiorno.findMany({ where: { mese, ...(stations?.length ? { station: { in: stations } } : {}) } });
}

/** Mesi con il Report ore lavorate caricato, dal più recente. */
export async function mesiAdecco(): Promise<string[]> {
  return (await db.adeccoOreGiorno.findMany({ distinct: ["mese"], select: { mese: true }, orderBy: { mese: "desc" } })).map((x) => x.mese);
}

/**
 * Confronto del mese tra ore pagate da Adecco e ore del tracking salvato (Presenze Amazon → Fine mese), solo STD Amazon.
 * Il mese è l'ultimo che ha entrambi, se non indicato.
 */
export async function datiOreAdecco(chiesto?: string): Promise<{ mesi: string[]; mese: string | null; righe: RigaMeseAdecco[]; trackingSalvatoIl: string | null }> {
  const [ma, mt] = await Promise.all([mesiAdecco(), db.trackingPersonaMese.findMany({ where: { gruppo: "STD" }, distinct: ["mese"], select: { mese: true } })]);
  const conTracking = new Set(mt.map((x) => x.mese));
  const mesi = ma.filter((m) => conTracking.has(m));
  const mese = chiesto && mesi.includes(chiesto) ? chiesto : mesi[0] ?? null;
  if (!mese) return { mesi, mese, righe: [], trackingSalvatoIl: null };
  const [tracking, adecco] = await Promise.all([
    db.trackingPersonaMese.findMany({ where: { mese, gruppo: "STD", station: { not: "GLS" } }, select: { station: true, cf: true, nome: true, oreLavoro: true, oreAccordo: true, oreStraord: true, oreSuppl: true, oreFerie: true, oreRol: true, oreExf: true, oreMalattia: true, oreInfortunio: true, salvatoIl: true } }),
    giorniAdecco(mese),
  ]);
  // solo le station con il tracking salvato
  const st = new Set(tracking.map((t) => t.station));
  const salvato = tracking.reduce<Date | null>((m, t) => (!m || t.salvatoIl > m ? t.salvatoIl : m), null);
  return { mesi, mese, righe: confrontaMese(tracking, adecco.filter((g) => st.has(g.station))), trackingSalvatoIl: salvato?.toISOString() ?? null };
}
