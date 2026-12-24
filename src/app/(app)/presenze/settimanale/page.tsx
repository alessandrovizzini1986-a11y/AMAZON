import { requireUser } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { PageHeader } from "@/components/ui";
import { configPresenze, esecuzioni } from "../dati";
import { SettimanaleClient } from "./SettimanaleClient";

export const dynamic = "force-dynamic";
export const metadata = { title: "Controllo settimanale presenze — FleetDSP" };

export default async function SettimanalePage() {
  const user = await requireUser();
  const [cfg, runs] = await Promise.all([configPresenze(), esecuzioni("SETTIMANALE")]);
  return (
    <div>
      <PageHeader
        pagina="/presenze/settimanale" poi="controllo settimanale (facoltativo)"
        title="Controllo settimanale: tracking vs Amazon"
        subtitle="Usa i file dell'archivio (anche quelli caricati da un altro PC). Scegli periodo e station, esegui il controllo e guarda i giorni uno per uno: rotte, domeniche, giorni di fila, ore e monte ore."
      />
      <SettimanaleClient utente={user.name} giustificativi={cfg.giustificativi} dispatcher={cfg.dispatcher} mezzi={cfg.mezzi} runs={runs} canRun={can(user, "presenze.run")} />
    </div>
  );
}
