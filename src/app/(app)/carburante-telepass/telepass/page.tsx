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
        subtitle={can(user, "telepass.run") ? "Carica il file di Telepass: il sito divide pedaggi e Area C tra le station." : "I pedaggi e l'Area C del mese, station per station."}
      />
      <p className="mb-5 text-sm print:hidden">
        {caricamenti
          ? <Link className="font-medium text-brand underline" href="/caricamenti">Cosa manca questo mese <span aria-hidden>→</span></Link>
          : <Link className="font-medium text-brand underline" href="/carburante-telepass">Cosa manca questo mese <span aria-hidden>→</span></Link>}
      </p>
      <TelepassClient mappa={mappa} runs={runs} canRun={can(user, "telepass.run")} ztl={ztl} rmpp={rmpp} />
      {/* i file dei mesi lavorati fuori dal sito: non è più una voce di menu, ci si arriva da qui */}
      {puoAprire(user, "/carburante-telepass/storico") && (
        <p className="mt-6 border-t border-line pt-4 text-sm text-ink-muted print:hidden">
          Hai un mese già fatto fuori dal sito? <Link className="font-medium text-brand underline" href="/carburante-telepass/storico">Carica il file già pronto</Link>
        </p>
      )}
    </div>
  );
}
