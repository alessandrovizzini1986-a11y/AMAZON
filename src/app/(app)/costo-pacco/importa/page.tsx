import { requireSuperAdmin } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import { Guida } from "@/components/Guida";
import { SchedeCpp } from "../comune";
import { ImportaClient } from "./ImportaClient";
import { CopiaPreferito } from "./CopiaPreferito";

export const dynamic = "force-dynamic";
export const metadata = { title: "Costo per pacco: importa dal portale — FleetDSP" };

export default async function ImportaPage() {
  const user = await requireSuperAdmin();
  return (
    <div className="flex flex-col gap-5">
      <PageHeader eyebrow="Soldi · Amazon" title="Importa dal portale Amazon" subtitle="Carica il file dell'estrattore: pacchi, DNR e resi per station e driver, e le rotte. Ogni caricamento aggiunge e aggiorna, non cancella mai niente." />
      <SchedeCpp attiva="/costo-pacco/importa" superAdmin={!!user.superAdmin} />
      <section className="card p-4 text-sm md:p-5">
        <h2 className="mb-2 text-[19px] font-semibold">Come si estrae (2 minuti, ogni settimana)<Guida cosa="I passi per scaricare i dati dal portale Amazon e caricarli qui." da="Il portale logistics.amazon.it e l'estrattore del kit «Costo per pacco»." come="L'estrattore chiama le pagine Performance, Delivery Associate e Consegna del portale e scarica un file JSON con i numeri per station, driver e rotta." perche="Il portale tiene i driver circa 53 settimane e le rotte circa 92 giorni: caricando ogni settimana non si perde niente." /></h2>
        <ol className="list-decimal pl-5">
          <li>Accedi a logistics.amazon.it.</li>
          <li>Clicca il preferito «Estrattore FleetDSP» (oppure F12 → Console e incolla lo script dell&apos;estrattore).</li>
          <li>Date: dalle ultime 4 settimane a ieri (DNR e resi si assestano in circa due settimane). Avvia e aspetta il download.</li>
          <li>Trascina qui il file scaricato e premi «Conferma e carica».</li>
        </ol>
        <div className="mt-3"><CopiaPreferito /></div>
        <p className="mt-1 text-xs text-ink-muted">Non hai il preferito? Lo trovi anche in <a className="underline" href="/segnalibri">Strumenti e portali → Segnalibri</a>, con l&apos;esploratore del portale. Il preferito va creato una volta sola. Lo script parla solo con logistics.amazon.it e scarica il file sul tuo computer.</p>
      </section>
      <ImportaClient />
    </div>
  );
}
