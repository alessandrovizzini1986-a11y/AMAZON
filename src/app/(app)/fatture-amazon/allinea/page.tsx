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
      <PageHeader eyebrow="Soldi · Amazon · solo admin" title="Controllo con il tuo file"
        subtitle="Il tuo file è il file AGGREGATO. Il sito non ci scrive mai: lo legge per sapere quali fatture sono già in fatt_2026 e, quando serve, per caricare lo storico delle righe." />
      <AllineaClient canStorico={can(user, "fatture.storico")} />
    </div>
  );
}
