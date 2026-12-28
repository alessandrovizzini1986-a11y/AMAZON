import { NextResponse } from "next/server";
import { requirePenaliGls } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { oggiRoma } from "@/lib/portale-sync/server";
import { SETTIMANE_SCELTE } from "@/domain/gls/autistiKpi";
import { fileCruscotto } from "@/lib/gls/cruscottoExcel";
import { datiExcelCruscotto } from "@/lib/gls/cruscottoExcelDati";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** L'Excel del cruscotto GLS, con le formule: `?sett=4|8|13`. Lo stesso file per tutti quelli che aprono la pagina: niente costi, niente telematica. */
export async function GET(req: Request) {
  const user = await requirePenaliGls();
  const chiesto = new URL(req.url).searchParams.get("sett"), sett = SETTIMANE_SCELTE.find((x) => String(x) === chiesto) ?? 4, testo = (t: string, status: number) => new NextResponse(t, { status, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
  try {
    const d = await datiExcelCruscotto(oggiRoma(), sett);
    if (!d) return testo("Non c'è ancora nessun mandato di GLS: l'Excel non si può preparare.", 404);
    const dati = await fileCruscotto(d);
    await audit({ userId: user.id, action: "lavori.gls.cruscotto.excel", entity: "GlsCruscotto", entityId: `${d.dal}_${d.al}`, meta: { settimane: sett, autisti: d.autisti.length, giornate: d.giornate.length } });
    return new NextResponse(Buffer.from(dati), { headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Content-Disposition": `attachment; filename="GLS_cruscotto_${d.dal}_${d.al}.xlsx"`, "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("[cruscotto GLS] excel", e);
    return testo("L'Excel non si è preparato: riprova tra poco.", 500);
  }
}
