import { NextResponse } from "next/server";
import { requireSuperAdmin } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { corpoTariffa, fileTariffa } from "@/lib/gls/tariffa";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Un file della pagina «Tariffa», identico a com'era. Solo il titolare; ogni scarico resta nel registro. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await requireSuperAdmin();
  const f = await fileTariffa((await params).id);
  if (!f) return NextResponse.json({ errore: "File non trovato" }, { status: 404 });
  await audit({ userId: user.id, action: "gls.tariffa.scaricato", entity: "TariffaFile", entityId: f.id, meta: { file: f.nome } });
  const semplice = f.nome.replace(/[^\w .\-()]/g, "_");
  return new NextResponse(corpoTariffa(f.id, f._count.parti), { headers: { "Content-Type": "application/octet-stream", "Content-Length": String(f.dimensione), "Content-Disposition": `attachment; filename="${semplice}"; filename*=UTF-8''${encodeURIComponent(f.nome)}`, "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
}
