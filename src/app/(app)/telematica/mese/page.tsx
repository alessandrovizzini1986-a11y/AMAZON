import { requireRole } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import { giorniDelMese, giornoRoma } from "@/domain/telematica";
import { datiMese } from "@/lib/telematica/mese";
import { MeseClient } from "./MeseClient";
import { kmPerGiorno } from "./sintesi";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export default async function MeseTelematicaPage({ searchParams }: { searchParams: Promise<{ mese?: string }> }) {
  await requireRole("ADMIN");
  const chiesto = (await searchParams).mese ?? "";
  const mese = /^\d{4}-\d\d$/.test(chiesto) ? chiesto : giornoRoma(new Date()).slice(0, 7);
  const d = await datiMese(mese);
  // i km per giorno si sommano qui, dalle righe già lette per il riepilogo: al browser vanno poche righe (giorno × station)
  const perGiorno = kmPerGiorno(d.giorni, d.stationDi);
  return (
    <div className="flex flex-col gap-4">
      <PageHeader pagina="/telematica/mese" title="Furgoni: il mese" subtitle="Quanto ha lavorato ogni furgone nel mese: giorni, km e gasolio." />
      <MeseClient mese={mese} giorniMese={giorniDelMese(mese)} riepilogo={d.riepilogo} perGiorno={perGiorno} calendario={d.calendario} spazioMb={d.spazioMb} rifSenzaDettaglio={d.rifSenzaDettaglio} />
    </div>
  );
}
