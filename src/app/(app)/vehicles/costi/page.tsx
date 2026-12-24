import Link from "next/link";
import { redirect } from "next/navigation";
import { PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { puoAprire } from "@/components/navModel";
import { sezioneCosti } from "@/lib/flotta/costiMese";
import { CostiNoleggio } from "../../dashboard/CostiNoleggio";

export const dynamic = "force-dynamic";
export const metadata = { title: "Costo dei furgoni per noleggiatore — FleetDSP" };

/**
 * Mezzi → Costo per noleggiatore (richiesta n. 12 del sito, 23/12/2026): la tabella della mail «Stima costi» stava solo in
 * fondo a «Situazione per stazione», che il titolare non ha nel menu. Qui c'è la stessa tabella, con lo stesso conto
 * (`sezioneCosti`): la vede chi la vedeva già lì, cioè l'ufficio (ruolo ADMIN).
 */
export default async function CostiMezziPage({ searchParams }: { searchParams: Promise<{ mese?: string }> }) {
  const user = await requireUser();
  if (user.role !== "ADMIN") redirect("/vehicles");
  const dati = await sezioneCosti((await searchParams).mese);
  return (
    <div className="flex flex-col gap-2">
      <PageHeader pagina="/vehicles/costi" title="Costo dei furgoni per noleggiatore"
        subtitle="Quanto costano i furgoni in un mese, divisi tra Amazon e GLS e per noleggiatore. È la tabella da mandare con la stima dei costi: «Copia per la mail» la prepara già pronta da incollare." />
      <CostiNoleggio {...dati} base="/vehicles/costi" />
      {can(user, "import.run") && puoAprire(user, "/vehicles/aggiorna") && <p className="mt-2 text-sm"><Link href="/vehicles/aggiorna#fattura-mese" className="text-brand underline">Carica la fattura Europcar del mese</Link>: nel mese della fattura Cruscotto e «Quanto ci resta» usano quello che Europcar ha fatturato davvero.</p>}
      <p className="mt-2 text-sm text-ink-muted">La stessa tabella è in fondo a <Link href="/dashboard#costo-flotta" className="text-brand underline">Situazione per stazione</Link>. Il costo dei furgoni station per station, dentro ricavi e margine, è in <Link href="/conto-economico" className="text-brand underline">Quanto ci resta</Link>.</p>
    </div>
  );
}
