import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { PageHeader } from "@/components/ui";
import { ConsuntivoClient } from "./ConsuntivoClient";

export const dynamic = "force-dynamic";
export const metadata = { title: "Consuntivo contabile — FleetDSP" };

export default async function ConsuntivoPage() {
  const user = await requireUser();
  if (!can(user, "import.run")) redirect("/fatture-amazon/rimborsi");
  return (
    <div className="flex flex-col gap-5">
      <PageHeader pagina="/fatture-amazon/rimborsi/consuntivo" title="Consuntivo contabile"
        subtitle="I costi e i ricavi registrati in contabilità, per Amazon (CDC 5569) e GLS (CDC 5565). Carburante, pedaggi e parcheggi valgono nei Rimborsi al posto dei costi stimati; personale, furgoni e le altre voci servono al Cruscotto per i costi per rotta." />
      <Link href="/fatture-amazon/rimborsi" className="text-sm text-brand underline">← Torna ai Rimborsi</Link>
      <ConsuntivoClient />
    </div>
  );
}
