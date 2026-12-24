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
        subtitle="I file trascinati nelle pagine vanno anche sul sito per 90 giorni: i colleghi vedono chi ha caricato cosa e li riprendono con “Dall'archivio”, senza ricaricarli. Una copia resta nel browser di questo PC per 120 giorni. I file con password (Portali) non vanno da nessuna parte." />
      <SulSito superAdmin={!!user.superAdmin} />
      <h2 className="text-[19px] font-semibold">Su questo PC<Guida cosa="I file che hai trascinato nelle pagine del sito da questo computer: sezione, data di caricamento, ultimo uso e dimensione." da="La copia che il sito tiene nel browser di questo PC. I colleghi non la vedono." come="Un file resta 120 giorni dall'ultimo uso, poi si cancella da solo." perche="Per riprendere un file già caricato senza cercarlo di nuovo, o per fare pulizia." /></h2>
      <ArchivioClient />
    </div>
  );
}
