"use server";

import { z } from "zod";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { adotta, battezza, nuovoGiro, nutri, rianima, scadenzaDi, type Pasto } from "@/domain/telefoni/gattino";
import { gattinoDi, giroDelGattino, pausaGattini, salvaGattino } from "@/lib/telefoni/gattino";

// niente revalidatePath qui: il gattino sta nel layout e il router.refresh() del componente basta (con revalidatePath
// del layout la transizione restava appesa e i pulsanti bloccati)

/** Il nome del gattino: lo sceglie chi lo ha, la prima volta che lo vede. */
export async function battezzaGattino(nome: string) {
  const user = await requireUser();
  const g = await gattinoDi(user);
  if (!g) throw new Error("Nessun gattino");
  await salvaGattino(user.id, battezza(g, z.string().min(1).max(40).parse(nome), new Date()));
}

/** L'incarico consegnato dal gattino: l'avviso nella campanella diventa letto. */
export async function apriIncarico(id: string) {
  const user = await requireUser();
  await db.notificaUtente.updateMany({ where: { id: z.string().max(40).parse(id), userId: user.id, lettaIl: null }, data: { lettaIl: new Date() } });
}

/** Rianimare: una delle 2 vite del giro, poi 24 ore per un aggiornamento. */
export async function rianimaGattino() {
  const user = await requireUser();
  const g = await gattinoDi(user);
  if (!g) throw new Error("Nessun gattino");
  await salvaGattino(user.id, rianima(g, new Date()));
  await audit({ userId: user.id, action: "telefoni.gattino.rianima", entity: "GattinoCensimento", entityId: user.id, meta: { rianimazioni: g.rianimazioni + 1 } });
}

/** Pausa ferie (solo super admin): ferma il timer di tutti i gattini finché non la spegne. */
export async function pausaFerieGattino(accesa: boolean) {
  const user = await requireUser();
  if (!user.superAdmin) throw new Error("Solo il super admin");
  await pausaGattini(z.boolean().parse(accesa));
  await audit({ userId: user.id, action: "telefoni.gattino.pausa", entity: "GattinoCensimento", meta: { accesa } });
}

const GIORNO = 864e5;
export type ProvaGattino = "crea" | "avanza5" | "avanza8" | "pasto" | "vuoto" | "vittoria" | "reset";

/**
 * Pannello di prova (solo super admin, pagina del censimento): lavora sul gattino di prova del super admin, mai su
 * quello di chi coordina il censimento. Il gattino di prova ha il timer già partito; avanzare di N giorni = spostare
 * indietro l'ultimo pasto.
 */
export async function provaGattino(azione: ProvaGattino): Promise<Pasto | null> {
  const user = await requireUser();
  if (!user.superAdmin) throw new Error("Solo il super admin");
  const ora = new Date();
  if (azione === "reset") { await db.gattinoCensimento.deleteMany({ where: { userId: user.id, prova: true } }); return null; }
  if (azione === "crea") {
    const giro = giroDelGattino(ora) ?? "2026-12-14";
    // nella prova il timer parte subito (non il 16)
    const g = { ...nuovoGiro(null, giro, ora), ultimoPasto: ora };
    const dati = { ...g, scadenza: scadenzaDi(g, ora), prova: true };
    await db.gattinoCensimento.upsert({ where: { userId: user.id }, create: { userId: user.id, ...dati }, update: dati });
    return null;
  }
  const g = await gattinoDi(user);
  if (!g?.prova) throw new Error("Prima crea il gattino di prova");
  if (azione === "avanza5" || azione === "avanza8") {
    const n = (azione === "avanza5" ? 5 : 8) * GIORNO;
    const da = Math.min(g.ultimoPasto.valueOf(), ora.valueOf());
    await salvaGattino(user.id, { ...g, ultimoPasto: new Date(da - n) });
    return null;
  }
  if (azione === "vittoria") { await salvaGattino(user.id, adotta(g, ora)); return null; }
  const r = nutri(g.ultimoPasto > ora ? { ...g, ultimoPasto: ora } : g, azione === "pasto" ? 3 : 0, ora);
  await salvaGattino(user.id, r.gattino);
  return { ...r.pasto, da: "file" };
}

