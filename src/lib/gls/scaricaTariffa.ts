import "server-only";
import { NextResponse } from "next/server";
import { audit } from "@/lib/audit";
import { corpoTariffa, fileTariffa } from "./tariffa";

/** Un file della pagina «Tariffa», identico a com'era. Chi chiama ha già controllato chi è; ogni scarico resta nel registro. */
export async function scaricaTariffa(id: string, userId: string): Promise<NextResponse> {
  const f = await fileTariffa(id);
  if (!f) return NextResponse.json({ errore: "File non trovato" }, { status: 404 });
  await audit({ userId, action: "gls.tariffa.scaricato", entity: "TariffaFile", entityId: f.id, meta: { file: f.nome } });
  const semplice = f.nome.replace(/[^\w .\-()]/g, "_");
  return new NextResponse(corpoTariffa(f.id, f._count.parti), { headers: { "Content-Type": "application/octet-stream", "Content-Length": String(f.dimensione), "Content-Disposition": `attachment; filename="${semplice}"; filename*=UTF-8''${encodeURIComponent(f.nome)}`, "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
}
