"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { assertCan } from "@/lib/rbac";
import { audit } from "@/lib/audit";
import { FASI, USI, fasiPossibili, giroCensimento, recordDaRisposte, type Fase, type RispostaFile } from "@/domain/telefoni/censimentoSim";
import { contaNovita } from "@/domain/telefoni/gattino";
import { dopoCensimento, pastoDi } from "@/lib/telefoni/gattino";
import { quadroCensimento } from "@/lib/telefoni/censimentoSim";

const t = (n: number) => z.string().max(n).nullable();
const risposta = z.object({
  numero: z.string().regex(/^\d{9,10}$/), station: z.string().max(20), uso: z.enum(Object.keys(USI) as [string, ...string[]]).nullable(), usoScritto: z.string().max(100),
  assegnatoA: t(200), ruolo: t(200), note: t(200), compilatoDa: t(200), scheda: z.string().max(40),
});

/** Salva le risposte del file compilato: una riga per numero; la fase di chiusura già segnata non si tocca. */
export async function salvaCensimentoSim(input: { risposte: RispostaFile[]; file: string }) {
  const user = await requireUser();
  assertCan(user, "telefoni.manage");
  const v = z.object({ risposte: z.array(risposta).max(5000), file: z.string().max(300) }).parse(input);
  const rec = recordDaRisposte(v.risposte as RispostaFile[]);
  const chi = user.name || user.email;
  const ora = new Date();
  // aggiornamenti veri rispetto a quello che il sito sa già per questo giro: servono al gattino (src/domain/telefoni/gattino.ts)
  const { soglia } = giroCensimento(ora.toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" }));
  const prima = await db.simCensimento.findMany({ where: { numero: { in: rec.map((r) => r.numero) } } });
  const novita = contaNovita(prima.filter((r) => !soglia || r.caricatoIl.toISOString().slice(0, 10) >= soglia), rec);
  await db.$transaction(rec.map((r) => {
    const dati = { station: r.station, uso: r.uso, assegnatoA: r.assegnatoA, ruolo: r.ruolo, note: r.note, compilatoDa: r.compilatoDa, altre: r.altre, caricatoIl: ora, caricatoDa: chi };
    return db.simCensimento.upsert({ where: { numero: r.numero }, create: { numero: r.numero, ...dati }, update: dati });
  }));
  await audit({ userId: user.id, action: "telefoni.censimento.carica", entity: "SimCensimento", meta: { file: v.file, risposte: v.risposte.length, numeri: rec.length } });
  revalidatePath("/telefoni/censimento");
  // il gattino del censimento (src/domain/telefoni/gattino.ts): mangia se il file ha novità; censimento completo = adottato subito
  const gattino = await pastoDi(user.id, novita, "file", ora).catch(() => null);
  await dopoCensimento(await quadroCensimento(), ora).catch(() => 0);
  return { numeri: rec.length, novita, gattino };
}

/** Segna una fase di chiusura su un numero, solo nell'ordine giusto (regola in fasiPossibili). */
export async function segnaFaseSim(input: { numero: string; fase: Fase; nota?: string }): Promise<{ gattino: import("@/domain/telefoni/gattino").Pasto | null }> {
  const user = await requireUser();
  assertCan(user, "telefoni.manage");
  const v = z.object({ numero: z.string().regex(/^\d{9,10}$/), fase: z.enum(Object.keys(FASI) as [Fase, ...Fase[]]), nota: z.string().max(300).optional() }).parse(input);
  const q = await quadroCensimento();
  const n = q.numeri.find((x) => x.numero === v.numero);
  if (!n) throw new Error("Numero non trovato tra le SIM del sito");
  const oggi = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" });
  if (!fasiPossibili(n, { tutteComplete: q.tutteComplete, oggi, titolare: !!user.superAdmin }).includes(v.fase)) throw new Error("Questo passo non si può fare adesso: segui l'ordine (elenco a tutti, prova, sospensione, cessazione)");
  const chi = user.name || user.email;
  const dati = { fase: v.fase, faseIl: new Date(), faseDa: chi, faseNota: v.nota?.trim() || null };
  await db.simCensimento.upsert({ where: { numero: v.numero }, create: { numero: v.numero, station: n.station, caricatoDa: chi, ...dati }, update: dati });
  await audit({ userId: user.id, action: "telefoni.censimento.fase", entity: "SimCensimento", entityId: v.numero, meta: { fase: v.fase } });
  // un passo sul censimento fa avanzare il lavoro: il gattino di chi l'ha fatto mangia
  const gattino = await pastoDi(user.id, 1, "lavoro").catch(() => null);
  await dopoCensimento(await quadroCensimento()).catch(() => 0);
  return { gattino };
  revalidatePath("/telefoni/censimento");
}
