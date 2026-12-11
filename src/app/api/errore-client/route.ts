import { NextResponse, type NextRequest } from "next/server";
import { getSession } from "@/lib/auth";
import { audit } from "@/lib/audit";

/**
 * Errori del browser (pagina "Si è verificato un errore", gattino che si rompe): finiscono nel registro delle azioni
 * (AuditLog, action "errore.client") con messaggio, prime righe dello stack, pagina e browser. Il sito in produzione
 * nasconde i messaggi: così si leggono dal database. Solo per chi ha fatto l'accesso; testo tagliato.
 */
export async function POST(req: NextRequest) {
  const s = await getSession();
  if (!s) return NextResponse.json({ ok: false }, { status: 401 });
  const b = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const t = (v: unknown, n: number) => (typeof v === "string" ? v.slice(0, n) : null);
  await audit({
    userId: s.id, action: "errore.client", entity: "Pagina",
    meta: { dove: t(b?.dove, 40), messaggio: t(b?.messaggio, 500), stack: t(b?.stack, 1500), url: t(b?.url, 300), browser: t(req.headers.get("user-agent"), 300), digest: t(b?.digest, 60) },
  }).catch(() => null);
  return NextResponse.json({ ok: true });
}
