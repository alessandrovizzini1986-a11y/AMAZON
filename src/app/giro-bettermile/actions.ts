"use server";

import { after } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { requireFileGls } from "@/lib/gls/file";
import { oggiRoma } from "@/lib/portale-sync/server";
import { liveGls } from "@/lib/gls/bettermile";
import { registraEsagoni } from "@/lib/gls/mappaZone";
import { primoGiornoBm } from "@/domain/gls/bettermile";
import type { LiveGls } from "@/domain/gls/widgetGls";

const n = z.number().int().min(0).max(5000), pda = z.number().int().min(1).max(999999), minuto = z.number().int().min(0).max(1439).nullable();
const giorno = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const conta = z.object({ tot: n, ok: n, ko: n }).refine((c) => c.ok + c.ko <= c.tot);
const riga = z.tuple([pda, n, n, n, n, n]).refine((r) => r[2] + r[3] <= r[1] && r[5] <= r[4]);
const lavoro = z.tuple([z.string().regex(/^[A-Z0-9]{8,20}$/), z.enum(["C", "R"]), z.enum(["S", "N", ""]), z.enum(["P", "A", ""])]);
const fermata = z.tuple([z.number().min(43).max(46), z.number().min(9).max(13.5), z.string().regex(/^(\d{5})?$/), minuto, z.number().int().min(0).max(86_400).nullable(), z.array(lavoro).max(500)]);
const giro = z.object({ pda, consegne: conta, ritiri: conta, primo: minuto, ultimo: minuto, fermate: z.array(fermata).max(1500) });
type Esito = { ok: true } | { errore: string };
const STRANO = { errore: "i dati non sono arrivati bene" };
/** Solo giorni che il portale può ancora dare. */
const passato = (g: string) => { const o = oggiRoma(); return g < o && g >= primoGiornoBm(o); };

/** I giri di oggi all'ultima lettura: sostituiscono quelli della lettura prima. Li usa il widget. */
export async function salvaOggiBm(input: unknown): Promise<{ live: LiveGls | null } | { errore: string }> {
  const user = await requireFileGls(), p = z.object({ giorno, righe: z.array(riga).max(500) }).safeParse(input), oggi = oggiRoma();
  if (!p.success) return STRANO;
  if (p.data.giorno !== oggi) return { errore: "nel frattempo è cambiato giorno: premi di nuovo il preferito" };
  const dati = { lettoIl: new Date(), giri: p.data.righe };
  await db.glsBmLive.upsert({ where: { giorno: oggi }, create: { giorno: oggi, ...dati }, update: dati });
  await audit({ userId: user.id, action: "lavori.gls.bettermile", entity: "GlsBmLive", entityId: oggi, meta: { giri: p.data.righe.length } });
  return { live: await liveGls(oggi) };
}

/** Fino a dieci giri di un giorno passato. Rileggere un giro lo sostituisce. */
export async function salvaGiriBm(input: unknown): Promise<Esito> {
  await requireFileGls();
  const p = z.object({ giorno, giri: z.array(giro).min(1).max(10) }).safeParse(input);
  if (!p.success || !passato(p.data.giorno)) return STRANO;
  const lettoIl = new Date(), { giorno: g, giri } = p.data;
  await db.$transaction([
    db.glsBmGiro.deleteMany({ where: { giorno: g, pda: { in: giri.map((x) => x.pda) } } }),
    db.glsBmGiro.createMany({ data: giri.map((x) => ({ giorno: g, pda: x.pda, consegne: x.consegne.tot, consegnate: x.consegne.ok, nonConsegnate: x.consegne.ko, ritiri: x.ritiri.tot, ritirati: x.ritiri.ok, nonRitirati: x.ritiri.ko, primo: x.primo, ultimo: x.ultimo, fermate: x.fermate, lettoIl })) }),
  ]);
  return { ok: true };
}

/** Il giorno è finito: quanti giri c'erano. Quanti ne ha letti il sito se lo conta da solo. */
export async function chiudiGiornoBm(input: unknown): Promise<{ letti: number } | { errore: string }> {
  const user = await requireFileGls(), p = z.object({ giorno, attesi: n }).safeParse(input);
  if (!p.success || !passato(p.data.giorno)) return STRANO;
  const { giorno: g, attesi } = p.data, letti = await db.glsBmGiro.count({ where: { giorno: g } }), lettoIl = new Date();
  await db.glsBmGiorno.upsert({ where: { giorno: g }, create: { giorno: g, attesi, letti, lettoIl }, update: { attesi, letti, lettoIl, tentativi: { increment: 1 } } });
  await audit({ userId: user.id, action: "lavori.gls.bettermile", entity: "GlsBmGiorno", entityId: g, meta: { attesi, letti } });
  // la mappa delle zone si rifà a ogni giorno letto; se il log di quel giorno non c'è ancora ci pensa il suo caricamento, o la notte
  after(async () => { await registraEsagoni([g]).catch((e) => console.error("[mappa zone GLS]", e)); });
  return { letti };
}
