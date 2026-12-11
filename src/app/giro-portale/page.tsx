import { requireGiro } from "@/lib/portale-sync/server";
import { GiroClient } from "./GiroClient";

export const dynamic = "force-dynamic";
export const metadata = { title: "Giro del portale Amazon — FleetDSP", robots: { index: false, follow: false } };

/** Finestra aperta dal segnalibro «FleetDSP – Giro portale» sulla pagina di logistics.amazon.it. */
export default async function GiroPortalePage() {
  await requireGiro();
  return (
    <main className="mx-auto max-w-xl p-5">
      <h1 className="mb-1 text-xl font-bold">Giro del portale Amazon</h1>
      <p className="mb-4 text-sm text-ink-muted">Tieni aperta questa finestra e la pagina di Amazon finché il giro non è finito. Il sito chiede al portale solo i dati che gli mancano, una lettura ogni 1,5 secondi, con la tua sessione: password e codici restano nel tuo browser.</p>
      <GiroClient />
    </main>
  );
}
