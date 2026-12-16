import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { audit } from "@/lib/audit";
import { DS_FATTURATO } from "@/domain/fatture/fatturato";
import { csvAmazonMese } from "@/lib/presenze/csvAmazon";

export const dynamic = "force-dynamic";

/**
 * CSV Amazon «Addetti alla consegna» di un mese, intero o fino a dove è arrivato il giro del portale (titolare 16/12/2026).
 * Stesso formato del file di Amazon; generato al momento dai dati del giro, per chi apre le Presenze.
 */
export async function GET(req: Request) {
  const user = await requireUser();
  if (!can(user, "presenze.view")) return NextResponse.json({ errore: "Permesso negato" }, { status: 403 });
  const sp = new URL(req.url).searchParams;
  const mese = sp.get("mese") ?? "", station = sp.get("station");
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(mese)) return NextResponse.json({ errore: "Mese non valido (atteso AAAA-MM)" }, { status: 400 });
  if (station && !DS_FATTURATO.includes(station)) return NextResponse.json({ errore: "Station non valida" }, { status: 400 });
  const { nome, testo, righe } = await csvAmazonMese(mese, station);
  if (!righe) return NextResponse.json({ errore: `Per ${mese}${station ? ` ${station}` : ""} il giro del portale non ha ancora pacchi per driver` }, { status: 404 });
  await audit({ userId: user.id, action: "presenze.csvAmazon", entity: "VolumeDriverGiorno", entityId: mese, meta: { mese, station: station ?? "tutte", righe, file: nome } });
  return new NextResponse(testo, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${nome}"`, "Cache-Control": "no-store" } });
}
