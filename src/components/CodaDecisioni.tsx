import Link from "next/link";
import { Guida } from "@/components/Guida";
import { BottoniDecisione } from "@/components/BottoniDecisione";
import type { CodaLetta } from "@/lib/coda";
import { MAX_VOCI, GIORNI_NON_SERVE, NON_SERVE_PER_DECLASSARE, NIENTE_NEI_CONTROLLI_FATTI, sonoSenzaDato, type VoceMostrata } from "@/domain/coda";

const gma = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;
const ETICHETTA = { alta: "Urgente", media: "Importante", bassa: "Quando puoi" } as const;
const CLASSE = { alta: "badge-danger", media: "badge-warn", bassa: "badge-neutral" } as const;

/**
 * Il collegamento di una voce. La coda sta in Da fare: una voce che porta a un punto di Da fare (il carico delle settimane)
 * resta nella stessa pagina, e lì serve un collegamento normale: quello di Next non apre la sezione chiusa.
 */
function Vai({ href, className, children }: { href: string; className: string; children: React.ReactNode }) {
  return href.startsWith("/home#") ? <a href={href.slice("/home".length)} className={className}>{children}</a> : <Link href={href} className={className}>{children}</Link>;
}

function Voce({ v, oggi }: { v: VoceMostrata; oggi: string }) {
  const tardi = v.scadenza && v.scadenza < oggi;
  return (
    <article className="card flex flex-col gap-2 p-4 md:p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="font-semibold"><Vai href={v.href} className="hover:underline">{v.titolo}</Vai></h3>
        <span className={CLASSE[v.gravitaVera]}>{ETICHETTA[v.gravitaVera]}</span>
      </div>
      <p className="text-sm">{v.contesto}</p>
      {/* senza un importo «in gioco» ripeterebbe i casi già scritti nella frase sopra; senza una data «entro» non dice niente */}
      <dl className="flex flex-wrap gap-x-4 gap-y-0.5 text-xs text-ink-muted">
        {!!v.impattoEuro && <div><dt className="inline">In gioco: </dt><dd className="inline font-medium text-ink">{v.impattoTesto}</dd></div>}
        <div><dt className="inline">Chi: </dt><dd className="inline font-medium text-ink">{v.responsabile}</dd></div>
        {v.scadenza && <div><dt className="inline">Entro: </dt><dd className={`inline font-medium ${tardi ? "text-danger" : "text-ink"}`}>{gma(v.scadenza)}</dd></div>}
      </dl>
      <ul className="flex flex-col gap-1 text-sm">
        {v.opzioni.map((o) => (
          <li key={o.etichetta}><span className="font-medium">{o.href ? <Vai href={o.href} className="text-brand underline">{o.etichetta}</Vai> : o.etichetta}</span> <span className="text-ink-muted">→ {o.conseguenza}</span></li>
        ))}
      </ul>
      {v.nota && <p className="rounded-control bg-warn-soft px-3 py-1.5 text-xs text-warn">{v.nota}</p>}
      {v.perche && <p className="text-xs text-ink-muted">{v.perche}</p>}
      <BottoniDecisione chiave={v.chiave} tipo={v.tipo} impronta={v.impronta} />
    </article>
  );
}

/**
 * «Decisioni di oggi» in Da fare (solo super admin): le poche cose da decidere, prima le più gravi e con più soldi in gioco.
 * La coda la legge la pagina, una volta sola: serve anche alla frase in testa.
 */
export function CodaDecisioni({ oggi, c }: { oggi: string; c: CodaLetta }) {
  return (
    <section aria-labelledby="decisioni-titolo" id="decisioni" data-tour="decisioni" className="scroll-mt-28">
      <h2 id="decisioni-titolo" className="mb-3 text-[19px] font-semibold">Decisioni di oggi {c.inVista.length > 0 && <span className="ml-1 rounded-full bg-brand px-2 py-0.5 align-middle text-xs font-semibold text-white">{c.inVista.length + c.altre.length}</span>}
        <Guida cosa="Le cose che chiedono una tua decisione, ognuna con il contesto, chi la deve fare, entro quando, i soldi in gioco e cosa succede con ogni scelta."
          da="Quello che il sito sa già: i controlli di Cosa non torna, i dati che mancano, Totali a confronto, anomalie per rotta, persone per le rotte, scadenze e doppioni."
          come={`Ordine: urgente, importante, quando puoi; poi quelle con la scadenza passata, poi i soldi in gioco, poi la scadenza più vicina. In vista le prime ${MAX_VOCI}. «L'ho fatto» non nasconde la voce: sparisce solo quando il dato cambia davvero. «Rimanda» la nasconde fino alla data scelta. «Non serve» la nasconde per ${GIORNI_NON_SERVE} giorni, ma torna se il dato cambia; dopo ${NON_SERVE_PER_DECLASSARE} «non serve» in 90 giorni le voci di quel tipo scendono più in basso. Nessuna voce cambia i dati da sola, e le decisioni restano registrate.`}
          perche="Per partire ogni giorno da poche decisioni, le più importanti, invece che da tutte le pagine." />
      </h2>
      {c.nonLette.length > 0 && <p role="status" className="mb-3 rounded-control bg-warn-soft px-4 py-3 text-sm text-warn">Non riesco a leggere: {c.nonLette.join(", ")}. Le decisioni che vengono da lì non ci sono. Ricarica la pagina.</p>}
      {c.inVista.length === 0 ? c.nonLette.length > 0 ? null : c.senzaDato > 0 ? (
        <p className="rounded-control bg-surface px-4 py-3 text-sm">{NIENTE_NEI_CONTROLLI_FATTI}: <Link href="/controlli" className="text-brand underline">{sonoSenzaDato(c.senzaDato)}</Link>{c.parte.length ? ` (${c.parte.length} messe da parte)` : ""}.</p>
      ) : (
        <p className="rounded-control bg-ok-soft px-4 py-3 text-sm text-ok">✓ Niente da decidere oggi{c.parte.length ? ` (${c.parte.length} messe da parte)` : ""}.</p>
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">{c.inVista.map((v) => <Voce key={v.chiave} v={v} oggi={oggi} />)}</div>
      )}
      {c.senzaDato > 0 && (c.inVista.length > 0 || c.nonLette.length > 0) && <p className="mt-3 text-sm text-ink-muted">Dei controlli, <Link href="/controlli" className="underline">{sonoSenzaDato(c.senzaDato)}</Link>: lì non so se c&apos;è qualcosa da decidere.</p>}
      {c.altre.length > 0 && (
        <details className="mt-3">
          <summary className="cursor-pointer text-sm font-semibold">Altre {c.altre.length} da decidere, meno urgenti</summary>
          <div className="mt-2 grid gap-3 lg:grid-cols-2">{c.altre.map((v) => <Voce key={v.chiave} v={v} oggi={oggi} />)}</div>
        </details>
      )}
      {c.parte.length > 0 && (
        <details className="mt-3">
          <summary className="cursor-pointer text-sm text-ink-muted">Messe da parte: {c.parte.length}</summary>
          <ul className="mt-2 flex flex-col gap-1 text-sm">
            {c.parte.map(({ voce, decisione }) => (
              <li key={voce.chiave}><Vai href={voce.href} className="underline">{voce.titolo}</Vai> <span className="text-ink-muted">— {decisione.azione === "RIMANDATO" ? `rimandata fino al ${gma(decisione.finoAl!)}` : `«non serve» dal ${gma(decisione.creataIl.slice(0, 10))}, torna se il dato cambia`}: {decisione.motivo}</span></li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
