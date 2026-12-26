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
        subtitle="Il controllo giorno per giorno. Per le richieste alle station c'è la Verifica."
      />
      <SettimanaleClient utente={user.name} giustificativi={cfg.giustificativi} dispatcher={cfg.dispatcher} mezzi={cfg.mezzi} runs={runs} canRun={can(user, "presenze.run")} />
    </div>
  );
}
