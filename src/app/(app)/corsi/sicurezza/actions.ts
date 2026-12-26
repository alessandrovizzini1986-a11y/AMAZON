"use server";

import { z } from "zod";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { assertCan } from "@/lib/rbac";
import { audit } from "@/lib/audit";
import { GIRO_SICURO } from "@/content/corsi/sicurezza";
import { RIPASSI, SOGLIA_VERIFICA, chiave, correggi, giroFinito, statoFermate, type EsitoDomanda } from "@/domain/corsi/percorso";
import { contesto, domandeRipasso, domandeVerifica, statoGiro } from "@/lib/corsi/sicurezza";

const P = GIRO_SICURO;
const risposte = z.record(z.string().max(12), z.number().int().min(0).max(9).nullable());
const segna = (userId: string, lezione: string, superata: boolean) => db.corsoProgresso.upsert({
  where: { userId_lezione: { userId, lezione } },
  create: { userId, lezione, tentativi: 1, superataIl: superata ? new Date() : null },
  update: { tentativi: { increment: 1 }, ultimoIl: new Date(), ...(superata ? { superataIl: new Date() } : {}) },
});

/** Consegna una fermata: si può solo quella aperta (il giro si fa in ordine); una già fatta resta com'è. */
export async function consegnaFermata(slug: string): Promise<void> {
  const user = await requireUser();
  assertCan(user, "vademecum.view");
  const s = z.string().min(1).max(40).parse(slug);
  const i = P.fermate.findIndex((f) => f.slug === s);
  if (i < 0) throw new Error("Questa fermata non c'è più: torna alla mappa del giro.");
  const stato = statoFermate(P.fermate, (await statoGiro(user.id)).fatte)[i];
  if (stato === "chiusa") throw new Error("Questa fermata si apre dopo quella prima.");
  if (stato === "fatta") return;
  await segna(user.id, chiave.fermata(P.id, s), true);
}

/** La verifica finale: si corregge qui, sul server. Conta un tentativo; al tentativo dopo le domande cambiano. */
export async function inviaVerifica(x: Record<string, number | null>): Promise<{ esiti: EsitoDomanda[]; giuste: number; su: number; superata: boolean }> {
  const user = await requireUser();
  assertCan(user, "vademecum.view");
  const r = risposte.parse(x);
  const [s, c] = await Promise.all([statoGiro(user.id), contesto(user)]);
  if (!giroFinito(P.fermate, s.fatte)) throw new Error("La verifica si apre quando hai fatto tutte le fermate.");
  const domande = domandeVerifica(user.id, s.verifica.tentativi, c.versione);
  const esito = correggi(domande, r, SOGLIA_VERIFICA);
  await segna(user.id, chiave.verifica(P.id), esito.superata);
  await audit({ userId: user.id, action: "corsi.verifica", entity: "CorsoProgresso", entityId: chiave.verifica(P.id), meta: { giuste: esito.giuste, su: domande.length, superata: esito.superata, tentativo: s.verifica.tentativi + 1 } });
  return { ...esito, su: domande.length };
}

/** «Ho ricevuto, letto e compreso» una Golden Rule: solo dopo la verifica superata. Resta la data e l'ora. */
export async function firmaCarta(carta: string): Promise<string> {
  const user = await requireUser();
  assertCan(user, "vademecum.view");
  const id = z.string().min(1).max(30).parse(carta);
  if (!P.carte.some((k) => k.id === id)) throw new Error("Questa Golden Rule non c'è più: ricarica la pagina.");
  const s = await statoGiro(user.id);
  if (!s.verifica.superataIl) throw new Error("Si firma dopo aver superato la verifica.");
  const gia = s.firme.get(id);
  if (gia) return gia;
  const riga = await segna(user.id, chiave.firma(P.id, id), true);
  await audit({ userId: user.id, action: "corsi.firma", entity: "CorsoProgresso", entityId: chiave.firma(P.id, id), meta: { carta: id } });
  return (riga.superataIl ?? new Date()).toISOString();
}

/** Un ripasso a distanza (tre domande): si corregge subito e resta segnato come fatto, comunque sia andato. */
export async function inviaRipasso(n: number, x: Record<string, number | null>): Promise<{ esiti: EsitoDomanda[]; giuste: number; su: number }> {
  const user = await requireUser();
  assertCan(user, "vademecum.view");
  const i = z.number().int().min(0).max(RIPASSI.length - 1).parse(n), r = risposte.parse(x);
  const [s, c] = await Promise.all([statoGiro(user.id), contesto(user)]);
  if (!s.verifica.superataIl) throw new Error("I ripassi arrivano dopo la verifica.");
  const domande = domandeRipasso(user.id, i, c.versione);
  const esito = correggi(domande, r, domande.length);
  await segna(user.id, chiave.ripasso(P.id, i), true);
  return { esiti: esito.esiti, giuste: esito.giuste, su: domande.length };
}
