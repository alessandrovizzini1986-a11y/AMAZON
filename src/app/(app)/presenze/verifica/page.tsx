import { requireUser } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { PageHeader } from "@/components/ui";
import { isMese } from "@/lib/mesi";
import { configPresenze } from "../dati";
import { VerificaClient } from "./VerificaClient";
import { stationsOperations } from "@/domain/presenze/operations";
import { certificatiFinoAl } from "@/lib/presenze/verificaMalattia";

export const dynamic = "force-dynamic";
export const metadata = { title: "Verifica tracking — FleetDSP" };

export default async function VerificaPage({ searchParams }: { searchParams: Promise<{ mese?: string }> }) {
  const user = await requireUser(), q = (await searchParams).mese, mese = isMese(q) ? q : undefined;
  const cfg = await configPresenze(user.role === "OPERATIONS" ? stationsOperations(user.stazioni) : undefined);
  // fino a che giorno sono arrivati i certificati di malattia: sempre in vista, per tutti
  const certFinoAl = await certificatiFinoAl();
  // un operations: la stessa verifica, sulle sue station e con le parole di chi il file lo corregge
  if (user.role === "OPERATIONS") {
    return (
      <div>
        <PageHeader eyebrow="Tracking · passo 2" title="Verifica tracking: cosa c'è da correggere" subtitle="Il sito confronta i tuoi tracking con i pacchi di Amazon e controlla le ore. Ne esce l'elenco degli errori: correggi il file, ricaricalo e rifai la verifica." />
        <VerificaClient key={mese} mese={mese} utente={user.name} giustificativi={cfg.giustificativi} sigleNote={cfg.sigleNote} dispatcher={cfg.dispatcher} mezzi={cfg.mezzi} referenti={{}} canRun ops={{ stations: stationsOperations(user.stazioni) }} certificatiFinoAl={certFinoAl} />
      </div>
    );
  }
  return (
    <div>
      <PageHeader
        pagina="/presenze/verifica" poi="passo 2"
        title="Verifica tracking: cosa c'è da chiedere alle station"
        subtitle="Un solo controllo con Amazon, CCNL e Accordo: chi ha lavorato davvero, i 6 giorni, le ore nella riga giusta. Ne esce l'elenco delle richieste per gli Operation Supervisor: quelle già chiuse non tornano."
      />
      <VerificaClient key={mese} mese={mese} utente={user.name} giustificativi={cfg.giustificativi} sigleNote={cfg.sigleNote} dispatcher={cfg.dispatcher} mezzi={cfg.mezzi} referenti={cfg.referenti} canRun={can(user, "presenze.run")} certificatiFinoAl={certFinoAl} />
    </div>
  );
}
