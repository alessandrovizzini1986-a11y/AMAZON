import { requireUser } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { PageHeader } from "@/components/ui";
import { mappaTelepass, permessiZtl, rmppSalvati, runTelepass } from "../dati";
import { TelepassClient } from "./TelepassClient";

export const dynamic = "force-dynamic";
export const metadata = { title: "Telepass del mese — FleetDSP" };

export default async function TelepassPage() {
  const user = await requireUser();
  const [mappa, runs, ztl, rmpp] = await Promise.all([mappaTelepass(), runTelepass(), permessiZtl(), rmppSalvati()]);
  return (
    <div>
      <PageHeader
        eyebrow="Soldi · Telepass, fuel card e Area C"
        title="Transazioni Telepass del mese"
        subtitle="Trascina il CSV scaricato da Telepass Business: il sito attribuisce ogni transazione a una station con la mappa dei dispositivi, mostra l'anteprima e genera l'Excel del mese."
      />
      <TelepassClient mappa={mappa} runs={runs} canRun={can(user, "telepass.run")} ztl={ztl} rmpp={rmpp} />
    </div>
  );
}
