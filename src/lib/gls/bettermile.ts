import "server-only";
import { db } from "@/lib/db";
import { festiviGls } from "@/lib/gls/file";
import { pdaFuori } from "@/lib/gls/mandati";
import { giorniDaLeggere, primoGiornoBm, totaliLive, type GiornoLetto, type RigaLive } from "@/domain/gls/bettermile";
import type { LiveGls } from "@/domain/gls/widgetGls";

/** Letture del giro di Bettermile. Provvisorio: vale sempre il mandato, e niente di qui entra nei numeri delle altre pagine di GLS. */
const lettiDal = (dal: string): Promise<GiornoLetto[]> => db.glsBmGiorno.findMany({ where: { giorno: { gte: dal } }, select: { giorno: true, attesi: true, letti: true, tentativi: true } });
export const oraRoma = (d: Date) => d.toLocaleTimeString("it-IT", { timeZone: "Europe/Rome", hour: "2-digit", minute: "2-digit" });

export async function pianoBm(oggi: string): Promise<{ giorni: string[]; fatti: Record<string, number[]> }> {
  const dal = primoGiornoBm(oggi), anno = Number(oggi.slice(0, 4));
  const giorni = giorniDaLeggere(oggi, await lettiDal(dal), new Set([...festiviGls(anno - 1), ...festiviGls(anno)]));
  // un giorno rimasto a metà riparte dai giri che mancano
  const gia = giorni.length ? await db.glsBmGiro.findMany({ where: { giorno: { in: giorni } }, select: { giorno: true, pda: true } }) : [], fatti: Record<string, number[]> = {};
  for (const x of gia) (fatti[x.giorno] ??= []).push(x.pda);
  return { giorni, fatti };
}

/** I giri di oggi, sommati, per il widget. Null se oggi nessuno li ha letti. */
export async function liveGls(oggi: string): Promise<LiveGls | null> {
  const [x, fuori] = await Promise.all([db.glsBmLive.findUnique({ where: { giorno: oggi } }), pdaFuori()]);
  if (!x) return null;
  const t = totaliLive(x.giri as unknown as RigaLive[], fuori);
  return { ...t, affidatePerRotta: t.rotte ? Math.round((t.affidate / t.rotte) * 10) / 10 : null, consegnatePct: t.affidate ? Math.round((t.consegnate / t.affidate) * 1000) / 10 : null, alle: oraRoma(x.lettoIl) };
}

export type StatoBm = { live: LiveGls | null; /** giorni passati letti per intero, e quanti ne restano da leggere */ letti: number; daLeggere: number; /** il più vecchio che manca: è il primo a sparire */ primo: string | null };
export async function statoBm(oggi: string): Promise<StatoBm> {
  const [live, piano, letti] = await Promise.all([liveGls(oggi), pianoBm(oggi), db.glsBmGiorno.count({ where: { letti: { gt: 0 } } })]);
  return { live, letti, daLeggere: piano.giorni.length, primo: [...piano.giorni].sort()[0] ?? null };
}
