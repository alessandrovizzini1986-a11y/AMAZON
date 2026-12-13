import { PageHeader } from "@/components/ui";
import { descrizioniNote, mappaMacroarea, statoNumeri, utenteCon } from "../dati";
import { ImportaClient } from "./ImportaClient";
import { DalGiro } from "./DalGiro";
import { db } from "@/lib/db";
import { DAL_GIRO } from "@/domain/fatture/allinea";

export const dynamic = "force-dynamic";
export const metadata = { title: "Importa fatture Amazon — FleetDSP" };

export default async function ImportaPage() {
  const user = await utenteCon("fatture.import");
  const [{ ultimo, prossimo }, note, macro, dalGiro] = await Promise.all([statoNumeri(), descrizioniNote(), mappaMacroarea(),
    db.amazonInvoice.findMany({ where: DAL_GIRO, orderBy: { numero: "asc" }, take: 200, select: { numero: true, ds: true, nRighe: true } }).catch(() => [])]);
  return (
    <div>
      <PageHeader eyebrow="Soldi · Amazon · importa" title="Dalle fatture PDF alle righe di fatt_2026"
        subtitle="Le fatture nuove le scarica il giro del portale Amazon (Soldi → Amazon → Dati Amazon). Qui ne prendi le righe da incollare in fondo a fatt_2026, oppure trascini i PDF a mano." />
      <DalGiro fatture={dalGiro} />
      <ImportaClient ultimo={ultimo} prossimo={prossimo} note={note} macro={macro} />
    </div>
  );
}
