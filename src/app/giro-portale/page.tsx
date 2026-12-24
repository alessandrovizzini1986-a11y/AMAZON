import { db } from "@/lib/db";
import { requireGiro } from "@/lib/portale-sync/server";
import { can } from "@/lib/rbac";
import { puoAprire } from "@/components/navModel";
import { GiroClient } from "./GiroClient";

export const dynamic = "force-dynamic";
export const metadata = { title: "Giro del portale Amazon — FleetDSP", robots: { index: false, follow: false } };

/** Finestra aperta dal segnalibro «FleetDSP – Giro portale» sulla pagina di logistics.amazon.it. */
export default async function GiroPortalePage({ searchParams }: { searchParams: Promise<{ app?: string }> }) {
  const user = await requireGiro();
  const app = (await searchParams).app === "1";
  // solo il numero di versione dell'app da scaricare (mai il file): l'app aperta, se è più vecchia, lo dice a fine giro
  const ultimaApp = app ? (await db.appAndroid.findUnique({ where: { id: "apk" }, select: { versione: true } }).catch(() => null))?.versione ?? null : null;
  return (
    <main className="mx-auto max-w-xl p-5">
      <h1 className="mb-1 text-xl font-bold">Giro del portale Amazon</h1>
      <p className="mb-4 text-sm text-ink-muted">{app ? "Lascia l'app aperta e in primo piano finché il giro non è finito." : "Tieni aperta questa finestra e la pagina di Amazon finché il giro non è finito."} Il sito chiede al portale solo i dati che gli mancano, una lettura ogni 1,5 secondi, con la tua sessione: password e codici restano nel tuo browser.</p>
      <GiroClient ultimaApp={ultimaApp} importa={can(user, "fatture.import") && puoAprire(user, "/fatture-amazon/importa")} />
    </main>
  );
}
