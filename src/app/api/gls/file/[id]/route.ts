import { NextResponse } from "next/server";
import { requireSuperAdmin } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { originaleGls } from "@/lib/gls/file";

export const dynamic = "force-dynamic";

/**
 * L'originale di un file GLS dall'archivio, così com'era. Solo il titolare: le stampe di consegne e ritiri hanno nomi e
 * indirizzi dei destinatari. Ogni scarico resta nel registro.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await requireSuperAdmin();
  const { id } = await params;
  const o = await originaleGls(id);
  if (!o) return NextResponse.json({ errore: "File non trovato" }, { status: 404 });
  await audit({ userId: user.id, action: "gls.file.scaricato", entity: "GlsFile", entityId: id });
  const nome = o.nome.replace(/[^\w .\-()]/g, "_");
  return new NextResponse(Buffer.from(o.bytes), { headers: { "Content-Type": "application/octet-stream", "Content-Disposition": `attachment; filename="${nome}"`, "Cache-Control": "no-store" } });
}
