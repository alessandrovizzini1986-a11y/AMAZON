import { requireSuperAdmin } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import { caricaCostoPerRotta } from "@/lib/personale/costoRotta";
import { RottaClient } from "./RottaClient";
import { compatta } from "./compatta";

export const dynamic = "force-dynamic";
export const metadata = { title: "Costo per rotta — FleetDSP" };

/** Costo di ogni driver SIC per rotta fatta: costo pieno del mese (payroll) ÷ rotte (calendario del LUL). Solo il super admin. */
export default async function PersonaleRottaPage() {
  await requireSuperAdmin();
  const d = await caricaCostoPerRotta();
  return (
    <div className="flex flex-col gap-5">
      <PageHeader eyebrow="Soldi" title="Costo per rotta"
        subtitle="Quanto ci costa ogni driver SIC per ogni rotta che fa davvero: costo pieno del mese (payroll) diviso le rotte del calendario delle buste. Le assenze non abbassano il costo quanto abbassano le rotte. La vedi solo tu." />
      {/* le righe vanno al browser in forma compatta (compatta.ts): stessi dati, un sesto del peso */}
      <RottaClient compatte={compatta(d.righe)} mesi={d.mesi} mesiPayroll={d.mesiPayroll} mesiBuste={d.mesiBuste} esclusi={d.esclusi} />
    </div>
  );
}
