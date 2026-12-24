import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { puoAprire } from "@/components/navModel";
import { PageHeader } from "@/components/ui";
import { DueParti } from "./DueParti";
import { ultimaListaTarghe } from "@/lib/flotta/ultimaLista";
import { fmtDate } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata = { title: "Aggiorna da Lista Targhe — FleetDSP" };

export default async function AggiornaFlottaPage() {
  const user = await requireUser();
  if (!can(user, "import.run")) redirect("/vehicles");
  const ultima = await ultimaListaTarghe().catch(() => null);
  return (
    <div className="flex flex-col gap-5">
      <PageHeader pagina="/vehicles/aggiorna" title="Aggiorna da Lista Targhe"
        subtitle="Allinea il sito alla Lista Targhe: nuove targhe, riattivate, uscite (solo se sono nei Cessati), station, contratti e canoni. Con le fatture dei noleggiatori il canone diventa quello fatturato e trovi le targhe fatturate ma non più in flotta. Prima vedi l'anteprima, poi applichi." />
      <p className="text-sm"><b>{ultima ? `Ultima Lista letta il ${fmtDate(ultima)}.` : "Non so dirti quando è stata letta l'ultima Lista."}</b></p>
      <DueParti riconsegne={can(user, "vehicle.manage") && puoAprire(user, "/vehicles/riconsegne")} costi={user.role === "ADMIN" && puoAprire(user, "/vehicles/costi")} />
    </div>
  );
}
