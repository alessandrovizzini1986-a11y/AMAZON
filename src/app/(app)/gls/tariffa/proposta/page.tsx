import Link from "next/link";
import { requireProposta } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import { propostaInUso } from "@/lib/gls/tariffa";
import { PropostaVista } from "./PropostaVista";

export const dynamic = "force-dynamic";

/** La proposta finale di tariffa GLS, letta dal suo Excel. Il titolare e chi è in Configurazione `gls.tariffa.utenti` (solo questa pagina e questo file). */
export default async function PropostaPage() {
  const user = await requireProposta(), x = await propostaInUso();
  return (
    <div className="flex flex-col gap-5">
      <PageHeader pagina={user.superAdmin ? "/gls/tariffa" : undefined} title="Proposta di tariffa GLS" subtitle="Il prezzo che chiediamo a GLS per il 2027 e il 2028, e i conti che lo reggono."
        backHref={user.superAdmin ? "/gls/tariffa" : undefined} backLabel="Tariffa GLS" action={x ? <span className="flex flex-wrap gap-2">{user.proposta && <Link className="btn-secondary h-11" href="/gls/tariffa/proposta?tour=proposta">Rivedi il giro</Link>}<a className="btn-primary h-11" href="/api/gls/tariffa/proposta" download>Scarica l&apos;Excel</a></span> : undefined} />
      <p className="rounded-control bg-warn-soft px-4 py-3 text-sm">Riservata. A GLS si manda solo il primo foglio dell&apos;Excel, «PROPOSTA PER GLS»: gli altri hanno i nostri costi.</p>
      {x ? <PropostaVista x={x} /> : <p className="card p-5">Non lo so ancora: l&apos;Excel della proposta non è stato caricato.</p>}
    </div>
  );
}
