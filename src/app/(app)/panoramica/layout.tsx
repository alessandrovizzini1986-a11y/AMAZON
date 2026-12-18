import { requireUser } from "@/lib/auth";
import { schedeSezione } from "@/components/navModel";
import { Tabs } from "../fatture-amazon/Tabs";

/**
 * Panoramiche per area (titolare 16/12/2026): una voce sola nel menu e, in cima, le schede Azienda, Soldi, Persone, Mezzi.
 * Ogni pagina controlla da sé chi può aprirla: tutte solo il super admin (ci sono costi e persone), tranne i Mezzi, che
 * senza i costi li vede chi vede i mezzi. Chi vede una scheda sola non ha la riga delle schede.
 * Sul telefono le schede stanno su una riga che scorre di lato (`unaRiga`): la prima schermata è dei numeri.
 */
export default async function PanoramicaLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const schede = schedeSezione(user.role, user.nascosti ?? [], "panoramica");
  return (
    <div>
      {schede.length > 1 && <Tabs unaRiga etichetta="Sezioni Panoramica" schede={schede.map((v) => ({ href: v.href, label: v.short ?? v.label, exact: v.href === "/panoramica" }))} />}
      {children}
    </div>
  );
}
