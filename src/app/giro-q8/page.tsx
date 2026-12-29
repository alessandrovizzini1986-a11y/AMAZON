import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { puoAprire } from "@/components/navModel";
import { db } from "@/lib/db";
import { periodiDaScaricare } from "@/domain/q8/giro";
import { censimento } from "@/app/(app)/carburante-telepass/dati";
import { GiroQ8Client } from "./GiroQ8Client";

export const dynamic = "force-dynamic";
export const metadata = { title: "Gasolio Q8 di oggi — FleetDSP", robots: { index: false, follow: false } };

const PAGINA_Q8 = "/carburante-telepass/q8";

/** Finestra aperta dal preferito «FleetDSP – Gasolio Q8» sulla pagina del portale delle carte Q8. */
export default async function GiroQ8Page() {
  const user = await requireUser();
  if (!can(user, "telepass.run") || !puoAprire(user, PAGINA_Q8)) redirect("/");
  const oggi = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Rome" }).format(new Date());
  const periodi = periodiDaScaricare(oggi);
  const mesi = periodi.map((p) => `${p.anno}-${String(p.mese).padStart(2, "0")}`);
  // null = lettura non riuscita: il giro non parte, perché non saprebbe se sta per impoverire un mese
  const [carte, prima] = await Promise.all([
    censimento(),
    db.q8Transazione.groupBy({ by: ["mese"], where: { mese: { in: mesi } }, _count: { _all: true }, _max: { giorno: true } }).catch(() => null),
  ]);
  return (
    <main className="mx-auto max-w-xl p-5">
      <h1 className="mb-1 text-xl font-bold">Gasolio Q8 di oggi</h1>
      <p className="mb-4 text-sm text-ink-muted">Tieni aperta questa finestra e la pagina di Q8 finché non ho finito. Leggo solo i rifornimenti. Password e codici restano nel tuo browser.</p>
      <GiroQ8Client periodi={periodi} censimento={carte} puoCarte={can(user, "telepass.anagrafiche")}
        prima={prima && Object.fromEntries(prima.map((x) => [x.mese, { rifornimenti: x._count._all, ultimo: x._max.giorno }]))} />
    </main>
  );
}
