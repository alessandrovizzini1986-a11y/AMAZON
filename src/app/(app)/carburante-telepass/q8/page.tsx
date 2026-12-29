import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { puoAprire } from "@/components/navModel";
import { datiTessere } from "@/lib/carburante/tessere";
import { statiCasi } from "@/lib/casi";
import { statoPerChiave } from "@/domain/casi";
import { PageHeader } from "@/components/ui";
import { censimento, runQ8 } from "../dati";
import { Q8Client } from "./Q8Client";

export const dynamic = "force-dynamic";
export const metadata = { title: "Carburante Q8 del mese — FleetDSP" };

export default async function Q8Page() {
  const user = await requireUser();
  const vedeTessere = can(user, "telepass.run") && puoAprire(user, "/carburante-telepass/tessere");
  const [cens, runs, tessere, salvati] = await Promise.all([censimento(), runQ8(), vedeTessere ? datiTessere().catch(() => null) : null, vedeTessere ? statiCasi() : []]);
  const stati = statoPerChiave(salvati, "TESSERA"), strane = tessere?.recenti.filter((c) => stati[c.chiave]?.stato !== "GESTITO").length ?? 0;
  return (
    <div>
      <PageHeader
        pagina="/carburante-telepass/q8"
        title="Carburante Q8 del mese"
        subtitle={can(user, "telepass.run") ? "Carica il file di Q8 e vedi quanto gasolio ha pagato ogni station." : "Il gasolio pagato con le carte Q8, station per station."}
      />
      {strane > 0 && <p className="mb-4 text-sm"><Link className="font-semibold text-brand underline" href="/carburante-telepass/tessere">{strane === 1 ? "Una tessera usata in modo strano" : `${strane} tessere usate in modo strano`}: guarda quali →</Link></p>}
      <Q8Client censimento={cens} runs={runs} canRun={can(user, "telepass.run")} />
    </div>
  );
}
