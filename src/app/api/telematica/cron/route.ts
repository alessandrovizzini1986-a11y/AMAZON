import { avvisaFameGattini } from "@/lib/telefoni/gattino";
import { registraCasi } from "@/lib/casi";
import { fotografaOggi } from "@/lib/inizio";
import { NextRequest, NextResponse } from "next/server";
import { scaricoNotturno } from "@/lib/telematica/scarico";
import { inviaPromemoriaForecast } from "@/lib/forecast/promemoria";
import { inviaAvvisoRolExf } from "@/lib/personale/rolExf";
import { avvisaScadenzeMezzi } from "@/lib/flotta/scadenze";
import { ricordaCensimentoSim } from "@/lib/telefoni/censimentoSim";
import { avvisaNotti, puliziaCase, registraNotti } from "@/lib/telematica/notti";
import { registraSosteRecenti } from "@/lib/telematica/soste";
import { registraEsagoniRecenti } from "@/lib/gls/mappaZone";
import { giornoRoma } from "@/domain/telematica";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Chiamata automatica della notte (vercel.json). Non richiede login: per questo fa una cosa sola e innocua,
 * scaricare un giorno che manca tra gli ultimi tre; se non manca niente non fa nulla. Se è impostata CRON_SECRET la pretende.
 * Il venerdì manda anche il promemoria dei forecast (una volta per settimana, solo se i file non sono già sul sito).
 */
export async function GET(req: NextRequest) {
  const segreto = process.env.CRON_SECRET;
  if (segreto && req.headers.get("authorization") !== `Bearer ${segreto}`) return NextResponse.json({ errore: "non autorizzato" }, { status: 401 });
  // promemoria del venerdì (forecast): un'operazione piccola e ripetibile, che non deve fermare lo scarico
  await inviaPromemoriaForecast().catch(() => 0);
  // da dicembre a marzo, una volta al mese: ROL ed ex festività ancora da far godere
  await inviaAvvisoRolExf().catch(() => 0);
  // bollo, revisione e assicurazione dei mezzi: avviso 30, 14, 7 e 1 giorno prima e alla scadenza
  await avvisaScadenzeMezzi().catch(() => 0);
  // ogni 6 mesi (14 dicembre e 14 giugno): si rifà il censimento delle SIM, avviso al titolare e a Sara
  await ricordaCensimentoSim().catch(() => 0);
  // il gattino del censimento ha fame: avviso a chi lo ha, anche se non apre il sito
  await avvisaFameGattini().catch(() => 0);
  // controlli: i casi comparsi da ieri si registrano e, per quelli gravi, parte un avviso (una volta sola per caso)
  // una volta sola a notte: il secondo giro (2:45 UTC) serve solo a riprovare lo scarico della telematica.
  // ?casi=1 la forza a mano.
  if (new Date().getUTCMinutes() < 30 || req.nextUrl.searchParams.get("casi") === "1") await registraCasi().catch(() => null);
  // la foto del giorno (furgoni e persone per station): serve ai confronti di «Come va» con la settimana e l'anno prima.
  // Si scatta anche quando qualcuno apre la pagina; qui copre i giorni in cui non entra nessuno.
  if (new Date().getUTCMinutes() < 30) await fotografaOggi().catch(() => 0);
  try {
    const e = await scaricoNotturno();
    // furgoni la notte a casa di un lavoratore: storico del giorno appena scaricato e, se è definitivo, avviso del mattino
    if (!("fatto" in e)) {
      await registraNotti(e.giorno).catch(() => 0);
      if ((await db.telematicaScarico.findUnique({ where: { giorno: e.giorno } }))?.definitivo) await avvisaNotti(e.giorno).catch(() => 0);
    }
    // soste durante il giro degli ultimi 7 giorni (il log che dice chi guidava arriva dopo). Una volta sola a notte, nel secondo
    // giro (2:45 UTC), quando lo scarico è già fatto: nel primo si rischierebbe il tempo massimo. ?soste=1 le forza a mano.
    if (new Date().getUTCMinutes() >= 30 || req.nextUrl.searchParams.get("soste") === "1") { await registraSosteRecenti(giornoRoma(new Date())).catch(() => 0); await registraEsagoniRecenti().catch(() => 0); } // poi la mappa delle zone di GLS
    await puliziaCase().catch(() => undefined);
    return NextResponse.json("fatto" in e ? { fatto: false } : { giorno: e.giorno, mezzi: e.mezzi, errori: e.errori });
  } catch { return NextResponse.json({ errore: "scarico non riuscito" }, { status: 500 }); }
}
