import "server-only";
import { db } from "@/lib/db";
import { getConfigStringArray } from "@/lib/config";
import { AUMENTO, controllaAumento, leggiAnnunciate, salitaPerRotta, type EsitoAumento, type SalitaRotte } from "@/domain/fatture/aumento";
import { righeRotte } from "./tariffeSotto";

/** L'aumento di gennaio 2027 contro le fatture. Regole in `src/domain/fatture/aumento.ts`. Se una lettura fallisce dà errore: mai un «tutto giusto» per sbaglio. */
export async function aumentoCaricato(): Promise<EsitoAumento> {
  const [righe, voci, arretrati] = await Promise.all([
    righeRotte(2026), getConfigStringArray("fatture.aumento.2027"),
    db.amazonInvoiceLine.findMany({ where: { data: { gte: new Date(`${AUMENTO.dal}T00:00:00Z`) }, descrizione: { contains: "retroattiv", mode: "insensitive" } }, select: { ds: true, data: true, avere: true, invoice: { select: { numero: true } } } }),
  ]);
  return controllaAumento(righe, arretrati.map((r) => ({ ds: r.ds, data: r.data.toISOString().slice(0, 10), avere: Number(r.avere), numero: r.invoice.numero })), leggiAnnunciate(voci));
}

/** Quanto sale una rotta di ogni station e classe rispetto alle settimane usate per la stima (una riga per settimana, station e voce: le somme le fa il database). */
export async function salitaTariffe(settimane: Record<string, string[]>): Promise<SalitaRotte | null> {
  const prima = Object.values(settimane).flat().sort()[0];
  if (!prima || prima >= AUMENTO.nuovoPrezzo) return null; // tutta la finestra è già al prezzo nuovo
  const da = prima < "2026-11-01" ? prima : "2026-11-01"; // servono anche i prezzi di dicembre
  const [annunciate, somme] = await Promise.all([
    getConfigStringArray("fatture.aumento.2027"),
    db.amazonInvoiceLine.groupBy({ by: ["ds", "classe", "descrizione", "prezzo", "anno", "week"], where: { data: { gte: new Date(`${da}T00:00:00Z`) }, OR: [{ classe: { startsWith: "ND_" } }, { classe: { startsWith: "SD_" } }], quantita: { gt: 0 }, avere: { gt: 0 } }, _sum: { quantita: true, avere: true }, _min: { data: true } }),
  ]);
  return salitaPerRotta(somme.map((r) => ({ ds: r.ds, classe: r.classe, descrizione: r.descrizione, data: r._min.data!.toISOString().slice(0, 10), quantita: r._sum.quantita ?? 0, avere: Number(r._sum.avere ?? 0), numero: "" })), settimane, leggiAnnunciate(annunciate));
}
