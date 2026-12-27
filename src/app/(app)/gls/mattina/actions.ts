"use server";

import { z } from "zod";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { requireSuperAdmin } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { oggiRoma } from "@/lib/portale-sync/server";
import { CAUSE, GRUPPI_MATTINA, cosaManca, stampaDi, type Giornata, type IdGruppo } from "@/domain/gls/mattina";
import { giornata, situazione } from "@/lib/gls/mattina";
import { rileggiGiorno } from "@/lib/gls/righeAperte";

/**
 * Quello che una persona scrive nel controllo di ogni mattina di GLS. Ogni azione rimanda la giornata riletta, che la pagina mostra
 * subito. Le righe di registro cominciano con «lavori.»: non cambiano i numeri del sito, quindi non buttano via i conti già fatti.
 */
type Esito = { ok: true; g: Giornata } | { ok: false; errore: string; /** la pagina è vecchia: va riletta */ rileggi?: true };
const GIORNO = /^\d{4}-\d{2}-\d{2}$/;
const buono = (d: unknown): d is string => typeof d === "string" && GIORNO.test(d) && !Number.isNaN(Date.parse(`${d}T12:00:00Z`)) && d < oggiRoma();
const NO: Esito = { ok: false, errore: "Non ho capito di quale giorno parli: ricarica la pagina." };
const CHIUSA: Esito = { ok: false, errore: "Questa giornata è chiusa: per cambiarla, prima riaprila." };

const Perche = z.object({
  causa: z.object({ id: z.enum(CAUSE.map((c) => c.id) as [string, ...string[]]), si: z.boolean() }), nota: z.string().trim().max(2000), azione: z.string().trim().max(2000),
  ticket: z.string().trim().max(120), senzaTicket: z.boolean(), tempo: z.number().int().min(0).max(999), risposta: z.string().trim().max(2000),
}).partial();
const LUCCHETTO = 918275;
/** Scrive solo i campi mandati, rileggendo dentro la transazione: due schermi aperti sullo stesso giorno non si cancellano a vicenda. */
async function scrivi(data: string, user: { id: string; name: string }, cosa: (g: Giornata) => Prisma.GlsGiornataUncheckedUpdateInput): Promise<Esito> {
  return db.$transaction(async (tx): Promise<Esito> => {
    await tx.$executeRaw`select pg_advisory_xact_lock(${LUCCHETTO})`;
    const g = await giornata(data, tx);
    if (g.chiusaIl) return CHIUSA;
    const x = { ...cosa(g), aggiornataDa: user.name };
    await tx.glsGiornata.upsert({ where: { data }, create: { data, ...x } as Prisma.GlsGiornataUncheckedCreateInput, update: x });
    return { ok: true, g: await giornata(data, tx) };
  });
}

export async function salvaPerche(data: string, input: z.infer<typeof Perche>): Promise<Esito> {
  const user = await requireSuperAdmin();
  if (!buono(data)) return NO;
  const x = Perche.safeParse(input);
  if (!x.success) return { ok: false, errore: "C'è un testo troppo lungo, o un numero che non va: accorcialo e riprova." };
  const { causa, ...campi } = x.data;
  const r = await scrivi(data, user, (g) => ({ ...campi, ...(causa ? { cause: causa.si ? [...new Set([...g.cause, causa.id])] : g.cause.filter((c) => c !== causa.id) } : {}) }));
  if (r.ok) await audit({ userId: user.id, action: "lavori.gls.mattina", entity: "GlsGiornata", entityId: data, meta: { cosa: Object.keys(x.data).join(", ") } });
  return r;
}
/** La spunta di un gruppo ricorda quante righe c'erano e da quale stampa: con una stampa nuova non vale più. */
export async function segnaFatto(data: string, gruppo: string, si: boolean, viste?: { quante: number; file: string | null }): Promise<Esito> {
  const user = await requireSuperAdmin();
  if (!buono(data) || gruppo === "tempo" || !GRUPPI_MATTINA.some((g) => g.id === gruppo)) return NO;
  const id = gruppo as Exclude<IdGruppo, "tempo">, s = si ? await situazione(data) : null;
  // la pagina può essere aperta da prima di una stampa nuova: non si spunta quello che nessuno ha visto
  if (s && (viste?.quante !== (s.aperte[id] ?? 0) || (viste?.file ?? null) !== stampaDi(s, id))) return { ok: false, errore: "È arrivata una stampa nuova: guarda le righe aggiornate e poi metti la spunta.", rileggi: true };
  const r = await scrivi(data, user, (g) => {
    const f = { ...g.fatti }; delete f[id];
    if (s) f[id] = { da: user.name, il: new Date().toISOString(), quante: s.aperte[id] ?? 0, file: stampaDi(s, id) };
    return { fatti: f as Prisma.InputJsonValue };
  });
  if (r.ok) await audit({ userId: user.id, action: "lavori.gls.mattina", entity: "GlsGiornata", entityId: data, meta: { gruppo, fatto: si === true } });
  return r;
}
/** Si chiude solo se non manca niente, rileggendo adesso: quello che la pagina aveva capito non conta. */
export async function chiudiGiornata(data: string): Promise<Esito> {
  const user = await requireSuperAdmin();
  if (!buono(data)) return NO;
  const r = await db.$transaction(async (tx): Promise<Esito> => {
    await tx.$executeRaw`select pg_advisory_xact_lock(${LUCCHETTO})`;
    // dopo il lucchetto: una stampa che stava entrando adesso è entrata, e si vede
    const [s, g] = await Promise.all([situazione(data), giornata(data, tx)]);
    if (g.chiusaIl) return { ok: true, g };
    const m = cosaManca(s, g);
    if (m.length) return { ok: false, errore: `Non si può ancora chiudere. ${m[0].testo}.` };
    const x = { chiusaDa: user.name, chiusaIl: new Date(), foto: { affidate: s.affidate, consegnate: s.consegnate }, aggiornataDa: user.name };
    await tx.glsGiornata.upsert({ where: { data }, create: { data, ...x }, update: x });
    return { ok: true, g: await giornata(data, tx) };
  }, { timeout: 25_000, maxWait: 20_000 });
  if (r.ok) await audit({ userId: user.id, action: "lavori.gls.mattina.chiusa", entity: "GlsGiornata", entityId: data, meta: { cause: r.g.cause.length, ticket: !!r.g.ticket } });
  return r;
}
export async function riapriGiornata(data: string): Promise<Esito> {
  const user = await requireSuperAdmin();
  if (!buono(data)) return NO;
  await db.glsGiornata.updateMany({ where: { data }, data: { chiusaIl: null, chiusaDa: null, foto: Prisma.DbNull, aggiornataDa: user.name } });
  await audit({ userId: user.id, action: "lavori.gls.mattina.riaperta", entity: "GlsGiornata", entityId: data });
  return { ok: true, g: await giornata(data) };
}
/** La giornata com'è adesso: chi torna con «Indietro» rivede la pagina di prima, e deve ritrovare quello che ha salvato. */
export async function leggiGiornata(data: string): Promise<Esito> {
  await requireSuperAdmin();
  return buono(data) ? { ok: true, g: await giornata(data) } : NO;
}
/** La stampa è in archivio ma le sue righe non si vedono: si rifanno dall'originale, senza ricaricare niente. */
export async function rileggiStampe(data: string): Promise<Esito> {
  await requireSuperAdmin();
  if (!buono(data)) return NO;
  await rileggiGiorno(data);
  return { ok: true, g: await giornata(data) };
}
