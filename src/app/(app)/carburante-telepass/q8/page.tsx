import { requireUser } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { PageHeader } from "@/components/ui";
import { censimento, runQ8 } from "../dati";
import { Q8Client } from "./Q8Client";

export const dynamic = "force-dynamic";
export const metadata = { title: "Carburante Q8 del mese — FleetDSP" };

export default async function Q8Page() {
  const user = await requireUser();
  const [cens, runs] = await Promise.all([censimento(), runQ8()]);
  return (
    <div>
      <PageHeader
        pagina="/carburante-telepass/q8"
        title="Carburante Q8 del mese"
        subtitle={can(user, "telepass.run") ? "Carica il file di Q8 e vedi quanto gasolio ha pagato ogni station." : "Il gasolio pagato con le carte Q8, station per station."}
      />
      <Q8Client censimento={cens} runs={runs} canRun={can(user, "telepass.run")} />
    </div>
  );
}
