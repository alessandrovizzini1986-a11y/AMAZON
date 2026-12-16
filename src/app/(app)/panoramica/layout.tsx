import { requireSuperAdmin } from "@/lib/auth";
import { schedeSezione } from "@/components/navModel";
import { Tabs } from "../fatture-amazon/Tabs";

/**
 * Panoramiche per area (titolare 16/12/2026): una voce sola nel menu e, in cima, le schede Azienda, Soldi, Persone, Mezzi.
 * Solo super admin: ci sono costi e persone.
 */
export default async function PanoramicaLayout({ children }: { children: React.ReactNode }) {
  const user = await requireSuperAdmin();
  const schede = schedeSezione(user.role, user.nascosti ?? [], "panoramica");
  return (
    <div>
      {schede.length > 1 && <Tabs etichetta="Sezioni Panoramica" schede={schede.map((v) => ({ href: v.href, label: v.short ?? v.label, exact: v.href === "/panoramica" }))} />}
      {children}
    </div>
  );
}
