import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { PageHeader } from "@/components/ui";
import { puoAprire } from "@/components/navModel";
import { ConsuntivoClient, type DoveSiVede } from "./ConsuntivoClient";

export const dynamic = "force-dynamic";
export const metadata = { title: "Consuntivo contabile — FleetDSP" };

/** Le pagine che cambiano con questo file, nell'ordine in cui si guardano. */
const DOPO: DoveSiVede[] = [
  { href: "/conto-economico?mese={mese}", nome: "Conto economico" },
  { href: "/conto-economico/rotta", nome: "Quanto costa una rotta" },
  { href: "/costi/consuntivo?fornitori=1#fornitori", nome: "Costi per fornitore" },
  { href: "/fatture-amazon/rimborsi?mese={mese}", nome: "Rimborsi" },
];

export default async function ConsuntivoPage() {
  const user = await requireUser();
  if (!can(user, "import.run")) redirect("/fatture-amazon/rimborsi");
  return (
    <div className="flex flex-col gap-5">
      <PageHeader pagina="/fatture-amazon/rimborsi/consuntivo" title="Consuntivo contabile"
        subtitle="I costi e i ricavi registrati in contabilità, per Amazon (CDC 5569) e GLS (CDC 5565). Carburante, pedaggi e parcheggi valgono nei Rimborsi al posto dei costi stimati; personale, furgoni e le altre voci servono al Conto economico, al costo di una rotta e al Cruscotto." />
      <Link href="/fatture-amazon/rimborsi" className="text-sm text-brand underline">← Torna ai Rimborsi</Link>
      <ConsuntivoClient dopo={DOPO.filter((d) => puoAprire(user, d.href.split("?")[0]))} />
    </div>
  );
}
