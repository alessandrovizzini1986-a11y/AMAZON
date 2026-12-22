import { NextRequest, NextResponse } from "next/server";
import { ricordaScadenzeOperations } from "@/lib/presenze/scadenzeOperations";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/**
 * Promemoria delle scadenze dei tracking agli operations (vercel.json, ogni giorno alle 6 e alle 7 UTC: partono solo quando
 * a Roma sono le 8, e solo nei giorni di promemoria: tre giorni prima di una scadenza e il giorno stesso).
 */
export async function GET(req: NextRequest) {
  const segreto = process.env.CRON_SECRET;
  if (segreto && req.headers.get("authorization") !== `Bearer ${segreto}`) return NextResponse.json({ errore: "non autorizzato" }, { status: 401 });
  const scadenze = await ricordaScadenzeOperations().catch(() => 0);
  return NextResponse.json({ scadenze });
}
