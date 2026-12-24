import { requireUser } from "@/lib/auth";
import { assertCan, can } from "@/lib/rbac";
import { db } from "@/lib/db";
import { PageHeader, EmptyState } from "@/components/ui";
import { countCentri } from "@/domain/officine";
import { CaricaCentri } from "./CaricaCentri";
import { OfficineExplorer } from "./OfficineExplorer";

export const dynamic = "force-dynamic";
export const metadata = { title: "Officine Ayvens — FleetDSP" };

/** Centri autorizzati Ayvens: stessi filtri del loro Excel, più export. */
export default async function OfficinePage({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const user = await requireUser();
  assertCan(user, "officine.view");
  const params = await searchParams;
  const canUpload = can(user, "import.run");

  let centri: Awaited<ReturnType<typeof loadCentri>> = [];
  let tableMissing = false;
  try {
    centri = await loadCentri();
  } catch {
    // migrazione ServiceCenter non ancora applicata su questo database
    tableMissing = true;
  }
  const fonte = centri[0]?.fonte ?? null;
  const caricato = centri.reduce<Date | null>((m, c) => (!m || c.createdAt > m ? c.createdAt : m), null);

  // la chiave cambia quando l'elenco è stato sostituito: l'anteprima del file appena salvato sparisce
  const carica = canUpload && !tableMissing ? <CaricaCentri key={caricato?.toISOString() ?? "vuoto"} prima={countCentri(centri)} /> : null;

  return (
    <div>
      <PageHeader
        pagina="/officine"
        title="Officine"
        subtitle={`Le officine della rete Ayvens per i veicoli commerciali.${fonte && caricato ? ` File ${fonte}, caricato il ${caricato.toLocaleDateString("it-IT", { timeZone: "Europe/Rome" })}.` : ""}`}
        action={carica && centri.length > 0 ? <a href="#carica" className="btn-secondary print:hidden">Carica il file nuovo</a> : undefined}
      />
      {params.ok && (
        <p className="mb-4 rounded-control bg-ok-soft px-3 py-2 text-sm text-ok">File caricato: {params.ok} righe. L&apos;elenco è stato sostituito.</p>
      )}
      {params.error && <p className="mb-4 rounded-control bg-danger-soft px-3 py-2 text-sm text-danger">{params.error}</p>}

      {tableMissing ? (
        <EmptyState message="La sezione officine non è ancora attiva su questo database (manca l'aggiornamento della struttura dati)." />
      ) : centri.length === 0 ? (
        <div className="flex flex-col gap-4">
          {carica}
          <EmptyState message={carica ? "Nessun centro caricato: scegli qui sopra il file «Lista centri autorizzati» di Ayvens." : "Nessun centro caricato."} />
        </div>
      ) : (
        <div className="flex flex-col gap-6">
          <OfficineExplorer centri={centri.map(({ fonte: _f, createdAt: _c, id: _i, ...c }) => c)} />
          {carica}
        </div>
      )}
    </div>
  );
}

function loadCentri() {
  return db.serviceCenter.findMany();
}
