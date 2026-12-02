import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { db } from "@/lib/db";

/** Una parte (compressa) di un file Presenze condiviso. La scarica il browser e la rimette nel suo archivio. */
export async function GET(_req: Request, { params }: { params: Promise<{ hash: string; n: string }> }) {
  const user = await requireUser();
  if (!can(user, "presenze.view") && !can(user, "costi.run")) return new NextResponse("Permesso negato", { status: 403 });
  const { hash, n } = await params;
  const num = Number(n);
  if (!/^[0-9a-f]{64}$/.test(hash) || !Number.isInteger(num) || num < 0 || num > 99) return new NextResponse("Richiesta non valida", { status: 400 });
  const p = await db.presenzeFileParte.findFirst({
    where: { hash, n: num, file: { completo: true, eliminatoIl: null, scadeIl: { gt: new Date() } } },
    select: { dati: true },
  });
  if (!p) return new NextResponse("Non trovato", { status: 404 });
  return new NextResponse(new Uint8Array(p.dati), {
    headers: { "Content-Type": "application/octet-stream", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" },
  });
}
