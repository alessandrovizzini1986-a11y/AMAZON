import { NextResponse, type NextRequest } from "next/server";
import { smettiDiGuardare } from "@/lib/auth";
import { tornaA } from "@/domain/guardaCome";

export const dynamic = "force-dynamic";

/** Si torna al proprio accesso, sulla stessa pagina se si può. Toglie solo il «guarda come»: aprirla per sbaglio non fa danni. */
export async function GET(req: NextRequest) {
  await smettiDiGuardare();
  return NextResponse.redirect(new URL(tornaA(req.nextUrl.searchParams.get("da")), req.url));
}
