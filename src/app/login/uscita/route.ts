import { NextResponse, type NextRequest } from "next/server";
import { getSession, sessioneTolta, togliSessione } from "@/lib/auth";

export const dynamic = "force-dynamic";

/**
 * Ci arriva chi era dentro e non ha più l'accesso (`requireUser`): il cookie si cancella qui, perché una pagina non può farlo.
 * Chi l'accesso ce l'ha torna al sito: un collegamento a questo indirizzo non fa uscire nessuno.
 */
export async function GET(req: NextRequest) {
  const s = await getSession();
  if (!s) return NextResponse.redirect(new URL("/login", req.url));
  if (!(await sessioneTolta(s))) return NextResponse.redirect(new URL("/", req.url));
  await togliSessione();
  return NextResponse.redirect(new URL("/login", req.url));
}
