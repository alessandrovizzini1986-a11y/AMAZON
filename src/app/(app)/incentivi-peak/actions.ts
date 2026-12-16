"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { requireSuperAdmin } from "@/lib/auth";
import { requireGiro } from "@/lib/portale-sync/server";
import { STAGIONE, parametriStagione } from "@/lib/incentivi/dati";
import type { ParametriPeak } from "@/lib/incentivi-peak";

const giorno = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const ds = z.string().regex(/^[A-Z]{3}\d$/);
const linea = z.enum(["ND", "SD"]);

/** Stato del ricorso di una settimana × DS (titolare e Sara). Mai cancellato: si aggiorna, con chi e quando. */
export async function segnaRicorso(input: { inizio: string; ds: string; stato: string; importoContestato?: number | null; importoRecuperato?: number | null; note?: string }) {
  const user = await requireGiro();
  const x = z.object({
    inizio: giorno, ds, stato: z.enum(["aperta", "contestata", "non_contestata", "chiusa_ok", "chiusa_persa"]),
    importoContestato: z.number().min(0).max(1e7).nullable().optional(), importoRecuperato: z.number().min(0).max(1e7).nullable().optional(), note: z.string().max(1000).optional(),
  }).parse(input);
  const dati = { stato: x.stato, importoContestato: x.importoContestato ?? null, importoRecuperato: x.importoRecuperato ?? null, note: x.note ?? "", aggiornatoDa: user.name };
  await db.incentivoVerificaStato.upsert({
    where: { stagioneId_inizioSettimana_ds: { stagioneId: STAGIONE, inizioSettimana: x.inizio, ds: x.ds } },
    create: { stagioneId: STAGIONE, inizioSettimana: x.inizio, ds: x.ds, ...dati }, update: dati,
  });
  await audit({ userId: user.id, action: "incentivi.ricorso", entity: "IncentivoVerificaStato", meta: { inizio: x.inizio, ds: x.ds, stato: x.stato } });
  revalidatePath("/incentivi-peak");
}

/** Capacity Reliability di un giorno (solo super admin): una riga nuova, vince l'ultima, niente si cancella. */
export async function salvaCr(input: { data: string; ds: string; linea: string; cr100: boolean; nota?: string }) {
  const user = await requireSuperAdmin();
  const x = z.object({ data: giorno, ds, linea, cr100: z.boolean(), nota: z.string().max(500).optional() }).parse(input);
  await db.capacityReliabilityGiorno.create({ data: { data: x.data, ds: x.ds, linea: x.linea, cr100: x.cr100, nota: x.nota ?? "", autore: user.name } });
  await audit({ userId: user.id, action: "incentivi.cr", entity: "CapacityReliabilityGiorno", meta: x });
  revalidatePath("/incentivi-peak");
}

/** Correzione a mano delle rotte di un giorno (solo super admin): affianca la fattura, vince l'ultima. */
export async function salvaCorrezione(input: { data: string; ds: string; linea: string; rotte: number; motivo: string }) {
  const user = await requireSuperAdmin();
  const x = z.object({ data: giorno, ds, linea, rotte: z.number().int().min(0).max(2000), motivo: z.string().min(3).max(500) }).parse(input);
  await db.rotteIncentivoCorrezione.create({ data: { ...x, autore: user.name } });
  await audit({ userId: user.id, action: "incentivi.correzione", entity: "RotteIncentivoCorrezione", meta: x });
  revalidatePath("/incentivi-peak");
}

/** Regole della stagione (solo super admin): le regole di prima restano nello storico, con chi e quando. */
export async function salvaRegole(input: { p2Fine: string; regolaCrP1: string; arrotondamento: string; sogliaEsitoEuro: number; baseline: Record<string, number | null> }) {
  const user = await requireSuperAdmin();
  const x = z.object({
    p2Fine: giorno, regolaCrP1: z.enum(["giornaliera", "settimanale"]), arrotondamento: z.enum(["eccesso", "difetto", "matematico"]),
    sogliaEsitoEuro: z.number().min(0).max(10000), baseline: z.record(z.string().regex(/^[A-Z]{3}\d (ND|SD)$/), z.number().int().min(0).max(500).nullable()),
  }).parse(input);
  const { parametri } = await parametriStagione();
  const baseline = Object.fromEntries(Object.entries({ ...parametri.baseline, ...x.baseline }).filter(([, v]) => v !== null)) as Record<string, number>;
  const nuove: ParametriPeak = { ...parametri, p2: { ...parametri.p2, a: x.p2Fine }, regolaCrP1: x.regolaCrP1, arrotondamento: x.arrotondamento, sogliaEsitoEuro: x.sogliaEsitoEuro, baseline };
  const prima = await db.incentivoStagione.findUnique({ where: { id: STAGIONE } });
  if (prima) await db.incentivoStagioneStorico.create({ data: { stagioneId: STAGIONE, regole: prima.regole as object, autore: user.name } });
  await db.incentivoStagione.upsert({
    where: { id: STAGIONE }, create: { id: STAGIONE, nome: nuove.nome, regole: nuove as object, modificatoDa: user.name }, update: { regole: nuove as object, modificatoDa: user.name },
  });
  await audit({ userId: user.id, action: "incentivi.regole", entity: "IncentivoStagione", meta: { p2Fine: x.p2Fine, regolaCrP1: x.regolaCrP1, arrotondamento: x.arrotondamento, soglia: x.sogliaEsitoEuro } });
  revalidatePath("/incentivi-peak");
}
