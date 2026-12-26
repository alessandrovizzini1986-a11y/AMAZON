import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { PageHeader } from "@/components/ui";
import { StoricoClient } from "./StoricoClient";

export const dynamic = "force-dynamic";
export const metadata = { title: "File elaborati Q8 e Telepass — FleetDSP" };

export default async function StoricoPage() {
  const user = await requireUser();
  if (!can(user, "telepass.run")) redirect("/carburante-telepass");
  return (
    <div className="flex flex-col gap-5">
      <PageHeader pagina="/carburante-telepass/storico" title="File elaborati Q8 e Telepass" backHref="/carburante-telepass/telepass" backLabel="Telepass del mese"
        subtitle="Solo per i mesi vecchi, calcolati in Excel e non sul sito: qui carichi il file già finito." />
      <StoricoClient />
    </div>
  );
}
