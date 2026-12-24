import { requireUser } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { puoCaricareGls } from "@/lib/gls/file";
import { PageHeader } from "@/components/ui";
import { VerificaGlsClient } from "./VerificaGlsClient";

export const dynamic = "force-dynamic";
export const metadata = { title: "Verifica GLS — FleetDSP" };

export default async function VerificaGlsPage() {
  const user = await requireUser();
  return (
    <div>
      <PageHeader
        pagina="/presenze/gls"
        title="Verifica GLS: presenze, Zucchetti, log e timbrature"
        subtitle="La pagina apre da sola gli ultimi file GLS caricati, da chiunque. Scegli fino a che giorno controllare: il sito ti dice chi era in giro nel log ma non ha ore nel file presenze, dove malattia e certificati non tornano, chi non timbra, e dove le ore non tornano con l'orario di contratto."
      />
      <VerificaGlsClient puoCompilare={can(user, "presenze.run")} puoFile={await puoCaricareGls(user)} />
    </div>
  );
}
