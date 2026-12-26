import { requireUser } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { PageHeader } from "@/components/ui";
import { configPresenze, esecuzioni } from "../dati";
import { FineMeseClient } from "./FineMeseClient";
import { FineMeseOps } from "./FineMeseOps";
import { stationsOperations } from "@/domain/presenze/operations";
import { fraseUltimo } from "@/domain/presenze/zucchettiOps";
import { ultimoControlloZucchetti } from "@/lib/presenze/ultimoZucchetti";
import { oreSalvatePerMese } from "@/lib/presenze/oreSalvate";
import { inviiPerMese } from "@/lib/lavori";
import { puoAprire } from "@/components/navModel";
import { etichettaMese, isMese, meseSpostato } from "@/lib/mesi";

export const dynamic = "force-dynamic";
export const metadata = { title: "Fine mese delle presenze — FleetDSP" };

export default async function FineMesePage({ searchParams }: { searchParams: Promise<{ mese?: string }> }) {
  const user = await requireUser(), q = (await searchParams).mese, mese = isMese(q) ? q : undefined;
  // un operations: solo il confronto con Zucchetti, sulle sue station (MOG, ore per le buste ed esecuzioni restano dell'ufficio)
  if (user.role === "OPERATIONS") {
    const mie = stationsOperations(user.stazioni), u = await ultimoControlloZucchetti(mie);
    const ultimo = u ? fraseUltimo(u, new Date(u.il).toLocaleDateString("it-IT", { timeZone: "Europe/Rome", day: "numeric", month: "numeric" }), etichettaMese(u.mese).toLowerCase()) : null;
    return (
      <div>
        <PageHeader eyebrow="Tracking · passo 3" title="Controllo con Zucchetti: torna tutto?" subtitle="Le ore del tracking dei dipendenti contro quelle di Zucchetti, giorno per giorno." />
        <FineMeseOps stations={mie} ultimo={ultimo} />
      </div>
    );
  }
  const unAnnoFa = meseSpostato(new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" }).slice(0, 7), -12);
  const [cfg, runs, ore, invii] = await Promise.all([configPresenze(), esecuzioni("FINE_MESE"), oreSalvatePerMese(unAnnoFa), inviiPerMese().catch(() => null)]);
  return (
    <div>
      <PageHeader
        pagina="/presenze/fine-mese" poi="passo 3"
        title="Fine mese"
        subtitle="Le ore scritte dalle station (tracking) sono le stesse di Zucchetti, da cui si fanno le buste?"
      />
      <FineMeseClient key={mese} mese={mese} referenti={cfg.referenti} runs={runs} ore={ore} invii={invii} canRun={can(user, "presenze.run")} costi={can(user, "costi.run") && puoAprire(user, "/costi/fine-mese")} />
    </div>
  );
}
