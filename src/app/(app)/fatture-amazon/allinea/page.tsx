import { can } from "@/lib/rbac";
import { PageHeader } from "@/components/ui";
import { utenteCon } from "../dati";
import { AllineaClient } from "./AllineaClient";

export const dynamic = "force-dynamic";
export const metadata = { title: "Controllo con il tuo file — FleetDSP" };

export default async function AllineaPage() {
  const user = await utenteCon("fatture.allinea");
  return (
    <div>
      <PageHeader pagina="/fatture-amazon/allinea" title="Controllo con il tuo file"
        subtitle="Facoltativo: trascina il tuo Excel e il sito segna le fatture che hai già incollato." />
      <AllineaClient canStorico={can(user, "fatture.storico")} />
    </div>
  );
}
