import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { getConfigStringArray } from "@/lib/config";
import { puoAprire } from "@/components/navModel";
import { vedeFile } from "@/domain/archivio/condivisi";

/** Una parte (compressa) di un file dell'archivio condiviso, solo per chi può vederlo. */
export async function GET(_req: Request, { params }: { params: Promise<{ hash: string; n: string }> }) {
  const user = await requireUser();
  const { hash, n } = await params;
  const num = Number(n);
  if (!/^[0-9a-f]{64}$/.test(hash) || !Number.isInteger(num) || num < 0 || num > 99) return new NextResponse("Richiesta non valida", { status: 400 });
  const f = await db.fileCondiviso.findFirst({ where: { hash, completo: true, scadeIl: { gt: new Date() } }, select: { riservato: true, pagina: true, caricatoDaId: true } });
  const ids = await getConfigStringArray("archivio.riservati.utenti").catch(() => [] as string[]);
  if (!f || !vedeFile(user, f, ids, puoAprire)) return new NextResponse("Non trovato", { status: 404 });
  const p = await db.fileCondivisoParte.findUnique({ where: { hash_n: { hash, n: num } }, select: { dati: true } });
  if (!p) return new NextResponse("Non trovato", { status: 404 });
  return new NextResponse(new Uint8Array(p.dati), { headers: { "Content-Type": "application/octet-stream", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
}
