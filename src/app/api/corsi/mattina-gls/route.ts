import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { fileMattina } from "@/lib/gls/mattinaExcel";
import { datiExcelProva } from "@/lib/gls/mattinaExcelProva";

export const dynamic = "force-dynamic";

/** L'Excel di prova del controllo di ogni mattina: solo dati inventati, per l'ufficio. */
export async function GET() {
  const user = await requireUser();
  if (!can(user, "costi.view") && !can(user, "gls.penali")) return new NextResponse("Questa pagina non è aperta per te.", { status: 403, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  try {
    return new NextResponse(Buffer.from(await fileMattina(datiExcelProva(new Date().toISOString()))), { headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Content-Disposition": 'attachment; filename="GLS_controllo_PROVA.xlsx"', "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("[prova mattina GLS] excel", e);
    return new NextResponse("L'Excel non si è preparato: riprova tra poco.", { status: 500, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  }
}
