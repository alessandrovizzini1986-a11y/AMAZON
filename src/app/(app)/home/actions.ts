"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireSuperAdmin } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { oggiRoma } from "@/lib/compliance/dati";

/**
 * Decisione su una voce della coda di Da fare (regole in src/domain/coda.ts). Si scrive una riga nuova ogni volta: lo storico
 * delle decisioni resta e serve al sito per imparare. Niente dati operativi toccati: si registra solo cosa ha deciso il titolare.
 */
export async function decidiCoda(input: { chiave: string; tipo: string; azione: "FATTO" | "RIMANDATO" | "NON_SERVE"; motivo?: string; giorni?: number; impronta: string }) {
  const user = await requireSuperAdmin();
  const x = z.object({
    chiave: z.string().min(1).max(200), tipo: z.string().min(1).max(80), azione: z.enum(["FATTO", "RIMANDATO", "NON_SERVE"]),
    motivo: z.string().max(500).optional(), giorni: z.number().int().min(1).max(60).optional(), impronta: z.string().max(600),
  }).parse(input);
  const motivo = x.motivo?.trim() ?? "";
  if (x.azione !== "FATTO" && !motivo) throw new Error("Serve il motivo");
  const finoAl = x.azione === "RIMANDATO" ? new Date(Date.parse(`${oggiRoma()}T00:00:00Z`) + (x.giorni ?? 7) * 864e5) : null;
  await db.decisioneCoda.create({ data: { chiave: x.chiave, tipo: x.tipo, azione: x.azione, motivo, finoAl, impronta: x.impronta, utente: user.name } });
  await audit({ userId: user.id, action: "coda.decisione", entity: "DecisioneCoda", entityId: x.chiave.slice(0, 190), meta: { azione: x.azione, giorni: x.giorni ?? null } });
  revalidatePath("/home");
}
