import { Guida } from "@/components/Guida";
import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import { puoAprire } from "@/components/navModel";
import { DAL_GIRO } from "@/domain/fatture/allinea";
import { statoNumeri } from "./dati";
import { fraseFatture } from "./sintesi";

export const dynamic = "force-dynamic";
export const metadata = { title: "Fatture Amazon — FleetDSP" };

export default async function FatturePage() {
  const user = await requireUser();
  if (!can(user, "fatture.registro")) redirect(can(user, "fatturato.view") ? "/fatture-amazon/fatturato" : "/");
  const [{ ultimo }, tot, righe, inAttesa] = await Promise.all([
    statoNumeri(),
    db.amazonInvoice.count().catch(() => 0),
    db.amazonInvoiceLine.count().catch(() => 0),
    db.amazonInvoice.count({ where: DAL_GIRO }).catch(() => null),
  ]);
  const frase = fraseFatture({ ultimo, inAttesa });
  const annoOra = new Date().getFullYear();
  const card = (l: string, v: string, href: string, guida: { cosa: string; da: string; come?: string; perche?: string }, warn = false) => (
    <Link href={href} className={`card p-4 hover:border-brand ${warn ? "border-warn bg-warn-soft" : ""}`}>
      <div className="text-sm font-medium text-ink-muted">{l}<Guida {...guida} /></div>
      <div className={`text-2xl font-bold ${warn ? "text-warn" : ""}`}>{v}</div>
    </Link>
  );
  return (
    <div className="flex flex-col gap-6">
      <PageHeader pagina="/fatture-amazon" title="Fatture"
        subtitle="Le fatture Amazon arrivate, da scaricare in Excel." />
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <p className="min-w-0 text-[17px] font-semibold [overflow-wrap:anywhere]">{frase.testo}</p>
        {frase.daPrendere && can(user, "fatture.import") && puoAprire(user, "/fatture-amazon/importa") && <Link href="/fatture-amazon/importa#da-copiare" className="btn-secondary min-h-10">Copia nel tuo Excel →</Link>}
      </div>
      <section className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {card("Ultima fattura arrivata", ultimo ?? "—", "/fatture-amazon/registro", { cosa: "La fattura Amazon con il numero più alto.", da: "le fatture nel sito", perche: "Per sapere fino a dove arrivano." })}
        {card("Fatture nel sito", `${tot.toLocaleString("it-IT", { useGrouping: "always" })}, con ${righe.toLocaleString("it-IT", { useGrouping: "always" })} righe`, "/fatture-amazon/registro", { cosa: "Quante fatture Amazon ci sono nel sito, e quante righe hanno.", da: "le fatture arrivate con il giro del portale, i PDF caricati a mano e lo storico", perche: "Per vedere se l'ultimo caricamento è entrato." })}
      </section>
      <section className="card flex flex-col gap-3 p-4 md:p-5">
        <h2 className="text-[19px] font-semibold">Tutto l&apos;anno in un Excel<Guida cosa={"Un Excel con tutte le fatture e tutte le righe dell'anno, nelle stesse 16 colonne di fatt_2026."} da={"le fatture Amazon nel sito"} come={"In un foglio a parte ci sono le righe dei servizi dell'anno prima fatturati quest'anno."} perche={"Così non devi tenere aggiornato a mano il tuo Excel: lo scarichi quando ti serve."} /></h2>
        <p className="text-sm text-ink-muted">Le stesse righe e colonne del tuo Excel (foglio fatt_2026), sempre aggiornate.</p>
        <div className="flex flex-wrap gap-3">
          {[annoOra, annoOra - 1].map((a) => <a key={a} className="btn-secondary" href={`/api/fatture/completo?anno=${a}`}>Scarica il {a} in Excel</a>)}
        </div>
      </section>
    </div>
  );
}
