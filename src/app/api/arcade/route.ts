import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { entraInClassifica, punteggioCredibile, siglaPulita, siglaValida } from "@/domain/arcade";
import { classifica, leggiGettone, nuovoGettone, salva } from "@/lib/arcade";

export const dynamic = "force-dynamic";
const NIENTE_CACHE = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" };

/**
 * Classifica arcade del mini gioco di Natale. Pubblica (la pagina di accesso non ha login), quindi fa poco e controlla tutto:
 * solo sigle di 3 lettere e punti, nessun dato personale, gettone firmato per partita, limite di salvataggi al minuto.
 * GET → classifica della stagione (con ?inizio=1 anche il gettone della partita che parte). POST → salva una sigla.
 */
export async function GET(req: NextRequest) {
  const top = await classifica().catch(() => []);
  const inizio = req.nextUrl.searchParams.get("inizio") === "1";
  return NextResponse.json({ top, ...(inizio ? { gettone: nuovoGettone() } : {}) }, { headers: NIENTE_CACHE });
}

const Corpo = z.object({
  sigla: z.string().max(8), punti: z.number().int(), pacchi: z.number().int().min(0), consegne: z.number().int().min(0), multe: z.number().int().min(0), livello: z.number().int().min(1).max(99), dcr: z.number().min(0).max(100), gettone: z.string().max(64),
});

export async function POST(req: NextRequest) {
  const x = Corpo.safeParse(await req.json().catch(() => null));
  if (!x.success) return NextResponse.json({ errore: "dati non validi" }, { status: 400, headers: NIENTE_CACHE });
  const sigla = siglaPulita(x.data.sigla);
  if (!siglaValida(sigla)) return NextResponse.json({ errore: "sigla non valida" }, { status: 400, headers: NIENTE_CACHE });
  const partenza = leggiGettone(x.data.gettone);
  if (partenza === null) return NextResponse.json({ errore: "partita non riconosciuta" }, { status: 400, headers: NIENTE_CACHE });
  const no = punteggioCredibile({ ...x.data, trascorsiMs: Date.now() - partenza });
  if (no) return NextResponse.json({ errore: no }, { status: 400, headers: NIENTE_CACHE });
  if (!entraInClassifica(await classifica(), x.data.punti)) return NextResponse.json({ errore: "non entra in classifica" }, { status: 409, headers: NIENTE_CACHE });
  const r = await salva({ ...x.data, sigla });
  return NextResponse.json(r, { status: "errore" in r ? 429 : 200, headers: NIENTE_CACHE });
}
