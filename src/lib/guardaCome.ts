import { SignJWT, jwtVerify } from "jose";
import { NextResponse, type NextRequest } from "next/server";
import { COOKIE_GUARDA, ORE_GUARDA, SOLO_GUARDARE, siFerma } from "@/domain/guardaCome";

/**
 * «Guarda come» (titolare 28/12/2026): il titolare vede il sito come una persona che segue GLS, senza la sua password e senza poter
 * salvare niente. Un cookie firmato con una chiave sua dice chi guarda e come chi; vale solo insieme all'accesso del titolare.
 * Qui le parti che girano anche nel middleware: niente database.
 */
function chiave() {
  const s = process.env.AUTH_SECRET;
  if (!s) throw new Error("AUTH_SECRET non configurato (vedi .env.example)");
  return new TextEncoder().encode(`${s}:guarda-come`);
}
export const creaGuarda = (titolare: string, come: string): Promise<string> =>
  new SignJWT({ come }).setProtectedHeader({ alg: "HS256" }).setSubject(titolare).setAudience("guarda-come").setIssuedAt().setExpirationTime(`${ORE_GUARDA}h`).sign(chiave());

/** Come chi sta guardando l'utente entrato con questo accesso, o null. Il cookie di un altro accesso non vale. */
export async function leggiGuarda(token: string | undefined, entrato: string | null | undefined): Promise<string | null> {
  if (!token || !entrato) return null;
  try {
    const { payload } = await jwtVerify(token, chiave(), { audience: "guarda-come", algorithms: ["HS256"] });
    return payload.sub === entrato && typeof payload.come === "string" && payload.come ? payload.come : null;
  } catch { return null; }
}

/** Il blocco vero della sola lettura: finché si guarda come un altro, passa solo chi legge. Null = si può proseguire. */
export async function fermaScritture(req: NextRequest, entrato: string | undefined): Promise<NextResponse | null> {
  if (!siFerma(req.method, req.nextUrl.pathname)) return null;
  if (!(await leggiGuarda(req.cookies.get(COOKIE_GUARDA)?.value, entrato))) return null;
  // «text/plain» da solo: è il formato con cui Next fa arrivare la frase alla pagina che ha chiamato
  return new NextResponse(SOLO_GUARDARE, { status: 403, headers: { "Content-Type": "text/plain", "Cache-Control": "no-store" } });
}
