import { requireUser } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { PageHeader } from "@/components/ui";
import { configPresenze, esecuzioni } from "../dati";
import { SettimanaleClient } from "./SettimanaleClient";

export const dynamic = "force-dynamic";
export const metadata = { title: "Controllo settimanale — FleetDSP" };

export default async function SettimanalePage() {
  const user = await requireUser();
  const [cfg, runs] = await Promise.all([configPresenze(), esecuzioni("SETTIMANALE")]);
  return (
    <div>
      <PageHeader
        pagina="/presenze/settimanale" poi="controllo settimanale (facoltativo)"
        title="Controllo settimanale"
        subtitle="Le ore scritte dalle station (tracking) contro le rotte di Amazon, giorno per giorno. Non è obbligatorio."
      />
      <SettimanaleClient utente={user.name} giustificativi={cfg.giustificativi} dispatcher={cfg.dispatcher} mezzi={cfg.mezzi} runs={runs} canRun={can(user, "presenze.run")} />
    </div>
  );
}
