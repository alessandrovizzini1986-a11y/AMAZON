import { requireUser } from "@/lib/auth";
import { percorsoGlsOra } from "@/lib/percorsi";
import { Percorso } from "@/components/Percorso";

/** I passi del mese di GLS appena chiuso, in testa a tutte le pagine di GLS (le tre cartelle la mettono nel loro layout). */
export async function PercorsoGls() {
  const p = await percorsoGlsOra(await requireUser());
  return p ? <Percorso p={p} /> : null;
}
