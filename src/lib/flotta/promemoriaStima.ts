import "server-only";
import { db } from "@/lib/db";
import { inviaPush } from "@/lib/push";
import { impostazioniGiro, oggiRoma } from "@/lib/portale-sync/server";
import { promemoriaStima } from "@/domain/flotta/promemoriaStima";
import { ultimaListaTarghe } from "./ultimaLista";

const oraRoma = (d: Date) => d.toLocaleTimeString("it-IT", { timeZone: "Europe/Rome", hour: "2-digit", minute: "2-digit", hour12: false });

/**
 * Ricorda al titolare di mandare la stima costi dei mezzi (regola in src/domain/flotta/promemoriaStima.ts): campanella e
 * telefono, una volta al mese (stesso titolo nello stesso mese = già mandato). Gira con il promemoria delle 14, mai di notte.
 */
export async function ricordaStimaMezzi(ora = new Date()): Promise<number> {
  const { orario } = await impostazioniGiro();
  if (oraRoma(ora).slice(0, 2) !== orario.slice(0, 2)) return 0;
  const oggi = oggiRoma(ora);
  if (!promemoriaStima(oggi, null)) return 0;
  const lista = await ultimaListaTarghe().catch(() => null);
  const p = promemoriaStima(oggi, lista && oggiRoma(lista))!;
  // la pagina la apre solo il ruolo ADMIN
  const capi = await db.user.findMany({ where: { superAdmin: true, active: true, role: "ADMIN" }, select: { id: true } });
  const gia = new Set((await db.notificaUtente.findMany({ where: { userId: { in: capi.map((c) => c.id) }, titolo: p.titolo, creataIl: { gte: new Date(`${oggi.slice(0, 7)}-01T00:00:00Z`) } }, select: { userId: true } })).map((n) => n.userId));
  const nuovi = capi.map((c) => c.id).filter((id) => !gia.has(id));
  if (!nuovi.length) return 0;
  await db.notificaUtente.createMany({ data: nuovi.map((userId) => ({ userId, titolo: p.titolo, testo: p.testo, href: p.href, etichetta: "Apri la stima", creataDa: "Stima costi dei mezzi" })) });
  await inviaPush(nuovi, { titolo: p.titolo, testo: p.testo, url: p.href, tag: `stima-mezzi-${oggi.slice(0, 7)}` }).catch(() => 0);
  return nuovi.length;
}
