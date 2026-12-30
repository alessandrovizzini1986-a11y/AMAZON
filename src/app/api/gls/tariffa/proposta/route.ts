import { NextResponse } from "next/server";
import { requireProposta } from "@/lib/auth";
import { propostaInUso } from "@/lib/gls/tariffa";
import { scaricaTariffa } from "@/lib/gls/scaricaTariffa";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** L'Excel della proposta in uso, e solo quello: chi apre la sola proposta non sceglie il file. Ogni scarico resta nel registro. */
export async function GET() {
  const user = await requireProposta(), x = await propostaInUso();
  return x ? scaricaTariffa(x.fileId, user.id) : NextResponse.json({ errore: "File non trovato" }, { status: 404 });
}
