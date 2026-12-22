import "server-only";
import { db } from "@/lib/db";
import { oggiRoma } from "@/lib/portale-sync/server";
import { stationsOperations } from "@/domain/presenze/operations";
import { fileMancanti, promemoriaDi, testoPromemoria, type FileAtteso } from "@/domain/presenze/scadenzeOperations";

/** L'ora (di Roma) in cui partono i promemoria: la mattina, così il giorno della scadenza c'è il tempo di caricare. */
export const ORA_PROMEMORIA = 8;
const oraRoma = (d: Date) => Number(d.toLocaleTimeString("it-IT", { timeZone: "Europe/Rome", hour: "2-digit", hour12: false }).slice(0, 2));

/**
 * Promemoria delle scadenze agli operations (titolare 22/12/2026; regole in src/domain/presenze/scadenzeOperations.ts):
 * tre giorni prima del terzo lunedì del mese e del primo del mese dopo, e il giorno stesso. Avviso nel sito e notifica sul
 * telefono o sul computer di chi le ha attivate. Ognuno riceve quello che manca per le sue station; un promemoria si manda
 * una volta sola (stesso titolo = già mandato).
 * Va solo a chi è già entrato nel sito almeno una volta (ha cambiato la password iniziale): a un'utenza mai usata
 * resterebbero ad aspettare promemoria di scadenze già passate.
 */
export async function ricordaScadenzeOperations(ora = new Date(), opzioni: { aQualsiasiOra?: boolean } = {}): Promise<number> {
  if (!opzioni.aQualsiasiOra && oraRoma(ora) !== ORA_PROMEMORIA) return 0;
  const oggi = oggiRoma(ora);
  const lista = promemoriaDi(oggi);
  if (!lista.length) return 0;
  const utenti = (await db.user.findMany({ where: { role: "OPERATIONS", active: true, deveCambiarePassword: false }, select: { id: true, stazioni: true } }))
    .map((u) => ({ id: u.id, stations: stationsOperations(u.stazioni) })).filter((u) => u.stations.length);
  if (!utenti.length) return 0;
  let mandati = 0;
  for (const p of lista) {
    // cosa c'è sul sito per quel mese: i tracking e gli export Zucchetti ancora in vigore (solo le schede dei file: i file non si aprono)
    const file = await db.presenzeFileCondiviso.findMany({
      where: { kind: { in: ["TRACKING", "ZUCCHETTI"] }, mesi: { has: p.scadenza.mese }, completo: true, eliminatoIl: null, scadeIl: { gt: ora } },
      select: { kind: true, station: true, tipo: true, caricatoIl: true },
    });
    const sulSito = file.flatMap((f): (FileAtteso & { il: string })[] => {
      const cosa = f.kind === "ZUCCHETTI" ? "ZUCCHETTI" : f.tipo === "SIC" || f.tipo === "STD" ? f.tipo : null;
      return f.station && cosa ? [{ station: f.station, cosa, il: oggiRoma(f.caricatoIl) }] : [];
    });
    for (const u of utenti) {
      const miei = sulSito.filter((f) => u.stations.includes(f.station as (typeof u.stations)[number]));
      const ultimo = miei.map((f) => f.il).sort().pop() ?? null;
      const t = testoPromemoria(p, u.stations, fileMancanti(p.scadenza, u.stations, miei), ultimo);
      if (await db.notificaUtente.findFirst({ where: { userId: u.id, titolo: t.titolo }, select: { id: true } })) continue;
      await db.notificaUtente.create({ data: { userId: u.id, titolo: t.titolo, testo: t.testo, href: t.href, etichetta: "Apri Archivio file", creataDa: "Scadenze dei tracking" } });
      const { inviaPush } = await import("@/lib/push");
      await inviaPush([u.id], { titolo: t.titolo, testo: t.testo.slice(0, 180), url: t.href, tag: t.tag }).catch(() => 0);
      mandati++;
    }
  }
  return mandati;
}
