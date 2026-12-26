import { requireUser } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import { Guida } from "@/components/Guida";
import { ArchivioClient } from "./ArchivioClient";
import { SulSito } from "./SulSito";

export const dynamic = "force-dynamic";
export const metadata = { title: "File già caricati — FleetDSP" };

export default async function ArchivioPage() {
  const user = await requireUser();
  return (
    <div className="flex flex-col gap-5">
      <PageHeader pagina="/archivio" title="File già caricati"
        subtitle="I file trascinati negli ultimi 90 giorni, da riscaricare." />
      <SulSito superAdmin={!!user.superAdmin} />
      <h2 className="text-[19px] font-semibold">Su questo PC<Guida cosa="I file che hai trascinato da questo computer." da="La copia che resta su questo PC. I colleghi non la vedono." come="Un file resta 120 giorni dall'ultimo uso, poi si cancella da solo." perche="Per riprendere un file senza cercarlo di nuovo." /></h2>
      <ArchivioClient />
    </div>
  );
}
