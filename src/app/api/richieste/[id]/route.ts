import { NextResponse } from "next/server";
import { requireSuperAdmin } from "@/lib/auth";
import { db } from "@/lib/db";

/** Scarica un allegato di una richiesta di modifica (solo il super admin). */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  await requireSuperAdmin();
  const { id } = await params;
  if (!/^[a-z0-9]{10,40}$/.test(id)) return new NextResponse("Richiesta non valida", { status: 400 });
  const a = await db.richiestaSviluppoAllegato.findUnique({ where: { id }, select: { nome: true, tipo: true, dati: true } });
  if (!a) return new NextResponse("Non trovato", { status: 404 });
  const tipo = ["application/pdf", "image/png", "image/jpeg", "image/webp", "image/gif", "text/plain"].includes(a.tipo) ? a.tipo : "application/octet-stream";
  return new NextResponse(new Uint8Array(a.dati), {
    headers: { "Content-Type": tipo, "Content-Disposition": `attachment; filename="${encodeURIComponent(a.nome)}"`, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" },
  });
}
