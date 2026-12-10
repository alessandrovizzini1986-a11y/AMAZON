import "server-only";
import { unstable_cache } from "next/cache";
import { db } from "@/lib/db";
import { giroCensimento } from "@/domain/telefoni/censimentoSim";
import { chiaveLezione } from "@/domain/corsi/corsi";
import { corso as corsoDi } from "@/content/corsi";
import { adotta, censimentoCompleto, daAvvisare, nuovoGiro, nutri, pausa, scadenzaDi, statoDi, type Gattino, type Pasto, type Stato } from "@/domain/telefoni/gattino";

/**
 * Il gattino del censimento SIM nel database (regole in src/domain/telefoni/gattino.ts). Ce l'hanno le persone di
 * AppConfig `telefoni.censimento.utenti` (Sara) da 3 giorni prima dell'inizio di ogni giro (arriva lui a consegnare
 * l'incarico); il super admin solo quello di prova, creato dal pannello di prova della pagina del censimento, che non
 * tocca quello di Sara.
 */

const oggiRoma = (ora: Date) => ora.toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" });
/** Il gattino arriva 3 giorni prima dell'inizio del giro (11/12 e 11/06): consegna l'incarico e si fa battezzare. */
export const GIORNI_PRIMA = 3;
export const CORSO_CENSIMENTO = "censimento-sim";

/** Chi ha il gattino: letto al massimo ogni 10 minuti, così le altre persone non pagano una query a ogni pagina. */
export const padroniGattino = unstable_cache(async (): Promise<string[]> => {
  const { getConfigStringArray } = await import("@/lib/config");
  return getConfigStringArray("telefoni.censimento.utenti").catch(() => [] as string[]);
}, ["gattino-padroni"], { revalidate: 600 });

type Riga = Gattino & { userId: string; prova: boolean; scadenza: Date };
const daRiga = (r: Gattino): Gattino => ({
  nome: r.nome, giro: r.giro, ultimoPasto: r.ultimoPasto, durataOre: r.durataOre, rianimazioni: r.rianimazioni, vintoGiro: r.vintoGiro, adottato: r.adottato,
  pasti: r.pasti, aggiornamenti: r.aggiornamenti, pausaDal: r.pausaDal, pausaSec: r.pausaSec, avvisoFameIl: r.avvisoFameIl, avanzamento: r.avanzamento,
});

/** Il giro di adesso, contando l'arrivo del gattino 3 giorni prima dell'inizio; null = nessun giro ancora. */
export function giroDelGattino(ora: Date): string | null {
  const tra = oggiRoma(new Date(ora.valueOf() + GIORNI_PRIMA * 864e5));
  const g = giroCensimento(tra);
  return tra >= g.inizio ? g.inizio : null;
}

export type VistaGattino = Gattino & {
  stato: Stato; prova: boolean; scadenza: Date; scadenzaGiro: string;
  /** l'avviso dell'incarico ancora da leggere: lo consegna il gattino */
  incarico: { id: string; titolo: string; testo: string } | null;
  /** lezioni lette del corso «Censimento delle SIM» */
  corso: { lette: number; totale: number; prima: string };
};

/**
 * Il gattino di questa persona, pronto per la pagina. Crea quello di chi coordina il censimento quando arriva il giro e
 * rifà la sfida quando ne inizia uno nuovo. null = niente gattino.
 */
export async function gattinoDi(user: { id: string; superAdmin?: boolean }, ora = new Date()): Promise<VistaGattino | null> {
  const padrone = (await padroniGattino()).includes(user.id);
  // tutti gli altri: nessuna query (il super admin può avere quello di prova)
  if (!padrone && !user.superAdmin) return null;
  let r = (await db.gattinoCensimento.findUnique({ where: { userId: user.id } }).catch(() => null)) as Riga | null;
  if (!r?.prova) {
    if (!padrone) return null;
    const giro = giroDelGattino(ora);
    if (!giro) return null;
    if (!r || r.giro < giro) {
      const g = nuovoGiro(r ? daRiga(r) : null, giro, ora);
      const dati = { ...g, scadenza: scadenzaDi(g, ora) };
      r = (await db.gattinoCensimento.upsert({ where: { userId: user.id }, create: { userId: user.id, ...dati }, update: dati })) as Riga;
    }
  }
  const g = daRiga(r);
  if (!r.prova && daAvvisare(g, ora)) await avvisaFame(user.id, g, ora).catch(() => null);
  const c = corsoDi(CORSO_CENSIMENTO);
  const chiavi = c ? c.lezioni.map((l) => chiaveLezione(c.id, l.slug)) : [];
  const [lette, incarico] = await Promise.all([
    chiavi.length ? db.corsoProgresso.count({ where: { userId: user.id, lezione: { in: chiavi }, superataIl: { not: null } } }).catch(() => 0) : 0,
    db.notificaUtente.findFirst({ where: { userId: user.id, lettaIl: null, titolo: { startsWith: "Censimento SIM" } }, orderBy: { creataIl: "desc" }, select: { id: true, titolo: true, testo: true } }).catch(() => null),
  ]);
  return {
    ...g, stato: statoDi(g, ora), prova: r.prova, scadenza: scadenzaDi(g, ora), scadenzaGiro: giroCensimento(r.giro).scadenza, incarico,
    corso: { lette, totale: chiavi.length, prima: c ? `/corsi/${c.id}/${c.lezioni[0].slug}` : "/corsi" },
  };
}

export async function salvaGattino(userId: string, g: Gattino, ora = new Date()) {
  await db.gattinoCensimento.update({ where: { userId }, data: { ...daRiga(g), scadenza: scadenzaDi(g, ora) } });
}

/** Un aggiornamento di chi ha il gattino (file con novità o passo sul censimento): il suo gattino mangia. */
export async function pastoDi(userId: string, aggiornamenti: number, da: "file" | "lavoro", ora = new Date()): Promise<Pasto | null> {
  const r = (await db.gattinoCensimento.findUnique({ where: { userId } }).catch(() => null)) as Riga | null;
  if (!r) return null;
  const { gattino, pasto } = nutri(daRiga(r), aggiornamenti, ora);
  await salvaGattino(userId, gattino, ora);
  return { ...pasto, da };
}

/**
 * Dopo un caricamento o un passo sul censimento: aggiorna la quota di SIM censite e, se il censimento è completo
 * (tutte le schede, nessun conflitto), adotta subito tutti i gattini vivi del giro (vittoria anticipata).
 * Restituisce quanti ne ha adottati.
 */
export async function dopoCensimento(q: { tutteComplete: boolean; schede: { numeri: number; compilati: number }[]; conflitti: unknown[] }, ora = new Date()): Promise<number> {
  const tot = q.schede.reduce((a, s) => ({ n: a.n + s.numeri, c: a.c + s.compilati }), { n: 0, c: 0 });
  const quota = tot.n ? tot.c / tot.n : null;
  const giro = giroDelGattino(ora) ?? giroCensimento(oggiRoma(ora)).inizio;
  const righe = (await db.gattinoCensimento.findMany({ where: { OR: [{ giro }, { prova: true }] } }).catch(() => [])) as Riga[];
  const completo = censimentoCompleto(q);
  let n = 0;
  for (const r of righe) {
    let g: Gattino = { ...daRiga(r), avanzamento: quota };
    if (completo && !g.vintoGiro) { const a = adotta(g, ora); if (a.vintoGiro) n++; g = a; }
    await salvaGattino(r.userId, g, ora);
  }
  return n;
}

/** Pausa ferie accesa o spenta dal titolare, su tutti i gattini. */
export async function pausaGattini(accesa: boolean, ora = new Date()): Promise<number> {
  const righe = (await db.gattinoCensimento.findMany()) as Riga[];
  for (const r of righe) await salvaGattino(r.userId, pausa(daRiga(r), accesa, ora), ora);
  return righe.length;
}

/** Avviso di fame (energia sotto il 25%): campanella e telefono, una volta per pasto. Nel sito non c'è un servizio email. */
async function avvisaFame(userId: string, g: Gattino, ora: Date) {
  const nome = g.nome ?? "Il gattino";
  const titolo = `🐾 ${nome} ha molta fame!`;
  const testo = "Rimangono meno di 36 ore per caricare un aggiornamento del Censimento SIM (un file con qualche novità delle sedi, o un passo su un numero da chiudere).";
  await db.gattinoCensimento.update({ where: { userId }, data: { avvisoFameIl: ora } });
  await db.notificaUtente.create({ data: { userId, titolo, testo, href: "/telefoni/censimento", etichetta: "Vai al censimento", creataDa: "Il gattino del censimento" } });
  const { inviaPush } = await import("@/lib/push");
  await inviaPush([userId], { titolo, testo, url: "/telefoni/censimento", tag: `gattino-fame-${userId}` }).catch(() => 0);
}

/** Il lavoro notturno e il controllo delle 20: avvisi di fame anche a chi non apre il sito. */
export async function avvisaFameGattini(ora = new Date()): Promise<number> {
  const righe = (await db.gattinoCensimento.findMany({ where: { prova: false, avvisoFameIl: null } }).catch(() => [])) as Riga[];
  let n = 0;
  for (const r of righe) if (daAvvisare(daRiga(r), ora)) { await avvisaFame(r.userId, daRiga(r), ora); n++; }
  return n;
}
