import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { audit } from "@/lib/audit";
import { fileCensimentoSim } from "@/lib/telefoni/fileCensimento";

export const dynamic = "force-dynamic";

/** Il file unico del censimento SIM, sempre con i numeri di oggi (non si conserva da nessuna parte). */
export async function GET() {
  const user = await requireUser();
  if (!can(user, "telefoni.view")) return new NextResponse("Permesso negato", { status: 403 });
  const buf = await fileCensimentoSim();
  await audit({ userId: user.id, action: "telefoni.censimento.file", entity: "SimCensimento" });
  return new NextResponse(new Uint8Array(buf), { headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Content-Disposition": `attachment; filename="Censimento_SIM.xlsx"`, "Cache-Control": "no-store" } });
}
