import { requireUser } from "@/lib/auth";
import { meseScelto } from "@/lib/meseServer";
import { can } from "@/lib/rbac";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import { ArchivioClient, type Registrato } from "./ArchivioClient";
import { coperturaPortaleMese } from "@/lib/presenze/csvAmazon";
import { coperturaMese } from "@/domain/presenze/csvAddetti";
import { stationsOperations } from "@/domain/presenze/operations";
import { ArchivioOps } from "./ArchivioOps";

export const dynamic = "force-dynamic";
export const metadata = { title: "Archivio presenze — FleetDSP" };

function meseDefault(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export default async function ArchivioPage({ searchParams }: { searchParams: Promise<{ mese?: string }> }) {
  const user = await requireUser();
  const params = await searchParams;
  const mese = await meseScelto(params.mese, meseDefault());
  // un operations: solo i tracking delle sue station, con la sua pagina (i filtri veri sono nelle azioni del server)
  if (user.role === "OPERATIONS") {
    const mie = stationsOperations(user.stazioni);
    const oggi = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" });
    const cop = await coperturaPortaleMese(mese).catch(() => coperturaMese(mese, [], oggi));
    const portaleMio = { ...cop, station: cop.station.filter((s) => (mie as string[]).includes(s.stazione)) };
    return (
      <div>
        <PageHeader eyebrow="Tracking · passo 1" title="Archivio file: i tuoi tracking" subtitle="Qui carichi i tracking delle tue station e, a fine mese, l'export Zucchetti, e vedi cosa manca. Poi passi alla verifica, che ti dice cosa c'è da correggere." />
        <ArchivioOps mese={mese} stations={mie} portale={portaleMio} oggi={oggi} />
      </div>
    );
  }
  const [anno, m] = mese.split("-").map(Number);
  let registrati: Registrato[] = [];
  let tableMissing = false;
  try {
    registrati = (await db.presenzeFile.findMany({ where: { anno, mese: m }, orderBy: { caricatoIl: "desc" } })).map((f) => ({
      tipo: f.tipo, station: f.station, giorno: f.giorno, nomeFile: f.nomeFile, caricatoDa: f.caricatoDa, caricatoIl: f.caricatoIl.toISOString(),
    }));
  } catch {
    tableMissing = true;
  }
  // i giorni che il giro del portale ha già letto: non sono CSV mancanti, e il CSV del mese si scarica da qui
  const portale = await coperturaPortaleMese(mese).catch(() => coperturaMese(mese, [], new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" })));
  return (
    <div>
      <PageHeader
        pagina="/presenze/archivio" poi="passo 1"
        title="Presenze: archivio dei file del tracking"
        subtitle="Qui si trascinano i tracking SIC e STD e gli export Zucchetti. I pacchi di Amazon arrivano da soli con il giro del portale. I file vanno anche sul sito per qualche settimana: chi apre le Presenze da un altro PC li trova già pronti."
      />
      {tableMissing && (
        <p className="mb-4 rounded-control bg-warn-soft px-3 py-2 text-sm text-warn">Registro file non ancora attivo su questo database: i file restano comunque disponibili su questo PC.</p>
      )}
      <ArchivioClient mese={mese} registrati={registrati} canRun={can(user, "presenze.run")} portale={portale} />
    </div>
  );
}
