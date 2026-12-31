import Link from "next/link";
import { requireProposta } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import { Esplodi } from "@/components/Esplodi";
import { renderMarkdown } from "@/lib/vademecum";
import { VademecumContent } from "@/app/(app)/vademecum/VademecumContent";
import { numeriDa } from "@/domain/gls/tariffa";
import { contiAParte, propostaInUso } from "@/lib/gls/tariffa";
import { PropostaVista } from "./PropostaVista";

export const dynamic = "force-dynamic";

/** La proposta finale di tariffa GLS, letta dal suo Excel. Il titolare e chi è in Configurazione `gls.tariffa.utenti` (solo questa pagina e questo file). */
export default async function PropostaPage() {
  const user = await requireProposta(), [x, conti] = await Promise.all([propostaInUso(), contiAParte()]);
  return (
    <div className="flex flex-col gap-5">
      <PageHeader pagina={user.superAdmin ? "/gls/tariffa" : undefined} title="Proposta di tariffa GLS" subtitle="Il prezzo che chiediamo a GLS per il 2027 e il 2028, e i conti che lo reggono."
        backHref={user.superAdmin ? "/gls/tariffa" : undefined} backLabel="Tariffa GLS" action={x ? <span className="flex flex-wrap gap-2">{user.proposta && <Link className="btn-secondary h-11" href="/gls/tariffa/proposta?tour=proposta">Rivedi il giro</Link>}<a className="btn-primary h-11" href="/api/gls/tariffa/proposta" download>Scarica l&apos;Excel</a></span> : undefined} />
      <p className="rounded-control bg-warn-soft px-4 py-3 text-sm">Riservata. A GLS si manda solo il primo foglio dell&apos;Excel, «PROPOSTA PER GLS»: gli altri hanno i nostri costi.</p>
      {x ? <PropostaVista x={x} /> : <p className="card p-5">Non lo so ancora: l&apos;Excel della proposta non è stato caricato.</p>}
      {conti.length > 0 && (
        <section id="conti" className="flex scroll-mt-28 flex-col gap-3">
          <div><h2 className="text-lg font-semibold">Conti a parte</h2><p className="text-sm text-ink-muted">Verifiche fatte fuori dalla proposta: i prezzi qui sopra non cambiano.</p></div>
          {conti.map((c) => (
            <Esplodi key={c.id} id={`conto-${c.id}`} titolo={c.titolo} riassunto={c.sintesi || undefined} aperto={conti.length === 1}>
              {numeriDa(c.numeri).length > 0 && <ul className="mb-4 grid gap-3 sm:grid-cols-3">{numeriDa(c.numeri).map((k) => <li key={k.nome} className="rounded-control bg-surface-sunken p-3"><span className="block text-sm text-ink-muted">{k.nome}</span><b className="block text-2xl tabular-nums">{k.valore}</b>{k.sotto && <span className="block text-sm text-ink-muted">{k.sotto}</span>}</li>)}</ul>}
              <VademecumContent html={renderMarkdown(c.testo)} />
              <p className="mt-3 text-xs text-ink-muted">Scritto il {c.scrittaIl.toLocaleDateString("it-IT", { timeZone: "Europe/Rome" })}. Hai un dubbio? Scrivilo in <Link className="text-brand underline" href="/segnala">Richieste modifica</Link>.</p>
            </Esplodi>
          ))}
        </section>
      )}
    </div>
  );
}
