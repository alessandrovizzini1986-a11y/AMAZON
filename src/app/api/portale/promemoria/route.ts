import { NextRequest, NextResponse } from "next/server";
import { ricordaGiroPortale } from "@/lib/portale-sync/promemoria";
import { sollecitaPresenze } from "@/lib/presenze/solleciti";
import { ricordaRipassi } from "@/lib/corsi/ripassi";
import { ricordaForecastNonSalvati } from "@/lib/forecast/nonSalvati";
import { ricordaStimaMezzi } from "@/lib/flotta/promemoriaStima";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/** Promemoria del giro del portale Amazon e solleciti del tracking delle presenze (vercel.json, ogni giorno alle 12 e alle 13 UTC: partono solo quando a Roma è l'ora del giro). */
export async function GET(req: NextRequest) {
  const segreto = process.env.CRON_SECRET;
  if (segreto && req.headers.get("authorization") !== `Bearer ${segreto}`) return NextResponse.json({ errore: "non autorizzato" }, { status: 401 });
  const avvisati = await ricordaGiroPortale().catch(() => 0);
  // solleciti a gradini del tracking delle presenze: stessa ora, mai di notte
  const presenze = await sollecitaPresenze().catch(() => 0);
  // ripassi a distanza del giro sicuro: ognuno una volta sola, a quest'ora e mai di notte
  const ripassi = await ricordaRipassi().catch(() => 0);
  // forecast trascinati e rimasti all'anteprima: a chi li ha trascinati e ai super admin, una volta sola per file
  const forecast = await ricordaForecastNonSalvati().catch(() => 0);
  // stima costi dei mezzi: una volta al mese, il lunedì dell'ultima settimana
  const stimaMezzi = await ricordaStimaMezzi().catch(() => 0);
  return NextResponse.json({ avvisati, presenze, ripassi, forecast, stimaMezzi });
}
