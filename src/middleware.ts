import { NextRequest, NextResponse } from "next/server";
import { jwtVerify } from "jose";
import { fermaScritture } from "@/lib/guardaCome";

// Percorsi pubblici: pagina login + asset che devono restare raggiungibili
// SENZA sessione (favicon, icona PWA, immagine Open Graph, manifest) — browser,
// crawler di WhatsApp/LinkedIn e Android li richiedono senza alcun cookie.
const PUBLIC_PATHS = [
  "/login",
  "/icon.png",
  "/apple-icon.png",
  "/opengraph-image.png",
  "/manifest.webmanifest",
  "/icons/",
  "/robots.txt", // deve leggersi senza login: è lì che c'è scritto "non entrare"
  // scarico notturno della telematica: lo chiama Vercel senza sessione (vedi la route: fa solo uno scarico che manca)
  "/api/telematica/cron",
  "/api/telematica/sera",
  // promemoria del giro del portale Amazon (cron delle 14): manda solo un avviso, una volta al giorno
  "/api/portale/promemoria",
  // promemoria delle scadenze dei tracking agli operations (cron delle 8): manda solo avvisi, una volta per scadenza
  "/api/presenze/promemoria",
  // giro del portale dal telefono: il riquadro dentro la pagina di Amazon non ha il cookie di accesso. La pagina è un guscio
  // senza dati; le sue chiamate (…/rpc) entrano solo con il biglietto del giro (src/lib/portale-sync/biglietto.ts)
  "/giro-portale/telefono",
  // file del telefono per le notifiche: il browser lo scarica da sé, deve leggersi anche senza sessione
  "/notifiche-sw.js",
  // classifica del mini gioco di Natale sulla pagina di accesso: solo sigle di 3 lettere e punti (vedi la route)
  "/api/arcade",
  // widget del telefono: solo conteggi di furgoni per station, mai targhe, posizioni, persone o importi (vedi la route)
  "/api/widget/flotta",
  // connettore per Claude: lo chiama Claude, non un browser; entra solo chi ha il codice generato in Configurazione (vedi la route)
  "/api/mcp",
  // dove un client cerca le istruzioni di accesso: qui non ce ne sono, deve leggere «non trovato» e non la pagina di login
  "/.well-known/",
];

/** prosegue passando il percorso richiesto: serve a requireUser per bloccare le pagine nascoste a quell'utente */
function avanti(req: NextRequest) {
  const h = new Headers(req.headers);
  h.set("x-percorso", req.nextUrl.pathname);
  return NextResponse.next({ request: { headers: h } });
}

/**
 * Dove mandare chi non è entrato. La finestra del giro (aperta dal preferito o dall'app Android) dopo l'accesso deve
 * tornare al giro, non alla pagina iniziale: altrimenti il preferito va premuto di nuovo. Solo valori fissi, mai un indirizzo libero.
 */
function accesso(req: NextRequest): string {
  if (req.nextUrl.pathname === "/giro-q8") return req.nextUrl.searchParams.get("app") === "1" ? "/login?dopo=giro-q8-app" : "/login?dopo=giro-q8";
  if (req.nextUrl.pathname === "/giro-bettermile") return req.nextUrl.searchParams.get("app") === "1" ? "/login?dopo=giro-gls-app" : "/login?dopo=giro-gls";
  if (req.nextUrl.pathname !== "/giro-portale") return "/login";
  return req.nextUrl.searchParams.get("app") === "1" ? "/login?dopo=giro-app" : "/login?dopo=giro";
}

export async function middleware(req: NextRequest) {
  // modalità accesso libero per il pilot in solitaria — vedi src/lib/auth.ts
  // disattivata a livello di codice in produzione: non basta dimenticare di
  // togliere la variabile, l'app resta protetta comunque
  if (process.env.AUTH_BYPASS === "true" && process.env.NODE_ENV !== "production") return avanti(req);

  const { pathname } = req.nextUrl;
  if (
    PUBLIC_PATHS.some((p) => pathname.startsWith(p)) ||
    pathname.startsWith("/_next") ||
    pathname.startsWith("/favicon")
  ) {
    return NextResponse.next();
  }
  const token = req.cookies.get("fleet_session")?.value;
  if (!token) {
    return NextResponse.redirect(new URL(accesso(req), req.url));
  }
  try {
    const { payload } = await jwtVerify(token, new TextEncoder().encode(process.env.AUTH_SECRET));
    // il titolare che guarda il sito come un'altra persona non salva e non manda niente, da nessuna pagina
    return (await fermaScritture(req, typeof payload.id === "string" ? payload.id : undefined)) ?? avanti(req);
  } catch {
    const res = NextResponse.redirect(new URL(accesso(req), req.url));
    res.cookies.delete("fleet_session");
    return res;
  }
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|brand/|design|icon.png|apple-icon.png|opengraph-image.png|manifest.webmanifest|icons/).*)",
  ],
};
