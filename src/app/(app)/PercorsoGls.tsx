import { requireUser } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { percorsoGlsOra } from "@/lib/percorsi";
import { Percorso } from "@/components/Percorso";

/** I passi del mese di GLS appena chiuso, in testa alle pagine in cui si fa quel lavoro: Carica i file, Costi e Presenze GLS (le tre cartelle li mettono nel loro layout). */
export async function PercorsoGls() {
  const user = await requireUser();
  // chi segue le penali fa solo il controllo di ogni giorno: i passi del mese parlano di lavori non suoi
  if (can(user, "gls.penali")) return null;
  const p = await percorsoGlsOra(user);
  return p ? <Percorso p={p} /> : null;
}
