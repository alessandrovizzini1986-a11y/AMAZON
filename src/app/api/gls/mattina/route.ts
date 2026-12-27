import { NextResponse } from "next/server";
import { requireSuperAdmin } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { isMese } from "@/lib/mesi";
import { oggiRoma } from "@/lib/portale-sync/server";
import { fileMattina } from "@/lib/gls/mattinaExcel";
import { datiExcelMattina } from "@/lib/gls/mattinaExcelDati";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** L'Excel del controllo di ogni mattina di GLS, un mese per file: `?mese=AAAA-MM`. Solo il titolare; nel registro restano mese e conteggi. */
export async function GET(req: Request) {
  const user = await requireSuperAdmin();
  const mese = new URL(req.url).searchParams.get("mese") ?? "", testo = (t: string, status: number) => new NextResponse(t, { status, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
  if (!isMese(mese)) return testo("Non ho capito di quale mese parli: torna alla pagina e riprova.", 400);
  try {
    const d = await datiExcelMattina(mese, oggiRoma());
    if (!d) return testo("Di questo mese non ci sono ancora i dati di GLS.", 404);
    const dati = await fileMattina(d);
    await audit({ userId: user.id, action: "lavori.gls.mattina.excel", entity: "GlsGiornata", entityId: mese, meta: { giorni: d.giorni.length, righe: d.righe.length } });
    return new NextResponse(Buffer.from(dati), { headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Content-Disposition": `attachment; filename="GLS_controllo_${mese}.xlsx"`, "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("[mattina GLS] excel", e);
    return testo("L'Excel non si è preparato: riprova tra poco.", 500);
  }
}
