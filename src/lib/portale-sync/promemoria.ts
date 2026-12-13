import "server-only";
import { db } from "@/lib/db";
import { getConfigStringArray } from "@/lib/config";
import { impostazioniGiro, oggiRoma } from "./server";

/** Ora di Roma "HH:MM". */
const oraRoma = (d: Date) => d.toLocaleTimeString("it-IT", { timeZone: "Europe/Rome", hour: "2-digit", minute: "2-digit", hour12: false });

/**
 * Promemoria del giro del portale Amazon (AppConfig portale.orarioGiro, default 14:00), in campanella e sul telefono,
 * ai super admin e agli utenti di portale.utenti. Gira dal cron dell'ora piena: parte solo nell'ora giusta di Roma,
 * una volta al giorno, e non parte se il giro di oggi è già stato fatto.
 */
export async function ricordaGiroPortale(ora = new Date()): Promise<number> {
  const { orario } = await impostazioniGiro();
  if (oraRoma(ora).slice(0, 2) !== orario.slice(0, 2)) return 0;
  const oggi = oggiRoma(ora);
  const inizio = new Date(ora.getTime() - 20 * 3600e3);
  const fatto = await db.portaleImport.findFirst({ where: { versioneEstrattore: { startsWith: "giro:" }, completato: true, creatoIl: { gte: inizio } }, select: { creatoIl: true } });
  if (fatto && oggiRoma(fatto.creatoIl) === oggi) return 0;
  const [capi, extra] = await Promise.all([
    db.user.findMany({ where: { superAdmin: true, active: true }, select: { id: true } }).catch(() => db.user.findMany({ where: { superAdmin: true }, select: { id: true } })),
    getConfigStringArray("portale.utenti").catch(() => [] as string[]),
  ]);
  const utenti = [...new Set([...capi.map((c) => c.id), ...extra])];
  if (!utenti.length) return 0;
  const titolo = "È ora del giro del portale Amazon";
  const gia = new Set((await db.notificaUtente.findMany({ where: { userId: { in: utenti }, titolo, creataIl: { gte: inizio } }, select: { userId: true } })).map((n) => n.userId));
  const nuovi = utenti.filter((u) => !gia.has(u));
  if (!nuovi.length) return 0;
  const testo = "Entra in logistics.amazon.it e premi il preferito «FleetDSP – Giro portale»: il sito si prende da solo le rotte di oggi (contro il forecast), i dati che gli mancano e le fatture nuove. Basta che lo faccia uno dei due.";
  await db.notificaUtente.createMany({ data: nuovi.map((userId) => ({ userId, titolo, testo, href: "/portale-amazon", etichetta: "Apri il giro", creataDa: "Promemoria del giro del portale" })) });
  const { inviaPush } = await import("@/lib/push");
  await inviaPush(nuovi, { titolo, testo: "Entra nel portale e premi il preferito «FleetDSP – Giro portale»: il sito scarica da solo dati e fatture nuove.", url: "/portale-amazon", tag: "giro-portale" }).catch(() => 0);
  return nuovi.length;
}
