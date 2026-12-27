import { NextResponse } from "next/server";
import { requireSuperAdmin } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { FileNonAperto, pacchettoPenali, righePenale } from "@/lib/gls/contestaPenali";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Il pacchetto per contestare le penali di GLS scelte: `?id=…&id=…&bolla=…&formato=zip|xlsx`, o le righe dei file di una sola
 * (`formato=righe`), da leggere in pagina. Solo il titolare; nel registro restano i conteggi. Un errore torna come frase da mostrare.
 */
export async function GET(req: Request) {
  const user = await requireSuperAdmin();
  const q = new URL(req.url).searchParams, f = q.get("formato"), oggi = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" });
  const frase = (errore: string, status: number) => NextResponse.json({ errore }, { status, headers: { "Cache-Control": "no-store" } });
  const sparite = () => frase("Queste penali non ci sono più: ricarica la pagina.", 404);
  try {
    if (f === "righe") { const testo = await righePenale(q.get("id") ?? "", oggi); return testo === null ? sparite() : NextResponse.json({ testo }, { headers: { "Cache-Control": "no-store" } }); }
    const formato = f === "xlsx" ? "xlsx" as const : "zip" as const, p = await pacchettoPenali(q.getAll("id").slice(0, 200), q.getAll("bolla").slice(0, 200), formato, oggi);
    if (!p) return sparite();
    await audit({ userId: user.id, action: "gls.penali.pacchetto", entity: "MandatoSanzione", meta: { quante: p.quante, formato } });
    return new NextResponse(Buffer.from(p.dati), { headers: { "Content-Type": p.tipo, "Content-Disposition": `attachment; filename="${p.nome}"`, "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("[penali GLS] pacchetto", e);
    return frase(e instanceof FileNonAperto ? e.message : "Il pacchetto non si è preparato: riprova tra poco.", 500);
  }
}
