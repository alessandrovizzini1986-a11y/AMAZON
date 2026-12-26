import "server-only";
import { db } from "@/lib/db";
import { getConfigStringArray } from "@/lib/config";
import { STATION_ORDINE } from "@/lib/costi/stimaPersonale";
import { impostazioniGiro, oggiRoma } from "@/lib/portale-sync/server";
import { solleciti, type Combinazione } from "@/domain/presenze/solleciti";

const oraRoma = (d: Date) => d.toLocaleTimeString("it-IT", { timeZone: "Europe/Rome", hour: "2-digit", minute: "2-digit", hour12: false });

/**
 * Solleciti a gradini del tracking delle presenze (regole in src/domain/presenze/solleciti.ts). Gira con il promemoria
 * delle 14 (stessa ora del giro del portale, mai di notte): campanella ai super admin e agli utenti di
 * presenze.solleciti.utenti, telefono dal gradino urgente. Ogni gradino una volta sola per mese (stesso titolo = già mandato).
 */
export async function sollecitaPresenze(ora = new Date()): Promise<number> {
  const { orario } = await impostazioniGiro();
  if (oraRoma(ora).slice(0, 2) !== orario.slice(0, 2)) return 0;
  const oggi = oggiRoma(ora), [a, m] = oggi.split("-").map(Number);
  const prima = m === 1 ? `${a - 1}-12` : `${a}-${String(m - 1).padStart(2, "0")}`;
  const combinazioni: Combinazione[] = STATION_ORDINE.flatMap((station) => (["SIC", "STD"] as const).map((gruppo) => ({ station, gruppo })));
  const [salvati, file] = await Promise.all([
    db.trackingPersonaMese.groupBy({ by: ["station", "gruppo"], where: { mese: prima } }),
    db.presenzeFile.groupBy({ by: ["station"], where: { anno: a, mese: m, tipo: { in: ["TRACKING_SIC", "TRACKING_STD"] } } }),
  ]);
  const lista = solleciti({ oggi, combinazioni, salvati: salvati.map((s) => ({ station: s.station, gruppo: s.gruppo as "SIC" | "STD" })), fileMese: file.map((f) => f.station) });
  if (!lista.length) return 0;
  const [capi, extra] = await Promise.all([
    db.user.findMany({ where: { superAdmin: true, active: true }, select: { id: true } }).catch(() => db.user.findMany({ where: { superAdmin: true }, select: { id: true } })),
    getConfigStringArray("presenze.solleciti.utenti").catch(() => [] as string[]),
  ]);
  const utenti = [...new Set([...capi.map((c) => c.id), ...extra])];
  if (!utenti.length) return 0;
  const inizioMese = new Date(`${oggi.slice(0, 7)}-01T00:00:00Z`);
  let mandati = 0;
  for (const s of lista) {
    const gia = new Set((await db.notificaUtente.findMany({ where: { userId: { in: utenti }, titolo: s.titolo, creataIl: { gte: inizioMese } }, select: { userId: true } })).map((n) => n.userId));
    const nuovi = utenti.filter((u) => !gia.has(u));
    if (!nuovi.length) continue;
    await db.notificaUtente.createMany({ data: nuovi.map((userId) => ({ userId, titolo: s.titolo, testo: s.testo, href: s.href, etichetta: s.gradino === "meta-mese" ? "Apri Archivio file" : "Apri Fine mese", creataDa: "Solleciti del tracking" })) });
    if (s.push) { const { inviaPush } = await import("@/lib/push"); await inviaPush(nuovi, { titolo: s.titolo, testo: s.testo.slice(0, 180), url: s.href, tag: `presenze-${s.mese}` }).catch(() => 0); }
    mandati += nuovi.length;
  }
  return mandati;
}
