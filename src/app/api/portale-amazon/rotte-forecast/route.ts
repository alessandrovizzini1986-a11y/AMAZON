import { NextResponse } from "next/server";
import { fileRotteForecast } from "@/lib/portale-sync/rotteExcel";
import { oggiRoma, requireGiro, rotteForecastSettimana } from "@/lib/portale-sync/server";

export const dynamic = "force-dynamic";

/** Excel di «Rotte contro forecast»: recap, giorno per giorno e grafico della settimana, gli stessi numeri della pagina «Rotte fatte» (`?settimana=AAAA-Wnn` per una settimana passata). */
export async function GET(req: Request) {
  const user = await requireGiro();
  const rf = await rotteForecastSettimana(oggiRoma(), new URL(req.url).searchParams.get("settimana") ?? undefined);
  const buf = await fileRotteForecast({ ...rf, scaricatoIl: new Date().toISOString(), chi: user.name });
  const fino = rf.totale.giorni.at(-1);
  return new NextResponse(buf as unknown as BodyInit, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="Rotte_contro_forecast_${rf.settimana}${fino ? `_fino_al_${fino.slice(8, 10)}-${fino.slice(5, 7)}` : ""}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}
