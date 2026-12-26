import { NextResponse, type NextRequest } from "next/server";
import { verifyCredentials, createSession } from "@/lib/auth";
import { audit } from "@/lib/audit";

/**
 * L'accesso, a un indirizzo che non cambia mai.
 *
 * Prima il pulsante «Accedi» era una "server action": il suo codice interno cambia a ogni pubblicazione del sito. Chi
 * aveva la pagina di accesso già aperta da prima (telefono, sito sulla schermata Home) premeva «Accedi» e il sito nuovo
 * non riconosceva più il pulsante: «Si è verificato un errore», senza poter entrare (titolare 18/12/2026, codice
 * E1812-L8JT: quattro pubblicazioni in un giorno). Un indirizzo fisso funziona anche da una pagina vecchia; dopo
 * l'accesso il browser apre il sito da capo, quindi con la versione nuova.
 *
 * Stessi passi di prima: credenziali, sessione, riga nel registro (auth.login).
 */
export async function POST(req: NextRequest) {
  // solo dalle pagine del sito: una richiesta partita da un altro sito non entra
  const origine = req.headers.get("origin");
  if (origine) {
    const qui = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
    let host: string | null = null;
    try { host = new URL(origine).host; } catch { /* origine scritta male */ }
    if (!host || host !== qui) return NextResponse.json({ ok: false, errore: "L'accesso non è riuscito: ricarica la pagina e riprova." }, { status: 403 });
  }
  const b = (await req.json().catch(() => null)) as { email?: unknown; password?: unknown } | null;
  const email = typeof b?.email === "string" ? b.email : "", password = typeof b?.password === "string" ? b.password : "";
  const user = email && password ? await verifyCredentials(email, password) : null;
  if (!user) return NextResponse.json({ ok: false, errore: "Email o password sbagliate. Se non ricordi la password, chiedine una nuova a chi ti ha dato l'accesso." }, { status: 401 });
  await createSession({
    id: user.id,
    email: user.email,
    name: `${user.firstName} ${user.lastName}`,
    role: user.role,
    stationId: user.stationId,
  });
  await audit({ userId: user.id, action: "auth.login", entity: "User", entityId: user.id });
  return NextResponse.json({ ok: true });
}
