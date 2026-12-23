import "server-only";
import { db } from "@/lib/db";

type Avanzamento = Map<string, { tentativi: number; superataIl: string | null; ultimoIl: string }>;

/**
 * Avanzamento di un utente: lezione ("corso/slug") → tentativi, data in cui è stata superata e ultima volta che ci ha
 * lavorato. null = la lettura non è riuscita: non vuol dire che non ha fatto niente.
 */
export async function progressoLetto(userId: string): Promise<Avanzamento | null> {
  try {
    const r = await db.corsoProgresso.findMany({ where: { userId } });
    return new Map(r.map((x) => [x.lezione, { tentativi: x.tentativi, superataIl: x.superataIl?.toISOString() ?? null, ultimoIl: x.ultimoIl.toISOString() }]));
  } catch { return null; } // rete, database, o tabella non ancora creata
}

/** Come sopra, ma una lettura non riuscita vale un avanzamento vuoto: la pagina di una lezione si apre lo stesso. */
export async function progresso(userId: string): Promise<Avanzamento> {
  return (await progressoLetto(userId)) ?? new Map();
}

/** Avanzamento di tutti (per chi fa da tutor). */
export async function progressoDiTutti() {
  try {
    const [righe, utenti] = await Promise.all([db.corsoProgresso.findMany(), db.user.findMany({ where: { active: true }, select: { id: true, firstName: true, lastName: true, role: true }, orderBy: [{ lastName: "asc" }, { firstName: "asc" }] })]);
    // i driver non usano il sito per lavorare: compaiono solo se hanno iniziato un corso
    const conRighe = new Set(righe.map((r) => r.userId));
    return utenti.filter((u) => u.role !== "DRIVER" || conRighe.has(u.id)).map((u) => ({ id: u.id, name: `${u.firstName} ${u.lastName}`, role: u.role as string, righe: righe.filter((r) => r.userId === u.id).map((r) => ({ lezione: r.lezione, tentativi: r.tentativi, superataIl: r.superataIl?.toISOString() ?? null, ultimoIl: r.ultimoIl.toISOString() })) }));
  } catch { return []; }
}

/** Corsi chiusi a questa persona dal titolare. */
export async function corsiBloccati(userId: string): Promise<Set<string>> {
  try { return new Set((await db.corsoBlocco.findMany({ where: { userId }, select: { corso: true } })).map((x) => x.corso)); } catch { return new Set(); }
}

/** Tutti i blocchi, per chi li gestisce: "userId|corso". */
export async function tuttiIBlocchi(): Promise<Set<string>> {
  try { return new Set((await db.corsoBlocco.findMany({ select: { userId: true, corso: true } })).map((x) => `${x.userId}|${x.corso}`)); } catch { return new Set(); }
}
