import "server-only";
import { db } from "@/lib/db";
import { rottePagateMeno, type RottaPagataMeno } from "@/domain/fatture/tariffeSotto";

/**
 * Le rotte pagate meno della tariffa, sulle fatture caricate dall'anno prima in poi (per avere sempre il confronto
 * con le altre station, anche a gennaio). Regola in `src/domain/fatture/tariffeSotto.ts`.
 */
export async function rottePagateMenoCaricate(daAnno = new Date().getUTCFullYear() - 1): Promise<RottaPagataMeno[]> {
  const righe = await db.amazonInvoiceLine.findMany({
    where: { anno: { gte: daAnno }, OR: [{ classe: { startsWith: "ND_" } }, { classe: { startsWith: "SD_" } }] },
    select: { ds: true, data: true, descrizione: true, quantita: true, avere: true, classe: true, invoice: { select: { numero: true } } },
  });
  return rottePagateMeno(righe.map((r) => ({ ds: r.ds, data: r.data.toISOString().slice(0, 10), descrizione: r.descrizione, quantita: r.quantita, avere: Number(r.avere), classe: r.classe, numero: r.invoice.numero })));
}
