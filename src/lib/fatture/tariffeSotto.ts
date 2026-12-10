import "server-only";
import { db } from "@/lib/db";
import { rottePagateMeno, tariffeInVigore, type RigaTariffa, type RottaPagataMeno, type TariffaRotta } from "@/domain/fatture/tariffeSotto";

/** Le righe di rotta delle fatture caricate da `daAnno` in poi (anche l'anno prima: a gennaio serve il confronto). */
async function righeRotte(daAnno: number): Promise<RigaTariffa[]> {
  const righe = await db.amazonInvoiceLine.findMany({
    where: { anno: { gte: daAnno }, OR: [{ classe: { startsWith: "ND_" } }, { classe: { startsWith: "SD_" } }] },
    select: { ds: true, data: true, descrizione: true, quantita: true, avere: true, classe: true, invoice: { select: { numero: true } } },
  });
  return righe.map((r) => ({ ds: r.ds, data: r.data.toISOString().slice(0, 10), descrizione: r.descrizione, quantita: r.quantita, avere: Number(r.avere), classe: r.classe, numero: r.invoice.numero }));
}

/** Le rotte pagate meno della tariffa. Regola in `src/domain/fatture/tariffeSotto.ts`. */
export async function rottePagateMenoCaricate(daAnno = new Date().getUTCFullYear() - 1): Promise<RottaPagataMeno[]> {
  return rottePagateMeno(await righeRotte(daAnno));
}

/** Le tariffe delle rotte in vigore, ricavate dalle fatture (stessa base del controllo). */
export async function tariffeCaricate(daAnno = new Date().getUTCFullYear() - 1): Promise<TariffaRotta[]> {
  return tariffeInVigore(await righeRotte(daAnno));
}
