import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import type { SessionUser } from "@/lib/auth";
import { leggiBiglietto, utenteGiroTelefono } from "@/lib/portale-sync/biglietto";
import { eAzioneTelefono, type AzioneTelefono } from "@/lib/portale-sync/azioniTelefono";
import { puoGiro } from "@/lib/portale-sync/server";
import { chiudiGiro, fattureDaPrendere, importaHarmony, pianoGiro, pianoHarmony, registraFattureGiro, registraHarmonyGiro, salvaLottoGiro } from "@/app/(app)/portale-amazon/actions";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const AZIONI: Record<AzioneTelefono, (...a: any[]) => Promise<unknown>> = { pianoGiro, salvaLottoGiro, chiudiGiro, fattureDaPrendere, registraFattureGiro, pianoHarmony, importaHarmony, registraHarmonyGiro };

const no = (status: number, errore: string) => NextResponse.json({ ok: false, errore }, { status });

/**
 * Le chiamate del giro fatto dal telefono (titolare 19/12/2026). Il riquadro del sito dentro la pagina di Amazon non ha il
 * cookie di accesso: si presenta con il biglietto (src/lib/portale-sync/biglietto.ts). Qui passano solo le azioni del giro,
 * le stesse che la finestra del giro chiama dal computer, con gli stessi controlli: chi può fare il giro e nient'altro.
 */
export async function POST(req: NextRequest) {
  // solo dal riquadro del sito: una richiesta partita da un altro sito non entra
  const origine = req.headers.get("origin");
  const qui = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  let host: string | null = null;
  try { host = origine ? new URL(origine).host : null; } catch { /* origine scritta male */ }
  if (!host || host !== qui) return no(403, "Richiesta non valida");

  const m = /^Bearer (.+)$/.exec(req.headers.get("authorization") ?? "");
  const id = m ? await leggiBiglietto(m[1]) : null;
  if (!id) return no(401, "Biglietto scaduto o non valido");
  const u = await db.user.findUnique({ where: { id }, select: { id: true, email: true, firstName: true, lastName: true, role: true, stationId: true, active: true, superAdmin: true } });
  if (!u || !u.active) return no(401, "Utente non attivo");
  const user: SessionUser = { id: u.id, email: u.email, name: `${u.firstName} ${u.lastName}`, role: u.role, stationId: u.stationId, superAdmin: u.superAdmin, nascosti: [], fuoriMenu: [] };
  if (!(await puoGiro(user))) return no(403, "Con la tua utenza non si può fare il giro del portale: chiedi al titolare.");

  const b = (await req.json().catch(() => null)) as { azione?: unknown; argomenti?: unknown } | null;
  if (!b || !eAzioneTelefono(b.azione) || !Array.isArray(b.argomenti) || b.argomenti.length > 3) return no(400, "Chiamata non valida");
  try {
    const risultato = await utenteGiroTelefono.run(user, () => AZIONI[b.azione as AzioneTelefono](...(b.argomenti as unknown[])));
    return NextResponse.json({ ok: true, risultato: risultato ?? null });
  } catch (e) {
    return no(500, e instanceof Error ? e.message.slice(0, 300) : "errore");
  }
}
