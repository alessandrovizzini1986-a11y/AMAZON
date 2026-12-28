import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";

/** Un allegato di una propria richiesta di modifica: lo riscarica solo chi l'ha mandato (il titolare usa /api/richieste). */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  if (!/^[a-z0-9]{10,40}$/.test(id)) return new NextResponse("Richiesta non valida", { status: 400 });
  const a = await db.richiestaSviluppoAllegato.findFirst({ where: { id, richiesta: { creatoDaId: user.id } }, select: { nome: true, tipo: true, dati: true } });
  if (!a) return new NextResponse("Non trovato", { status: 404 });
  const tipo = ["application/pdf", "image/png", "image/jpeg", "image/webp", "image/gif", "text/plain"].includes(a.tipo) ? a.tipo : "application/octet-stream";
  return new NextResponse(new Uint8Array(a.dati), {
    headers: { "Content-Type": tipo, "Content-Disposition": `attachment; filename="${encodeURIComponent(a.nome)}"`, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" },
  });
}
