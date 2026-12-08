import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { PageHeader } from "@/components/ui";
import { TelefoniClient } from "./TelefoniClient";
import { leggiCensimento } from "./dati";
import { riepiloga } from "./riepilogo";

export const dynamic = "force-dynamic";
export const metadata = { title: "Telefoni e SIM — FleetDSP" };

export default async function TelefoniPage() {
  const user = await requireUser();
  if (!can(user, "telefoni.view")) redirect("/");
  // i conti si fanno qui su tutto il censimento; alla pagina vanno i numeri e le prime righe (il resto a richiesta)
  const { sim, telefoni, ultimo } = await leggiCensimento();
  const { riepilogo, subito } = riepiloga(sim, telefoni);
  return (
    <div className="flex flex-col gap-5">
      <PageHeader eyebrow="Mezzi" title="Telefoni e SIM"
        subtitle="Il file Wind ufficiale dice cosa paghiamo (SIM e telefoni a canone); i file delle station dicono dove sono, a chi sono assegnati, in che stato, e PIN/PUK. Qui li vedi abbinati: in giallo quello che paghiamo ma non risulta da nessuna parte." />
      <TelefoniClient subito={subito} riepilogo={riepilogo} aggiornatoIl={ultimo?.toISOString() ?? null} puoCaricare={can(user, "telefoni.manage")} puoCodici={can(user, "telefoni.codici")} />
    </div>
  );
}
