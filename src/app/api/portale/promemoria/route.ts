import { NextRequest, NextResponse } from "next/server";
import { ricordaGiroPortale } from "@/lib/portale-sync/promemoria";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/** Promemoria del giro del portale Amazon (vercel.json, ogni giorno alle 12 e alle 13 UTC: parte solo quando a Roma è l'ora del giro). */
export async function GET(req: NextRequest) {
  const segreto = process.env.CRON_SECRET;
  if (segreto && req.headers.get("authorization") !== `Bearer ${segreto}`) return NextResponse.json({ errore: "non autorizzato" }, { status: 401 });
  const avvisati = await ricordaGiroPortale().catch(() => 0);
  return NextResponse.json({ avvisati });
}
