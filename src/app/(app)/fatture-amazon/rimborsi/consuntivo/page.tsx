import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { meseScritto } from "@/lib/mesi";
import { can } from "@/lib/rbac";
import { PageHeader } from "@/components/ui";
import { puoAprire } from "@/components/navModel";
import { ConsuntivoClient, type DoveSiVede } from "./ConsuntivoClient";

export const dynamic = "force-dynamic";
export const metadata = { title: "Dati della contabilità (file FO) — FleetDSP" };

/** Le pagine che cambiano con questo file, nell'ordine in cui si guardano. */
const DOPO: DoveSiVede[] = [
  { href: "/conto-economico?mese={mese}", nome: "Quanto ci resta" },
  { href: "/conto-economico/rotta", nome: "Quanto costa una rotta" },
  { href: "/costi/consuntivo?fornitori=1#fornitori", nome: "Costi per fornitore" },
  { href: "/fatture-amazon/rimborsi?mese={mese}", nome: "Rimborsi" },
];

export default async function ConsuntivoPage() {
  const user = await requireUser();
  if (!can(user, "import.run")) redirect("/fatture-amazon/rimborsi");
  // fino a che mese il file è già stato caricato, per Amazon e per GLS; null = non si è potuto leggere
  const mesi = await db.consuntivoRiga.groupBy({ by: ["cdc", "anno"], _max: { mese: true } }).catch(() => null);
  const ultimo = (cdc: string) => (mesi ?? []).filter((r) => r.cdc === cdc && r._max.mese).map((r) => `${r.anno}-${String(r._max.mese).padStart(2, "0")}`).sort().at(-1);
  const fino = ([["Amazon", "5569"], ["GLS", "5565"]] as const).map(([nome, cdc]) => { const m = ultimo(cdc); return `${nome}: ${m ? meseScritto(m) : "ancora nessun mese"}`; }).join(" · ");
  const dopo = DOPO.filter((d) => puoAprire(user, d.href.split("?")[0]));
  return (
    <div className="flex flex-col gap-5">
      <PageHeader pagina="/fatture-amazon/rimborsi/consuntivo" title="Dati della contabilità (file FO)" backHref="/fatture-amazon/rimborsi" backLabel="Rimborsi"
        subtitle="Qui si carica il file della contabilità, per Amazon e GLS." />
      <p className="text-[17px] font-semibold">{mesi ? `Ultimo mese caricato. ${fino}.` : "Non riesco a leggere fino a che mese è caricato. Ricarica la pagina."}</p>
      {dopo.length > 0 && <p className="text-sm text-ink-muted">I numeri si leggono in: {dopo.map((d, i) => <span key={d.nome}>{i > 0 && " · "}<Link className="text-brand underline" href={d.href.replace("?mese={mese}", "")}>{d.nome}</Link></span>)}</p>}
      <ConsuntivoClient dopo={dopo} />
    </div>
  );
}
