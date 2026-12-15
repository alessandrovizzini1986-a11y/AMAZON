import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { cercaGlobale } from "@/lib/cerca";

export const dynamic = "force-dynamic";

/** Ricerca globale: station, targhe e (solo super admin) persone. Le pagine si cercano nel browser. */
export async function GET(req: Request) {
  const user = await requireUser();
  const q = (new URL(req.url).searchParams.get("q") ?? "").slice(0, 60);
  const risultati = await cercaGlobale(user, q).catch(() => []);
  return NextResponse.json({ risultati }, { headers: { "Cache-Control": "private, no-store" } });
}
