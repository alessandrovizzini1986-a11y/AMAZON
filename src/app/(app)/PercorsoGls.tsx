import { requireUser } from "@/lib/auth";
import { percorsoGlsOra } from "@/lib/percorsi";
import { Percorso } from "@/components/Percorso";

/** I passi del mese di GLS appena chiuso, in testa alle pagine in cui si fa quel lavoro: Carica i file, Costi e Presenze GLS (le tre cartelle li mettono nel loro layout). */
export async function PercorsoGls() {
  const p = await percorsoGlsOra(await requireUser());
  return p ? <Percorso p={p} /> : null;
}
