import { requireUser } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import { ArchivioClient } from "./ArchivioClient";
import { SulSito } from "./SulSito";

export const dynamic = "force-dynamic";
export const metadata = { title: "Archivio file — FleetDSP" };

export default async function ArchivioPage() {
  const user = await requireUser();
  return (
    <div className="flex flex-col gap-5">
      <PageHeader eyebrow="Strumenti" title="Archivio file"
        subtitle="I file trascinati nelle pagine vanno anche sul sito per 90 giorni: i colleghi vedono chi ha caricato cosa e li riprendono con “Dall'archivio”, senza ricaricarli. Una copia resta nel browser di questo PC per 120 giorni. I file con password (Portali) non vanno da nessuna parte." />
      <SulSito superAdmin={!!user.superAdmin} />
      <h2 className="text-[19px] font-semibold">Su questo PC</h2>
      <ArchivioClient />
    </div>
  );
}
