import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import { SchedeStrumenti } from "../SchedeStrumenti";
import { PORTALE_GLS, URL_GLS, sedeDaNota } from "./accesso";
import { SpedizioniClient } from "./SpedizioniClient";
import { storicoBollettini } from "./actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Spedire un pacco con GLS — FleetDSP" };

export default async function SpedizioniGlsPage() {
  const user = await requireUser();
  if (!can(user, "spedizioni.view")) redirect("/");
  const [p, storico] = await Promise.all([db.portaleCredenziale.findUnique({ where: { portale: PORTALE_GLS } }), storicoBollettini().catch(() => null)]);
  return (
    <div className="flex flex-col gap-5">
      <SchedeStrumenti />
      <PageHeader pagina="/spedizioni-gls" title="Spedire un pacco con GLS"
        subtitle="Entri nel portale GLS con il nostro accesso e compili il bollettino da stampare." />
      {/* la password non arriva mai alla pagina: si legge solo quando premi Copia o Mostra */}
      <SpedizioniClient accesso={{ url: p?.url || URL_GLS, username: p?.username ?? "", sede: sedeDaNota(p?.note ?? null), haPassword: !!p?.passwordCifrata }} storico={storico} />
    </div>
  );
}
