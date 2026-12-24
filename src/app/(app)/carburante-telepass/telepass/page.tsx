import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { PageHeader } from "@/components/ui";
import { puoAprire } from "@/components/navModel";
import { puoGiro } from "@/lib/portale-sync/server";
import { mappaTelepass, permessiZtl, rmppSalvati, runTelepass } from "../dati";
import { TelepassClient } from "./TelepassClient";

export const dynamic = "force-dynamic";
export const metadata = { title: "Telepass del mese — FleetDSP" };

export default async function TelepassPage() {
  const user = await requireUser();
  const [mappa, runs, ztl, rmpp] = await Promise.all([mappaTelepass(), runTelepass(), permessiZtl(), rmppSalvati()]);
  // «Stato del mese» non è più una scheda (giro del sito del 18/12/2026): cosa manca lo dice «Carica un file»; chi non può aprirlo
  // (la apre chi fa il giro del portale) va alla pagina di prima, che resta al suo indirizzo
  const caricamenti = puoAprire(user, "/caricamenti") && (await puoGiro(user));
  return (
    <div>
      <PageHeader
        pagina="/carburante-telepass/telepass"
        title="Telepass del mese"
        subtitle="Trascina il CSV scaricato da Telepass Business: il sito attribuisce ogni transazione a una station con la mappa dei dispositivi, mostra l'anteprima e genera l'Excel del mese."
      />
      <p className="-mt-3 mb-5 text-sm print:hidden">
        {caricamenti
          ? <Link className="font-medium text-brand underline" href="/caricamenti">Cosa manca questo mese <span aria-hidden>→</span> Carica un file</Link>
          : <Link className="font-medium text-brand underline" href="/carburante-telepass">Cosa manca questo mese <span aria-hidden>→</span> Stato del mese</Link>}
      </p>
      <TelepassClient mappa={mappa} runs={runs} canRun={can(user, "telepass.run")} ztl={ztl} rmpp={rmpp} />
      {/* i file dei mesi lavorati fuori dal sito: non è più una voce di menu, ci si arriva da qui */}
      {puoAprire(user, "/carburante-telepass/storico") && (
        <p className="mt-6 border-t border-line pt-4 text-sm text-ink-muted print:hidden">
          Hai un mese già lavorato fuori dal sito (Q8 con la colonna STATION, Telepass con il foglio PVT)? <Link className="font-medium text-brand underline" href="/carburante-telepass/storico">File elaborati</Link>
        </p>
      )}
    </div>
  );
}
