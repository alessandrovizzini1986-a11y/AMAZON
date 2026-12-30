import { redirect } from "next/navigation";
import { requireSuperAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import { siPuoGuardare, tornaA } from "@/domain/guardaCome";
import { Parti } from "./Parti";

export const dynamic = "force-dynamic";

/**
 * Collegamento diretto a «Guarda come» (titolare 30/12/2026: «dammi qua link diretto così vedo subito»): /guarda/<id>?dove=/pagina.
 * La pagina da sola non cambia niente: parte il solito modulo, che ricontrolla tutto (solo il titolare, solo dal sito, solo chi segue GLS).
 */
export default async function GuardaPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ dove?: string }> }) {
  await requireSuperAdmin();
  const [{ id }, { dove }] = await Promise.all([params, searchParams]);
  const u = await db.user.findUnique({ where: { id }, select: { firstName: true, lastName: true, role: true, active: true, superAdmin: true } });
  if (!u || !siPuoGuardare(u)) redirect("/users");
  const nome = `${u.firstName} ${u.lastName}`.trim();
  return (
    <div className="flex flex-col gap-5">
      <PageHeader title={`Guarda come ${nome}`} subtitle="Il sito si apre come lo vede questa persona. Non si salva niente." />
      <Parti id={id} nome={nome} dove={dove ? tornaA(dove) : ""} />
    </div>
  );
}
