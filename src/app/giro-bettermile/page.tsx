import { requireFileGls } from "@/lib/gls/file";
import { pianoBm } from "@/lib/gls/bettermile";
import { oggiRoma } from "@/lib/portale-sync/server";
import { GiroBettermile } from "./GiroBettermile";

export const dynamic = "force-dynamic";
export const metadata = { title: "Giri GLS di oggi — FleetDSP", robots: { index: false, follow: false } };

/** Dal telefono un giro lungo stanca: i numeri di oggi e tre giorni passati. Dal computer tutto quello che manca. */
const GIORNI_APP = 3;

/** Finestra aperta dal preferito «FleetDSP – Giri GLS» sulla pagina di Bettermile. */
export default async function GiroBettermilePage({ searchParams }: { searchParams: Promise<{ app?: string }> }) {
  await requireFileGls();
  const app = (await searchParams).app === "1", oggi = oggiRoma();
  // se la lettura non riesce il giro di oggi si fa lo stesso: i giorni passati aspettano
  const piano = await pianoBm(oggi).catch(() => null);
  return (
    <main className="mx-auto max-w-xl p-5">
      <h1 className="mb-1 text-xl font-bold">Giri GLS di oggi</h1>
      <p className="mb-4 text-sm text-ink-muted">Tieni aperta questa finestra e la pagina di Bettermile finché non ho finito. Leggo e basta. La password resta nel tuo browser.</p>
      <GiroBettermile oggi={oggi} giorni={piano?.giorni ?? []} fatti={piano?.fatti ?? {}} alMassimo={app ? GIORNI_APP : 40} />
    </main>
  );
}
