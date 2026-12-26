import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import type { Inventario, Ordine, Quantita, RigaOrdine, StatoOrdine } from "@/domain/dpi/dpi";
import { DpiClient } from "./DpiClient";

export const dynamic = "force-dynamic";
export const metadata = { title: "Divise e DPI — FleetDSP" };

export default async function DiviseDpiPage() {
  const user = await requireUser();
  if (!can(user, "spedizioni.view")) redirect("/");
  const [inv, ord] = await Promise.all([
    db.dpiInventario.findMany({ orderBy: [{ data: "asc" }, { formId: "asc" }] }).catch(() => null),
    db.dpiOrdine.findMany({ orderBy: [{ data: "desc" }, { creatoIl: "desc" }] }).catch(() => null),
  ]);
  // una lettura che non riesce non è «nessun form»: si dice e basta
  if (!inv || !ord) return (
    <div className="flex flex-col gap-5">
      <PageHeader pagina="/divise-dpi" title="Divise e DPI" />
      <p role="alert" className="card p-5 text-sm text-warn">Non riesco a leggere inventari e ordini adesso. Ricarica la pagina.</p>
    </div>
  );
  const inventari: Inventario[] = inv.map((x) => ({ formId: x.formId, station: x.station, data: x.data, compilatoIl: x.compilatoIl, compilatoDa: x.compilatoDa, quantita: x.quantita as Quantita }));
  const ordini: Ordine[] = ord.map((x) => ({ id: x.id, numero: x.numero, data: x.data, destinazione: x.destinazione, fornitore: x.fornitore, stato: x.stato as StatoOrdine, arrivatoIl: x.arrivatoIl, note: x.note, righe: x.righe as RigaOrdine[] }));
  return (
    <div className="flex flex-col gap-5">
      <PageHeader pagina="/divise-dpi" title="Divise e DPI"
        subtitle="Quante divise e quante protezioni (DPI: scarpe, guanti, gilet) ha ogni station, e cosa sta arrivando." />
      <DpiClient inventari={inventari} ordini={ordini} oggi={new Date().toISOString().slice(0, 10)} />
    </div>
  );
}
