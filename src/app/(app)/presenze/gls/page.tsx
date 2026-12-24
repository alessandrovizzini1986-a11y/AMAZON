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
        subtitle="Il file presenze torna con chi era in giro, con i certificati di malattia, con le timbrature e con l'orario di contratto? La pagina apre da sola gli ultimi file GLS caricati, da chiunque: tu scegli fino a che giorno controllare."
      />
      <VerificaGlsClient puoCompilare={can(user, "presenze.run")} puoFile={await puoCaricareGls(user)} />
    </div>
  );
}
