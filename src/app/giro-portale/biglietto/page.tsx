import { requireGiro } from "@/lib/portale-sync/server";
import { creaBiglietto } from "@/lib/portale-sync/biglietto";
import { Consegna } from "./Consegna";

export const dynamic = "force-dynamic";
export const metadata = { title: "Collegamento del giro — FleetDSP", robots: { index: false, follow: false } };

/**
 * Scheda che il riquadro del giro dal telefono apre per un attimo: qui l'utente è entrato nel sito (cookie di accesso), e
 * la pagina consegna al riquadro un biglietto per il giro, poi si chiude. La apre solo chi può fare il giro.
 */
export default async function BigliettoPage() {
  const user = await requireGiro();
  return (
    <main className="mx-auto max-w-xl p-5">
      <h1 className="mb-2 text-xl font-bold">Collegamento del giro</h1>
      <Consegna biglietto={await creaBiglietto(user.id)} />
    </main>
  );
}
