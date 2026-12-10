import "server-only";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { db } from "@/lib/db";
import { POSTI_CLASSIFICA, voto, type Riga } from "@/domain/arcade";

/**
 * Gettone di partita: "<istante>.<caso>.<firma>". Lo dà il server quando parte la partita: chi salva un punteggio
 * deve averne uno firmato, vecchio almeno quanto una partita, e ognuno vale una volta sola (colonna unica).
 */
const segreto = () => process.env.AUTH_SECRET || "solo-sviluppo";
const firma = (s: string) => createHmac("sha256", segreto()).update(`arcade:${s}`).digest("base64url").slice(0, 22);

export function nuovoGettone(ora = Date.now()): string {
  const s = `${ora.toString(36)}.${randomBytes(6).toString("base64url")}`;
  return `${s}.${firma(s)}`;
}
/** istante di partenza della partita, o null se il gettone non è nostro */
export function leggiGettone(g: string): number | null {
  const m = /^([0-9a-z]{6,12})\.([A-Za-z0-9_-]{8})\.([A-Za-z0-9_-]{22})$/.exec(g);
  if (!m) return null;
  const atteso = Buffer.from(firma(`${m[1]}.${m[2]}`)), dato = Buffer.from(m[3]);
  if (atteso.length !== dato.length || !timingSafeEqual(atteso, dato)) return null;
  return parseInt(m[1], 36);
}

/** stagione = anno del dicembre (gennaio appartiene al dicembre prima) */
export const stagioneOra = (d = new Date()) => (d.getMonth() === 11 ? d.getFullYear() : d.getFullYear() - 1);

/** La classifica della stagione, con il momento di ogni partita (`il`, ISO): la mostra il gioco con data e ora. */
export async function classifica(stagione = stagioneOra()): Promise<(Riga & { voto: string; livello: number; dcr: number; il: string })[]> {
  const r = await db.arcadePunteggio.findMany({ where: { stagione }, orderBy: [{ punti: "desc" }, { creatoIl: "asc" }], take: POSTI_CLASSIFICA, select: { sigla: true, punti: true, voto: true, livello: true, dcr: true, creatoIl: true } });
  return r.map(({ creatoIl, ...x }) => ({ ...x, il: creatoIl.toISOString() }));
}

export async function salva(x: { sigla: string; punti: number; pacchi: number; consegne: number; multe: number; livello: number; dcr: number; gettone: string }) {
  const stagione = stagioneOra();
  // non più di 20 salvataggi al minuto in tutto: una pagina pubblica non deve poter riempire il database
  const recenti = await db.arcadePunteggio.count({ where: { creatoIl: { gte: new Date(Date.now() - 60_000) } } });
  if (recenti >= 20) return { errore: "troppe partite in questo momento, riprova tra un minuto" } as const;
  if (await db.arcadePunteggio.findUnique({ where: { gettone: x.gettone } })) return { errore: "partita già salvata" } as const;
  await db.arcadePunteggio.create({ data: { stagione, sigla: x.sigla, punti: x.punti, pacchi: x.pacchi, consegne: x.consegne, multe: x.multe, livello: x.livello, dcr: x.dcr, voto: voto(x.livello), gettone: x.gettone } });
  // si tengono i 50 migliori della stagione e le ultime due stagioni
  const tieni = await db.arcadePunteggio.findMany({ where: { stagione }, orderBy: [{ punti: "desc" }, { creatoIl: "asc" }], take: 50, select: { id: true } });
  await db.arcadePunteggio.deleteMany({ where: { OR: [{ stagione, id: { notIn: tieni.map((t) => t.id) } }, { stagione: { lt: stagione - 1 } }] } });
  const top = await classifica(stagione);
  const posizione = top.findIndex((r) => r.sigla === x.sigla && r.punti === x.punti) + 1;
  return { top, posizione } as const;
}
