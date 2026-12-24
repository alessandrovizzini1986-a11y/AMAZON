import "server-only";
import { db } from "@/lib/db";
import { ENTITA_LAVORO, LAVORO, statoInvii, type Invii, type RigaLavoro } from "@/domain/percorsi/lavori";

/**
 * Le righe di registro dei lavori che non salvano niente (regole in src/domain/percorsi/lavori.ts). Si scrivono dalle azioni
 * delle pagine con `audit` (entità `ENTITA_LAVORO`, id = il mese). Una lettura non riuscita dà errore: lo decide chi chiama.
 */
const oggiRoma = (d: Date) => d.toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" });

/** Le righe di un lavoro per un mese, dalla più recente. */
export async function righeLavoro(azione: string, mese: string, quante = 100): Promise<RigaLavoro[]> {
  const r = await db.auditLog.findMany({ where: { entity: ENTITA_LAVORO, entityId: mese, action: azione }, orderBy: { createdAt: "desc" }, take: quante, select: { createdAt: true, meta: true } });
  return r.map((x) => ({ il: oggiRoma(x.createdAt), meta: x.meta }));
}

/** Da che giorno il sito tiene traccia dei due lavori di GLS; null = non c'è ancora nessuna riga. */
export async function lavoriGlsDaQuando(): Promise<{ zucchetti: string | null; verifica: string | null }> {
  const r = await db.auditLog.groupBy({ by: ["action"], where: { entity: ENTITA_LAVORO, action: { in: [LAVORO.zucchettiGls, LAVORO.verificaGls] } }, _min: { createdAt: true } });
  const di = (a: string) => { const d = r.find((x) => x.action === a)?._min.createdAt; return d ? oggiRoma(d) : null; };
  return { zucchetti: di(LAVORO.zucchettiGls), verifica: di(LAVORO.verificaGls) };
}

/** Le due spunte «tracking mandati» di ogni mese in cui ce n'è almeno una (o di un mese solo): due righe al mese, più gli annullamenti. */
export async function inviiPerMese(mese?: string): Promise<Record<string, Invii>> {
  const r = await db.auditLog.findMany({ where: { entity: ENTITA_LAVORO, action: LAVORO.invio, ...(mese ? { entityId: mese } : {}) }, orderBy: { createdAt: "asc" }, select: { entityId: true, createdAt: true, meta: true, user: { select: { firstName: true, lastName: true } } } });
  const per = new Map<string, { il: string; da: string | null; meta: unknown }[]>();
  for (const x of r) if (x.entityId) per.set(x.entityId, [...(per.get(x.entityId) ?? []), { il: x.createdAt.toISOString(), da: x.user ? `${x.user.firstName} ${x.user.lastName}`.trim() : null, meta: x.meta }]);
  return Object.fromEntries([...per].map(([m, righe]) => [m, statoInvii(righe)]));
}
