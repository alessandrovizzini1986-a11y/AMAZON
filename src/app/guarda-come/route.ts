import { NextResponse, type NextRequest } from "next/server";
import { comincia } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { CASA_PENALI } from "@/domain/gls/accessoPenali";

export const dynamic = "force-dynamic";

/** «Guarda come»: solo il titolare, solo da un pulsante del sito. Non serve e non si vede la password dell'altra persona. */
export async function POST(req: NextRequest) {
  const vai = (dove: string) => NextResponse.redirect(new URL(dove, req.url), 303);
  // un modulo del sito manda sempre la sua origine: senza, o con quella di un altro sito, non si comincia
  const qui = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  let host: string | null = null;
  try { host = new URL(req.headers.get("origin") ?? "").host; } catch { /* origine assente o scritta male */ }
  if (!host || host !== qui) return vai("/");
  const come = (await req.formData().catch(() => null))?.get("come"), g = typeof come === "string" ? await comincia(come) : null;
  if (!g) return vai("/");
  await audit({ userId: g.titolare, action: "lavori.guarda.come", entity: "User", entityId: g.come });
  return vai(CASA_PENALI);
}
export const GET = (req: NextRequest) => NextResponse.redirect(new URL("/", req.url));
