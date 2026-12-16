import { NextResponse } from "next/server";
import { costruisciExcel } from "@/lib/incentivi-peak";
import { xlsxPerExcel } from "@/lib/incentivi-peak/xlsx";
import { inputExcel } from "@/lib/incentivi/peak";
import { oggiRoma, requireGiro } from "@/lib/portale-sync/server";

export const dynamic = "force-dynamic";

/** Excel degli incentivi Peak con le formule vive (libreria del kit): stessi dati della pagina, generato a richiesta. */
export async function GET() {
  const user = await requireGiro();
  const oggi = oggiRoma();
  const wb = await costruisciExcel(await inputExcel(oggi, user.name));
  const buf = await xlsxPerExcel(wb);
  return new NextResponse(buf as unknown as BodyInit, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="Incentivi_Peak_2026_${oggi}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}
