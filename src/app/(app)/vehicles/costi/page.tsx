import Link from "next/link";
import { redirect } from "next/navigation";
import { PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { puoAprire } from "@/components/navModel";
import { sezioneCosti } from "@/lib/flotta/costiMese";
import { CostiNoleggio } from "../../dashboard/CostiNoleggio";

export const dynamic = "force-dynamic";
export const metadata = { title: "Stima costi dei mezzi — FleetDSP" };

/**
 * Mezzi → Stima costi dei mezzi (richiesta n. 12 del sito, 23/12/2026): la tabella della mail «Stima costi» stava solo in
 * fondo a «Situazione per stazione», che il titolare non ha nel menu. Qui c'è la stessa tabella, con lo stesso conto
 * (`sezioneCosti`): la vede chi la vedeva già lì, cioè l'ufficio (ruolo ADMIN).
 */
export default async function CostiMezziPage({ searchParams }: { searchParams: Promise<{ mese?: string }> }) {
  const user = await requireUser();
  if (user.role !== "ADMIN") redirect("/vehicles");
  const dati = await sezioneCosti((await searchParams).mese);
  return (
    <div className="flex flex-col gap-2">
      <PageHeader pagina="/vehicles/costi" title="Stima costi dei mezzi"
        subtitle="Quanto costano i furgoni nel mese, Amazon e GLS a parte, noleggiatore per noleggiatore. Di solito si manda nell'ultima settimana del mese: premi «Copia per la mail» e incollala." />
      {user.superAdmin && <p className="mb-2 text-sm text-ink-muted">Il lunedì dell'ultima settimana del mese, alle 14, il sito ti ricorda di mandarla.</p>}
      <CostiNoleggio {...dati} base="/vehicles/costi" />
      {can(user, "import.run") && puoAprire(user, "/vehicles/aggiorna") && <p className="mt-2 text-sm"><Link href="/vehicles/aggiorna#fattura-mese" className="text-brand underline">Carica la fattura Europcar del mese</Link>: nel mese della fattura Cruscotto e «Quanto ci resta» usano quello che Europcar ha fatturato davvero.</p>}
      {puoAprire(user, "/costi/meta-mese") && <p className="mt-2 text-sm">Nella stessa mail va anche il costo delle persone: <Link href="/costi/meta-mese" className="text-brand underline">Stima di metà mese</Link>.</p>}
      <p className="mt-2 text-sm text-ink-muted">La stessa tabella è in fondo a <Link href="/dashboard#costo-flotta" className="text-brand underline">Situazione per stazione</Link>. Il costo dei furgoni station per station, dentro ricavi e margine, è in <Link href="/conto-economico" className="text-brand underline">Quanto ci resta</Link>.</p>
    </div>
  );
}
