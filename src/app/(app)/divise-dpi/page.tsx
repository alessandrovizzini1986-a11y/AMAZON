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
    db.dpiInventario.findMany({ orderBy: [{ data: "asc" }, { formId: "asc" }] }).catch(() => []),
    db.dpiOrdine.findMany({ orderBy: [{ data: "desc" }, { creatoIl: "desc" }] }).catch(() => []),
  ]);
  const inventari: Inventario[] = inv.map((x) => ({ formId: x.formId, station: x.station, data: x.data, compilatoIl: x.compilatoIl, compilatoDa: x.compilatoDa, quantita: x.quantita as Quantita }));
  const ordini: Ordine[] = ord.map((x) => ({ id: x.id, numero: x.numero, data: x.data, destinazione: x.destinazione, fornitore: x.fornitore, stato: x.stato as StatoOrdine, arrivatoIl: x.arrivatoIl, note: x.note, righe: x.righe as RigaOrdine[] }));
  return (
    <div className="flex flex-col gap-5">
      <PageHeader pagina="/divise-dpi" title="Divise e DPI"
        subtitle="Le giacenze di scarpe, gilet, guanti e divise di ogni station, dall'ultimo form di inventario che ha compilato. Carichi l'export del form ogni mese; gli ordini li segni qui, così vedi cosa c'è e cosa sta arrivando prima di ordinare." />
      <DpiClient inventari={inventari} ordini={ordini} oggi={new Date().toISOString().slice(0, 10)} />
    </div>
  );
}
