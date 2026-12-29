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
import { PreferitoQ8 } from "./PreferitoQ8";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";
export const metadata = { title: "Carburante Q8 del mese — FleetDSP" };

export default async function Q8Page() {
  const user = await requireUser();
  const vedeTessere = can(user, "telepass.run") && puoAprire(user, "/carburante-telepass/tessere");
  const puoCaricare = can(user, "telepass.run");
  const ultimo = puoCaricare ? (await db.q8Transazione.aggregate({ _max: { giorno: true } }).catch(() => null))?._max.giorno ?? null : null;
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
      {puoCaricare && <div className="mb-6"><PreferitoQ8 ultimo={ultimo ? `${ultimo.slice(8, 10)}/${ultimo.slice(5, 7)}` : null} /></div>}
      <Q8Client censimento={cens} runs={runs} canRun={can(user, "telepass.run")} />
    </div>
  );
}
