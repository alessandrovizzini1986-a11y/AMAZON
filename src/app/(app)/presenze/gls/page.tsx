import { requireUser } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import { VerificaGlsClient } from "./VerificaGlsClient";

export const dynamic = "force-dynamic";
export const metadata = { title: "Verifica GLS — FleetDSP" };

export default async function VerificaGlsPage() {
  await requireUser();
  return (
    <div>
      <PageHeader
        eyebrow="Personale · Presenze · GLS Castel Maggiore"
        title="Verifica GLS: presenze, Zucchetti, log e timbrature"
        subtitle="Trascina il file presenze del mese, lo Zucchetti con gli orari standard, il log giornaliero e l'export delle timbrature. Il sito ti dice dove le ore non tornano con l'orario di contratto, chi è uscito in giro senza ore (o ha ore senza essere uscito), chi non timbra e quando. I file restano in questo browser."
      />
      <VerificaGlsClient />
    </div>
  );
}
