"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { audit } from "@/lib/audit";
import { DAL_GIRO } from "@/domain/fatture/allinea";
import type { RigaFatt } from "@/domain/fatture/righe";
import type { FatturaExcel } from "@/lib/fatture/excelImport";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { assertCan } from "@/lib/rbac";
import { registraFatture } from "@/lib/fatture/registra";
import type { FatturaDaRegistrare } from "@/domain/fatture/daRegistrare";
import type { InfoRegistro } from "@/domain/fatture/importa";
import { rottePagateMenoCaricate, tariffeCaricate } from "@/lib/fatture/tariffeSotto";
import { aumentoCaricato } from "@/lib/fatture/aumento";
import { AUMENTO, fraseAumento } from "@/domain/fatture/aumento";
import { tariffeCambiate, testoCambioTariffa } from "@/domain/fatture/tariffeSotto";

const numero = z.string().regex(/^INV-[A-Z0-9]+-\d+$/);

/** Stato nel registro dei numeri letti dai PDF (esportata / presente in fatt_2026). */
export async function verificaNumeri(numeri: string[]): Promise<Record<string, InfoRegistro>> {
  const user = await requireUser();
  assertCan(user, "fatture.import");
  const n = z.array(numero).max(2000).parse(numeri);
  const r = await db.amazonInvoice.findMany({ where: { numero: { in: n } }, select: { numero: true, esportataIl: true, presenteInFatt2026Il: true, pdfSha256: true, nRighe: true, sommaAvere: true, importoDovuto: true } });
  return Object.fromEntries(r.map((x) => [x.numero, {
    esportataIl: x.esportataIl?.toISOString() ?? null, presenteInFatt2026Il: x.presenteInFatt2026Il?.toISOString() ?? null,
    pdfSha256: x.pdfSha256, nRighe: x.nRighe, sommaAvere: Number(x.sommaAvere), importoDovuto: Number(x.importoDovuto),
  }]));
}

/**
 * Salva fatture e righe esportate (fonte PDF) e segna "esportata". Upsert su
 * numero: un secondo scarico della stessa anteprima non duplica nulla. Il client
 * invia lotti di al massimo 500 righe.
 */
export async function registraEsportazione(input: { fatture: FatturaDaRegistrare[] }): Promise<{ registrate: number; giaPresenti: number; sostituite: number }> {
  const user = await requireUser();
  assertCan(user, "fatture.import");
  return registraFatture(input.fatture, user.id, { esportata: true });
}

/**
 * Dopo il caricamento, sulle fatture appena registrate: le rotte pagate meno della tariffa (da contestare) e le tariffe
 * cambiate (un prezzo nuovo che comincia nel periodo di queste fatture: gli aumenti attesi dall'anno nuovo).
 */
export async function rottePagateMenoIn(numeri: string[]): Promise<{ casi: number; euro: number; esempi: string[]; tariffe: string[]; aumento: string | null }> {
  const user = await requireUser();
  assertCan(user, "fatture.import");
  const n = new Set(z.array(numero).max(2000).parse(numeri));
  const [meno, tariffe, periodo, aumento] = await Promise.all([
    rottePagateMenoCaricate(), tariffeCaricate(),
    db.amazonInvoice.aggregate({ where: { numero: { in: [...n] } }, _min: { periodoDa: true }, _max: { periodoA: true } }),
    aumentoCaricato().catch(() => null),
  ]);
  const c = meno.filter((x) => n.has(x.numero) && x.daRecuperare > 0);
  const da = periodo._min.periodoDa?.toISOString().slice(0, 10);
  const eur = (x: number) => x.toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: "always" });
  return {
    casi: c.length, euro: c.reduce((s, x) => s + x.daRecuperare, 0), esempi: c.slice(0, 3).map((x) => `${x.ds}, ${x.numero}: ${x.rotte} × «${x.descrizione}» a ${eur(x.pagato)} € invece di ${eur(x.giusto)} €`),
    tariffe: da ? tariffeCambiate(tariffe).filter((x) => x.dal >= da).map(testoCambioTariffa) : [],
    // solo se queste fatture arrivano al 2027
    aumento: aumento && (periodo._max.periodoA?.toISOString().slice(0, 10) ?? "") >= AUMENTO.dal ? fraseAumento(aumento) : null,
  };
}

/**
 * Le fatture scaricate dal giro del portale e non ancora date per fatt_2026: fatture e righe (stesse colonne di Importa),
 * e le segna esportate. Le chiama il riquadro «Già nel sito, da copiare nel tuo Excel» con «Scarica in Excel» o «Copia le righe».
 */
export async function esportaDalGiro(input: { numeri: string[]; precompila: boolean }): Promise<{ fatture: FatturaExcel[]; righe: RigaFatt[] }> {
  const user = await requireUser();
  assertCan(user, "fatture.import");
  const n = z.array(numero).max(500).parse(input.numeri);
  const fatture = await db.amazonInvoice.findMany({
    where: { ...DAL_GIRO, numero: { in: n } }, orderBy: { numero: "asc" },
    include: { righe: { orderBy: [{ data: "asc" }, { id: "asc" }] } },
  });
  const macro = input.precompila ? Object.fromEntries((await db.macroareaMap.findMany()).map((x) => [x.descrizione, x])) : {};
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  const righe: RigaFatt[] = fatture.flatMap((f) => f.righe.map((r) => ({
    ds: r.ds, data: iso(r.data), descrizione: r.descrizione, quantita: r.quantita, prezzo: Number(r.prezzo), tasse: r.tasse, rateo: Number(r.rateoIva),
    importoIva: Number(r.importoIva), totale: Number(r.totale), avere: Number(r.avere), microarea: r.microarea ?? macro[r.descrizione]?.microarea ?? null,
    macroarea: r.macroarea ?? macro[r.descrizione]?.macroarea ?? null, week: r.week, mese: r.mese, anno: r.anno, numero: f.numero,
  })));
  if (fatture.length) {
    await db.amazonInvoice.updateMany({ where: { id: { in: fatture.map((f) => f.id) } }, data: { esportataIl: new Date(), esportataDaId: user.id } });
    await audit({ userId: user.id, action: "fatture.esporta", entity: "AmazonInvoice", meta: { fatture: fatture.map((f) => f.numero), dalGiro: true, righe: righe.length } });
    revalidatePath("/fatture-amazon", "layout");
  }
  return {
    righe,
    fatture: fatture.map((f) => ({
      numero: f.numero, ds: f.ds, tipo: f.tipo, dataFattura: iso(f.dataFattura), periodoDa: iso(f.periodoDa), periodoA: iso(f.periodoA), importoDovuto: Number(f.importoDovuto),
      sommaTotale: Number(f.sommaTotale), sommaAvere: Number(f.sommaAvere), delta: null, nRighe: f.nRighe, stato: "dal giro del portale", file: f.pdfNome ?? "",
    })),
  };
}
