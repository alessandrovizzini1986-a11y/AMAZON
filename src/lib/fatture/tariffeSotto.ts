import "server-only";
import { db } from "@/lib/db";
import { getConfigStringArray } from "@/lib/config";
import { dellAumento, leggiAnnunciate } from "@/domain/fatture/aumento";
import { rottePagateMeno, tariffeInVigore, type RigaTariffa, type RottaPagataMeno, type TariffaRotta } from "@/domain/fatture/tariffeSotto";

/**
 * Le righe di rotta delle fatture caricate da `daAnno` in poi (anche l'anno prima: a gennaio serve il confronto).
 * Le usano più controlli nello stesso giro (rotte pagate meno, tariffe cambiate, semafori): si leggono una volta sola e si
 * tengono un minuto, così il database non manda le stesse migliaia di righe più volte di fila.
 */
const memoria = new Map<number, { t: number; p: Promise<RigaTariffa[]> }>();
export function righeRotte(daAnno: number): Promise<RigaTariffa[]> {
  const m = memoria.get(daAnno);
  if (m && Date.now() - m.t < 60_000) return m.p;
  const p = leggiRigheRotte(daAnno);
  memoria.set(daAnno, { t: Date.now(), p });
  p.catch(() => memoria.delete(daAnno));
  return p;
}
async function leggiRigheRotte(daAnno: number): Promise<RigaTariffa[]> {
  const righe = await db.amazonInvoiceLine.findMany({
    where: { anno: { gte: daAnno }, OR: [{ classe: { startsWith: "ND_" } }, { classe: { startsWith: "SD_" } }] },
    select: { ds: true, data: true, descrizione: true, quantita: true, avere: true, classe: true, invoice: { select: { numero: true } } },
  });
  return righe.map((r) => ({ ds: r.ds, data: r.data.toISOString().slice(0, 10), descrizione: r.descrizione, quantita: r.quantita, avere: Number(r.avere), classe: r.classe, numero: r.invoice.numero }));
}

/** Le rotte pagate meno della tariffa. Regola in `src/domain/fatture/tariffeSotto.ts`. */
export async function rottePagateMenoCaricate(daAnno = new Date().getUTCFullYear() - 1): Promise<RottaPagataMeno[]> {
  const [righe, annunciate] = await Promise.all([righeRotte(daAnno), getConfigStringArray("fatture.aumento.2027")]);
  return rottePagateMeno(righe, dellAumento(righe, leggiAnnunciate(annunciate)));
}

/** Le tariffe delle rotte in vigore, ricavate dalle fatture (stessa base del controllo). */
export async function tariffeCaricate(daAnno = new Date().getUTCFullYear() - 1): Promise<TariffaRotta[]> {
  return tariffeInVigore(await righeRotte(daAnno));
}
