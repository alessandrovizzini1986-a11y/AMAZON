import { requireUser } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { PageHeader } from "@/components/ui";
import { configPresenze, esecuzioni } from "../dati";
import { FineMeseClient } from "./FineMeseClient";
import { FineMeseOps } from "./FineMeseOps";
import { stationsOperations } from "@/domain/presenze/operations";

export const dynamic = "force-dynamic";
export const metadata = { title: "Controllo fine mese presenze — FleetDSP" };

export default async function FineMesePage() {
  const user = await requireUser();
  // un operations: solo il confronto con Zucchetti, sulle sue station (MOG, ore per le buste ed esecuzioni restano dell'ufficio)
  if (user.role === "OPERATIONS") {
    return (
      <div>
        <PageHeader eyebrow="Tracking · passo 3" title="Controllo con Zucchetti: torna tutto?" subtitle="A fine mese il sito confronta le ore del tracking dei dipendenti con il cartellino Zucchetti, giorno per giorno, e ti dice se torna tutto o cosa c'è da sistemare." />
        <FineMeseOps stations={stationsOperations(user.stazioni)} />
      </div>
    );
  }
  const [cfg, runs] = await Promise.all([configPresenze(), esecuzioni("FINE_MESE")]);
  return (
    <div>
      <PageHeader
        eyebrow="Persone · Presenze · passo 3"
        title="Controllo di fine mese: tracking vs Zucchetti"
        subtitle="Confronta le ore del tracking SIC con il cartellino Zucchetti, giorno per giorno, e controlla domeniche e giorni consecutivi. Usa i file caricati nell'archivio di questo PC."
      />
      <FineMeseClient referenti={cfg.referenti} runs={runs} canRun={can(user, "presenze.run")} />
    </div>
  );
}
