import { requireUser } from "@/lib/auth";
import { assertCan, can } from "@/lib/rbac";
import { puoAprire } from "@/components/navModel";
import { oggiRoma } from "@/lib/compliance/dati";
import { pianoRiconsegne } from "@/lib/flotta/riconsegne";
import { Vista } from "./Vista";

export const dynamic = "force-dynamic";
export const metadata = { title: "Furgoni da restituire — FleetDSP" };

/**
 * Mezzi → Furgoni da restituire (titolare 19/12/2026): il ramp down dei furgoni giorno per giorno. Qui si controlla chi entra e si
 * leggono i dati; il disegno è tutto in ./Vista.tsx.
 */
export default async function RiconsegnePage() {
  const user = await requireUser();
  assertCan(user, "vehicle.manage");
  const { righe, flotta, nome, numero } = await pianoRiconsegne();
  return <Vista righe={righe} flotta={flotta} nome={nome} numero={numero} oggi={oggiRoma()} puoAggiornare={can(user, "import.run") && puoAprire(user, "/vehicles/aggiorna")} />;
}
