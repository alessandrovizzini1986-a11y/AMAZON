import "server-only";
import { db } from "@/lib/db";
import { giroCensimento, valutaCensimento, type Uso } from "@/domain/telefoni/censimentoSim";

/** Il quadro del censimento SIM: le SIM del sito (Wind e file delle station) con le risposte caricate. */
export async function quadroCensimento(oggi = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" })) {
  const giro = giroCensimento(oggi);
  const [sim, rec] = await Promise.all([
    db.sim.findMany({ select: { numero: true, iccid: true, station: true, assegnatario: true, inWind: true } }),
    db.simCensimento.findMany(),
  ]);
  const ultimo = rec.reduce<Date | null>((m, r) => (!m || r.caricatoIl > m ? r.caricatoIl : m), null);
  // le risposte di un giro vecchio non valgono (si ricomincia ogni 6 mesi); i passi di chiusura invece restano
  const vale = (d: Date) => !giro.soglia || d.toISOString().slice(0, 10) >= giro.soglia;
  const v = valutaCensimento(sim, rec.map((r) => ({ ...r, ...(vale(r.caricatoIl) ? {} : { uso: null, assegnatoA: null, ruolo: null, note: null, compilatoDa: null, altre: null, station: null }), uso: (vale(r.caricatoIl) ? r.uso : null) as Uso | null, faseIl: r.faseIl ? r.faseIl.toISOString().slice(0, 10) : null })));
  return { ...v, giro, ultimo: ultimo?.toISOString() ?? null, risposte: rec.length };
}

const it = (d: string) => d.split("-").reverse().join("/");
/** Titolo della notifica di un giro: serve anche a non mandarla due volte. */
export const titoloGiroCensimento = (inizio: string) => `Censimento SIM: si parte il ${it(inizio)}`;

/**
 * Ogni 6 mesi (14 dicembre e 14 giugno), dal giorno di inizio del giro: notifica in campanella e sul telefono ai super
 * admin e agli utenti di `telefoni.censimento.utenti` (Sara). Una volta sola per giro. La chiama il lavoro notturno.
 */
export async function ricordaCensimentoSim(ora = new Date()): Promise<number> {
  const oggi = ora.toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" });
  const giro = giroCensimento(oggi);
  if (oggi < giro.inizio || oggi > giro.scadenza) return 0;
  const { getConfigStringArray } = await import("@/lib/config");
  const extra = await getConfigStringArray("telefoni.censimento.utenti").catch(() => [] as string[]);
  const utenti = await db.user.findMany({ where: { active: true, OR: [{ superAdmin: true }, { id: { in: extra } }] }, select: { id: true } });
  const titolo = titoloGiroCensimento(giro.inizio);
  const gia = new Set((await db.notificaUtente.findMany({ where: { titolo }, select: { userId: true } })).map((n) => n.userId));
  const nuovi = utenti.filter((u) => !gia.has(u.id)).map((u) => u.id);
  if (!nuovi.length) return 0;
  const testo = `Si rifà il censimento delle SIM (ogni 6 mesi): dal ${it(giro.inizio)} al ${it(giro.scadenza)}. 1) Chiedi agli operations chi compila in ogni station. 2) Scarica il file nuovo da Telefoni e SIM → Censimento SIM e condividilo su SharePoint solo con quelle persone. 3) Ogni lunedì guarda l'avanzamento e sollecita. Il passo per passo è nel corso «Censimento delle SIM».`;
  await db.notificaUtente.createMany({ data: nuovi.map((userId) => ({ userId, titolo, testo, href: "/corsi/censimento-sim/a-cosa-serve", etichetta: "Apri il corso", creataDa: "Promemoria ogni 6 mesi" })) });
  const { inviaPush } = await import("@/lib/push");
  await inviaPush(nuovi, { titolo, testo: `Dal ${it(giro.inizio)} al ${it(giro.scadenza)}: chiedi agli operations chi compila e condividi il file.`, url: "/telefoni/censimento", tag: `censimento-${giro.inizio}` }).catch(() => 0);
  return nuovi.length;
}
