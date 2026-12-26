import { requireUser } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { apreFileGls } from "@/lib/gls/accesso";
import { PageHeader } from "@/components/ui";
import { VerificaGlsClient } from "./VerificaGlsClient";

export const dynamic = "force-dynamic";
export const metadata = { title: "Presenze GLS — FleetDSP" };

export default async function VerificaGlsPage() {
  const user = await requireUser();
  return (
    <div>
      <PageHeader
        pagina="/presenze/gls"
        title="Presenze GLS"
        subtitle="Le ore scritte nel file delle presenze tornano con chi era in giro, in malattia, o ha timbrato?"
      />
      <VerificaGlsClient puoCompilare={can(user, "presenze.run")} puoFile={await apreFileGls(user)} />
    </div>
  );
}
