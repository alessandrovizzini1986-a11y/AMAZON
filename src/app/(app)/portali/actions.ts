"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireRole, verifyCredentials } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { cifra, decifra } from "@/lib/credenziali";
import { riservato } from "@/lib/telematica/riservato";

const NEGATO = "Gli accessi alla telematica li gestisce solo il titolare.";

const riga = z.object({
  portale: z.string().trim().min(1).max(120), url: z.string().trim().max(500).nullable(), username: z.string().trim().max(200).nullable(),
  password: z.string().max(500).nullable(), note: z.string().trim().max(1000).nullable(),
  // telefono e tasti: se mancano (file Excel) restano quelli salvati
  telefono: z.string().trim().max(40).nullable().optional(), telefonoToni: z.string().trim().max(60).nullable().optional(),
});

/**
 * Salva (crea o aggiorna) uno o più portali. Una password vuota non cancella quella salvata. Il rifiuto torna come risposta e
 * non come eccezione: sul sito pubblicato il testo di un'eccezione non arriva al browser e chi salva non saprebbe perché.
 */
export async function salvaPortali(input: { righe: z.infer<typeof riga>[]; fonte: string }): Promise<{ righe: number } | { errore: string }> {
  const user = await requireRole("ADMIN");
  const righe = z.array(riga).min(1).max(100).parse(input.righe);
  if (!user.superAdmin && righe.some((r) => riservato(r.portale))) return { errore: NEGATO };
  for (const r of righe) {
    const dati = { url: r.url || null, username: r.username || null, note: r.note || null, aggiornatoDa: user.name, ...(r.password ? { passwordCifrata: cifra(r.password) } : {}),
      ...(r.telefono !== undefined ? { telefono: r.telefono || null } : {}), ...(r.telefonoToni !== undefined ? { telefonoToni: r.telefonoToni || null } : {}) };
    await db.portaleCredenziale.upsert({ where: { portale: r.portale }, create: { portale: r.portale, ...dati }, update: dati });
  }
  // nel log solo i nomi dei portali, mai username o password
  await audit({ userId: user.id, action: "portali.salva", entity: "PortaleCredenziale", meta: { portali: righe.map((r) => r.portale), fonte: z.string().max(200).parse(input.fonte) } });
  revalidatePath("/portali");
  return { righe: righe.length };
}

/** Mostra una password: solo ADMIN e solo dopo aver riscritto la propria password. */
export async function mostraPassword(input: { id: string; passwordAdmin: string }) {
  const user = await requireRole("ADMIN");
  const x = z.object({ id: z.string().min(1).max(40), passwordAdmin: z.string().min(1).max(200) }).parse(input);
  const ok = await verifyCredentials(user.email, x.passwordAdmin);
  const p = await db.portaleCredenziale.findUnique({ where: { id: x.id } });
  if (p && riservato(p.portale) && !user.superAdmin) return { errore: NEGATO };
  if (!ok || ok.role !== "ADMIN" || ok.id !== user.id) {
    await audit({ userId: user.id, action: "portali.mostra.negato", entity: "PortaleCredenziale", entityId: x.id, meta: { portale: p?.portale ?? null } });
    await new Promise((r) => setTimeout(r, 1500)); // rallenta i tentativi
    return { errore: "La tua password non è giusta: riprova." };
  }
  if (!p?.passwordCifrata) return { errore: "Di questo portale non c'è nessuna password salvata." };
  await audit({ userId: user.id, action: "portali.mostra", entity: "PortaleCredenziale", entityId: p.id, meta: { portale: p.portale } });
  try { return { password: decifra(p.passwordCifrata) }; } catch { return { errore: "Questa password non si legge più: riscrivila con «Modifica»." }; }
}

export async function eliminaPortale(id: string) {
  const user = await requireRole("ADMIN");
  const prima = await db.portaleCredenziale.findUnique({ where: { id: z.string().min(1).max(40).parse(id) } });
  if (prima && riservato(prima.portale) && !user.superAdmin) throw new Error(NEGATO);
  const p = await db.portaleCredenziale.delete({ where: { id: z.string().min(1).max(40).parse(id) } });
  await audit({ userId: user.id, action: "portali.elimina", entity: "PortaleCredenziale", entityId: id, meta: { portale: p.portale } });
  revalidatePath("/portali");
}
