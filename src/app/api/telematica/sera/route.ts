import { avvisaFameGattini } from "@/lib/telefoni/gattino";
import { NextResponse, type NextRequest } from "next/server";
import { scaricaGiorno } from "@/lib/telematica/scarico";
import { avvisaNotti, registraNotti } from "@/lib/telematica/notti";
import { ricordaPortaleAmazon } from "@/lib/costoPacco/promemoria";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Controllo delle 20 (indicazione del titolare, 9/12/2026): scarica la telematica della giornata in corso, cerca i furgoni
 * fermi a casa di un lavoratore e manda l'avviso (campanella e telefono). Il cron parte alle 18 e alle 19 UTC: lavora solo
 * quello che a Roma cade alle 20, così vale sia con l'ora solare sia con l'ora legale. Il giro della notte poi conferma o toglie.
 */
export async function GET(req: NextRequest) {
  const segreto = process.env.CRON_SECRET;
  if (segreto && req.headers.get("authorization") !== `Bearer ${segreto}`) return NextResponse.json({ errore: "non autorizzato" }, { status: 401 });
  const ora = Number(new Date().toLocaleString("en-GB", { timeZone: "Europe/Rome", hour: "2-digit", hour12: false }));
  if (ora !== 20 && req.nextUrl.searchParams.get("adesso") !== "1") return NextResponse.json({ saltato: `a Roma sono le ${ora}` });
  const oggi = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" });
  // promemoria settimanale dell'estrazione del portale Amazon (Costo per pacco): piccolo, non deve fermare il controllo
  await ricordaPortaleAmazon().catch(() => 0);
  // il gattino del censimento ha fame: avviso a chi lo ha, anche se non apre il sito
  await avvisaFameGattini().catch(() => 0);
  // forecast trascinati nel pomeriggio e mai salvati: non si aspetta il promemoria delle 14 del giorno dopo
  await import("@/lib/forecast/nonSalvati").then((m) => m.ricordaForecastNonSalvati()).catch(() => 0);
  try {
    const e = await scaricaGiorno(oggi);
    const trovate = await registraNotti(oggi);
    const avvisate = await avvisaNotti(oggi, "sera");
    return NextResponse.json({ giorno: oggi, mezzi: e.mezzi, errori: e.errori, trovate, avvisate });
  } catch { return NextResponse.json({ errore: "controllo delle 20 non riuscito" }, { status: 500 }); }
}
