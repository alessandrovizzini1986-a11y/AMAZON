import "server-only";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { classificaRiga } from "@/domain/fatture/classifica";
import type { FatturaDaRegistrare } from "@/domain/fatture/daRegistrare";

const numero = z.string().regex(/^INV-[A-Z0-9]+-\d+$/);
const iso = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const riga = z.object({
  ds: z.string().max(10), data: iso, descrizione: z.string().min(1).max(500), quantita: z.number().int(), prezzo: z.number(), tasse: z.string().max(20),
  rateo: z.number(), importoIva: z.number(), totale: z.number(), avere: z.number(), microarea: z.string().max(100).nullable(), macroarea: z.string().max(100).nullable(),
  week: z.number().int(), mese: z.number().int(), anno: z.number().int(), numero,
});
const fattura = z.object({
  numero, ds: z.string().min(1).max(10), tipo: z.enum(["Fattura", "Nota di credito"]), dataFattura: iso, periodoDa: iso, periodoA: iso,
  importoDovuto: z.number(), sommaTotale: z.number(), sommaAvere: z.number(), rifNotaCredito: z.string().max(40).nullable(),
  pdfNome: z.string().max(300), pdfSha256: z.string().regex(/^[0-9a-f]{64}$/), righe: z.array(riga).min(1).max(500),
  /** true = fattura rivista da Amazon: sostituisce righe e importi di quella già esportata */
  sostituisci: z.boolean().optional(),
});

const d = (s: string) => new Date(s + "T00:00:00Z");

/**
 * Salva fatture e righe lette dai PDF (fonte PDF). Upsert su numero: un secondo invio della stessa fattura non duplica nulla.
 * `esportata` = le righe sono già state date all'utente per fatt_2026 (Fatture → Importa: Scarica o Copia). Il giro del portale
 * le registra senza "esportata": restano da incollare in fatt_2026 (riquadro in Fatture → Importa). Una fattura già esportata
 * o già in fatt_2026 non si tocca, se non è rivista da Amazon (`sostituisci`). Lotti di massimo 500 righe.
 */
export async function registraFatture(input: FatturaDaRegistrare[], userId: string, { esportata }: { esportata: boolean }): Promise<{ registrate: number; giaPresenti: number; sostituite: number }> {
  const fatture = z.array(fattura).max(200).parse(input);
  if (fatture.reduce((s, f) => s + f.righe.length, 0) > 500) throw new Error("massimo 500 righe per chiamata");
  const esistenti = new Map((await db.amazonInvoice.findMany({ where: { numero: { in: fatture.map((f) => f.numero) } } })).map((x) => [x.numero, x]));
  let registrate = 0, giaPresenti = 0, sostituite = 0;
  const ora = new Date();
  for (const f of fatture) {
    const e = esistenti.get(f.numero);
    const sostituisci = !!(e && (e.esportataIl || e.presenteInFatt2026Il) && f.sostituisci);
    if (e && (e.esportataIl || e.presenteInFatt2026Il) && !sostituisci) { giaPresenti++; continue; }
    const occ = new Map<string, number>();
    const righe = f.righe.map((r) => {
      const base = `${f.numero}|${r.data}|${r.descrizione}|${r.quantita}|${r.avere.toFixed(2)}`;
      const k = (occ.get(base) ?? 0) + 1;
      occ.set(base, k);
      return {
        ds: r.ds, data: d(r.data), descrizione: r.descrizione, ...classificaRiga(r.descrizione, r.quantita), prezzo: r.prezzo, tasse: r.tasse, rateoIva: r.rateo, importoIva: r.importoIva,
        totale: r.totale, avere: r.avere, microarea: r.microarea, macroarea: r.macroarea, week: r.week, mese: r.mese, anno: r.anno, chiave: `${base}|${k}`,
      };
    });
    const dati = {
      ds: f.ds, tipo: f.tipo, dataFattura: d(f.dataFattura), periodoDa: d(f.periodoDa), periodoA: d(f.periodoA), importoDovuto: f.importoDovuto, sommaTotale: f.sommaTotale,
      sommaAvere: f.sommaAvere, nRighe: righe.length, rifNotaCredito: f.rifNotaCredito, pdfNome: f.pdfNome, pdfSha256: f.pdfSha256, fonte: "PDF",
      ...(esportata ? { esportataIl: ora, esportataDaId: userId } : {}),
      // le righe vecchie in fatt_2026 non valgono più: tornerà "presente" al prossimo Allinea
      ...(sostituisci ? { presenteInFatt2026Il: null } : {}),
    };
    await db.$transaction(async (tx) => {
      const inv = await tx.amazonInvoice.upsert({ where: { numero: f.numero }, create: { numero: f.numero, ...dati }, update: dati });
      await tx.amazonInvoiceLine.deleteMany({ where: { invoiceId: inv.id } });
      // le righe dello storico con le stesse chiavi (es. importate prima da AGGREGATO) appartengono già a questa fattura e sono state appena cancellate
      await tx.amazonInvoiceLine.createMany({ data: righe.map((r) => ({ ...r, invoiceId: inv.id })), skipDuplicates: true });
    });
    registrate++;
    if (sostituisci) sostituite++;
  }
  await audit({ userId, action: esportata ? "fatture.esporta" : "fatture.giro", entity: "AmazonInvoice", meta: { fatture: fatture.map((f) => f.numero), registrate, giaPresenti, sostituite: fatture.filter((f) => f.sostituisci).map((f) => f.numero), righe: fatture.reduce((s, f) => s + f.righe.length, 0) } });
  revalidatePath("/fatture-amazon", "layout");
  return { registrate, giaPresenti, sostituite };
}
