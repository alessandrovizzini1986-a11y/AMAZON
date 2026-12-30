import { requireSuperAdmin } from "@/lib/auth";
import { scaricaTariffa } from "@/lib/gls/scaricaTariffa";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Un file della pagina «Tariffa». Solo il titolare. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await requireSuperAdmin();
  return scaricaTariffa((await params).id, user.id);
}
