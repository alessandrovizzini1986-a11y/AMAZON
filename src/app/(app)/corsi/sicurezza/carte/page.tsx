import { requireUser } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import { GIRO_SICURO } from "@/content/corsi/sicurezza";
import { statoGiro } from "@/lib/corsi/sicurezza";

export const dynamic = "force-dynamic";
export const metadata = { title: "Le carte del giro sicuro — FleetDSP" };
const P = GIRO_SICURO;
const quando = (iso: string) => new Date(iso).toLocaleString("it-IT", { timeZone: "Europe/Rome", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });

/** Il mazzo: le sei Golden Rule, parola per parola. Una carta si gira quando si è fatta la sua fermata. */
export default async function CartePage() {
  const user = await requireUser();
  const s = await statoGiro(user.id);
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-5">
      <PageHeader eyebrow={`${P.titolo} · il mazzo`} title="Le Golden Rule" subtitle="Sei carte, una per regola. Le prendi lungo il giro e restano qui: sono il testo dei fogli di QHSE, parola per parola." backHref="/corsi/sicurezza" backLabel="La mappa del giro" />
      {P.carte.map((k) => {
        const f = P.fermate.find((x) => x.carte?.includes(k.id)), presa = !!f && s.fatte.has(f.slug), firma = s.firme.get(k.id);
        if (!presa) return (
          <section key={k.id} id={k.id} className="card scroll-mt-20 p-4 md:p-6" aria-disabled="true">
            <h2 className="text-[19px] font-semibold text-ink-faint">{k.titolo}</h2>
            <p className="mt-1 text-sm text-ink-muted">Carta ancora coperta: la prendi alla fermata «{f?.titolo}».</p>
          </section>
        );
        return (
          <section key={k.id} id={k.id} className="card flex scroll-mt-20 flex-col gap-3 p-4 md:p-6">
            <div className="flex flex-wrap items-baseline gap-x-3">
              <h2 className="text-[19px] font-semibold">{k.titolo}</h2><span className="text-xs text-ink-muted">Golden Rule · {k.rev}</span>
              {firma && <span className="ml-auto rounded-full bg-ok-soft px-3 py-1 text-xs font-semibold text-ok">Firmata il {quando(firma)}</span>}
            </div>
            <ol className="grid gap-2 md:grid-cols-2">
              {k.regole.map((r, i) => (
                <li key={r.titolo} className="flex flex-col gap-1 rounded-control border border-line bg-surface p-3 text-sm">
                  <span className="flex items-center gap-2 font-semibold"><span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-surface-sunken text-xs font-bold">{i + 1}</span>{r.titolo}</span>
                  {r.sotto && <span className="text-xs text-ink-muted">{r.sotto}</span>}
                  <ul className="mt-1 flex flex-col gap-1">
                    {r.si.map((x) => <li key={x} className="flex gap-2"><span className="font-bold text-ok" aria-label="Sì">✓</span><span>{x}</span></li>)}
                    {r.no.map((x) => <li key={x} className="flex gap-2"><span className="font-bold text-danger" aria-label="No">✗</span><span>{x}</span></li>)}
                  </ul>
                  {r.allarme && <p className="mt-1 rounded-control bg-danger-soft px-3 py-2 text-sm font-semibold text-danger">{r.allarme}</p>}
                </li>
              ))}
            </ol>
            <blockquote className="rounded-control px-4 py-3 text-center text-[17px] font-semibold text-ink-inverse" style={{ background: "var(--color-brand)" }}>{k.frase}</blockquote>
            <p className="flex flex-wrap gap-2 text-xs font-semibold uppercase tracking-wide text-ink-muted">{k.motto.map((m) => <span key={m} className="rounded-full bg-surface-sunken px-3 py-1">{m}</span>)}</p>
          </section>
        );
      })}
    </div>
  );
}
