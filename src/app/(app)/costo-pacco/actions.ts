"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireSuperAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { collegaAutomatico } from "@/lib/costoPacco/dati";
import { contaEsito, sqlTransporter, sqlUpsert, type Transporter } from "@/domain/costoPacco/upsert";

/** Il file è già stato caricato? (sha256 calcolato nel browser) */
export async function fileGiaImportato(hash: string) {
  await requireSuperAdmin();
  const x = await db.portaleImport.findFirst({ where: { hashFile: hash, completato: true }, orderBy: { creatoIl: "desc" }, select: { creatoIl: true } });
  return x ? x.creatoIl.toISOString() : null;
}

const Meta = z.object({ nomeFile: z.string().max(200), hashFile: z.string().length(64), dspCodice: z.string().max(20), periodoDa: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), periodoA: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), versioneEstrattore: z.string().max(20), righeStazione: z.number().int(), righeDriver: z.number().int(), righeRotte: z.number().int(), avvisi: z.unknown() });

export async function iniziaImport(meta: z.infer<typeof Meta>) {
  const user = await requireSuperAdmin();
  const m = Meta.parse(meta);
  const r = await db.portaleImport.create({ data: { ...m, avvisi: (m.avvisi ?? {}) as object, caricatoDaId: user.id } });
  return r.id;
}

const Tab = z.enum(["stazione_giorno", "driver_giorno", "rotte_giorno"]);

/** Un blocco di righe (già nelle colonne della tabella): upsert in una sola istruzione, mai cancellare. */
export async function caricaBlocco(importId: string, tab: z.infer<typeof Tab>, righe: (string | number | null)[][]) {
  await requireSuperAdmin();
  const t = Tab.parse(tab);
  if (!Array.isArray(righe) || righe.length > 5000) throw new Error("Blocco non valido");
  const s = sqlUpsert(t, righe, importId);
  const r = await db.$transaction(async (tx) => tx.$queryRawUnsafe<{ nuova: boolean }[]>(s.text, ...s.params));
  return contaEsito(righe.length, r);
}

export async function caricaTransporter(xs: Transporter[]) {
  await requireSuperAdmin();
  if (xs.length > 5000) throw new Error("Blocco non valido");
  const s = sqlTransporter(xs.map((x) => ({ transporterId: String(x.transporterId), nome: String(x.nome).slice(0, 120), stazioni: x.stazioni.map(String), primoGiorno: String(x.primoGiorno), ultimoGiorno: String(x.ultimoGiorno) })));
  await db.$executeRawUnsafe(s.text, ...s.params);
}

export async function chiudiImport(importId: string, esito: { nuove: number; aggiornate: number; invariate: number }) {
  await requireSuperAdmin();
  await db.portaleImport.update({ where: { id: importId }, data: { ...esito, completato: true } });
  const collegati = await collegaAutomatico();
  revalidatePath("/costo-pacco");
  return { collegati };
}

export async function collegaAutomaticoAzione() {
  await requireSuperAdmin();
  const n = await collegaAutomatico();
  revalidatePath("/costo-pacco/collegamento");
  return n;
}

/** Collegamento a mano di un driver Amazon a una persona ("SIC:<codice>" o "STD:<matricola>"), o scollegamento (persona vuota). */
export async function salvaCollegamento(form: FormData) {
  const user = await requireSuperAdmin();
  const id = z.string().min(1).parse(form.get("transporterId"));
  const persona = String(form.get("persona") ?? "").trim();
  if (persona && !/^(SIC|STD):\S+$/.test(persona)) throw new Error("Persona non valida");
  const nome = String(form.get("nomePersona") ?? "").slice(0, 120) || null;
  await db.transporterAmazon.update({ where: { transporterId: id }, data: persona ? { persona, nomePersona: nome, metodo: "manuale", collegatoDaId: user.id } : { persona: null, nomePersona: null, metodo: null, collegatoDaId: user.id } });
  revalidatePath("/costo-pacco/collegamento");
}
