import { NextResponse } from "next/server";
import { flottaLive } from "@/lib/telematica/live";

export const dynamic = "force-dynamic";
export const maxDuration = 30;
const INTESTAZIONI = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" };

/**
 * Numeri per il widget del telefono. SENZA LOGIN (il widget non può tenere una password né un cookie), quindi dà solo
 * conteggi per station: furgoni in flotta, in officina, visti dal GPS, in movimento, senza segnale, e rotte Amazon dell'ultimo
 * giro del portale (quante per DS: niente forecast, tipi, codici o driver). Mai targhe, posizioni, autisti, persone o importi: un dato di quel tipo qui non si aggiunge. Legge e basta, e rilegge al massimo ogni 2 minuti.
 * Si spegne da Impostazioni con `widget.attivo` = false.
 */
export async function GET() {
  try {
    const dati = await flottaLive();
    return dati ? NextResponse.json(dati, { headers: INTESTAZIONI }) : NextResponse.json({ errore: "spento" }, { status: 404, headers: INTESTAZIONI });
  } catch { return NextResponse.json({ errore: "non disponibile" }, { status: 503, headers: INTESTAZIONI }); }
}
