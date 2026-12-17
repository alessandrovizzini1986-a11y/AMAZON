import { NextResponse } from "next/server";
import { datiTagli } from "@/lib/fatture/tagli";
import { fileTagli } from "@/lib/fatture/tagliExcel";
import { stationUtente, utenteCon } from "@/app/(app)/fatture-amazon/dati";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Excel dei tagli della mattina (rotte annullate in ritardo da Amazon, dalle fatture): `?anno=2026`, oppure `?anno=tutti`. */
export async function GET(req: Request) {
  const user = await utenteCon("fatturato.view");
  const chiesto = new URL(req.url).searchParams.get("anno");
  const anno = chiesto === "tutti" ? null : /^\d{4}$/.test(chiesto ?? "") ? Number(chiesto) : new Date().getUTCFullYear();
  const solo = await stationUtente(user);
  const d = await datiTagli(anno, solo);
  const buf = await fileTagli({ righe: d.righe, periodo: `${anno ?? "tutti gli anni"}${solo ? `, ${solo}` : ""}`, fino: d.fino, scaricatoIl: new Date().toISOString(), chi: user.name });
  return new NextResponse(buf as unknown as BodyInit, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="Tagli_della_mattina_${anno ?? "tutti"}${d.fino ? `_fino_al_${d.fino.slice(8, 10)}-${d.fino.slice(5, 7)}-${d.fino.slice(0, 4)}` : ""}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}
