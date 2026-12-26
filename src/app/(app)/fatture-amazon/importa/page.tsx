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
  const [{ ultimo }, note, macro, dalGiro] = await Promise.all([statoNumeri(), descrizioniNote(), mappaMacroarea(),
    db.amazonInvoice.findMany({ where: DAL_GIRO, orderBy: { numero: "asc" }, take: 200, select: { numero: true, ds: true, nRighe: true } }).catch(() => [])]);
  return (
    <div>
      <PageHeader pagina="/fatture-amazon/importa" title="Importa le fatture PDF"
        subtitle="Le fatture arrivano da sole con il giro del portale: qui carichi quelle che mancano." />
      <ImportaClient ultimo={ultimo} note={note} macro={macro} />
      <DalGiro fatture={dalGiro} />
    </div>
  );
}
