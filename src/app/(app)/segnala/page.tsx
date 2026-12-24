import { redirect } from "next/navigation";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import { STATO_MESSAGGIO } from "@/domain/segnala";
import { Scrivi } from "./Scrivi";

export const dynamic = "force-dynamic";
export const metadata = { title: "Scrivi all'ufficio — FleetDSP" };

const quando = (d: Date) => d.toLocaleString("it-IT", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Rome" });

/**
 * «Scrivi all'ufficio» (titolare 21/12/2026): una chat senza intelligenza artificiale. In alto i messaggi già mandati con
 * lo stato e la risposta, in basso dove si scrive. Ogni messaggio è una richiesta di modifica «da approvare» (/richieste).
 */
export default async function SegnalaPage({ searchParams }: { searchParams: Promise<{ da?: string }> }) {
  const user = await requireUser();
  if (!can(user, "segnala.invia")) redirect("/");
  const { da = "" } = await searchParams;
  const partenza = /^\/[a-z0-9\-/]{1,80}$/i.test(da) ? da : "";
  // gli ultimi 100, rimessi dal più vecchio al più nuovo: prendendo i primi 100 i messaggi nuovi un giorno non si vedrebbero più
  const miei = (await db.richiestaSviluppo.findMany({ where: { creatoDaId: user.id }, orderBy: { creatoIl: "desc" }, take: 100, include: { allegati: { select: { id: true, nome: true } } } })).reverse();
  // il testo com'è stato scritto: la prima riga della descrizione dice solo chi e come, e a chi scrive non serve
  const testo = (d: string) => d.replace(/^[^\n]*senza l'assistente\.\n\n/, "");

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      <PageHeader eyebrow="Tracking" title="Scrivi all'ufficio" subtitle="Un errore del sito, una cosa che vorresti diversa, un dubbio: scrivilo qui, con una schermata se ce l'hai. Non risponde un assistente automatico: il messaggio arriva al titolare, e la risposta la ritrovi in questa pagina." />
      {partenza && <p className="-mt-2 text-sm"><Link href={partenza} className="font-semibold text-brand underline">← Torna dove eri</Link></p>}

      {miei.length === 0 ? <p className="card p-4 text-sm text-ink-muted">Non hai ancora mandato messaggi. Quando ne mandi uno resta qui, con lo stato e la risposta.</p> : (
        <ol className="flex flex-col gap-3" aria-label="I tuoi messaggi">
          {miei.map((r) => (
            <li key={r.id} className="flex flex-col gap-2">
              <div className="ml-auto w-full max-w-[92%] rounded-card rounded-br-sm border border-line bg-brand-light p-3 text-sm">
                <p className="mb-1 flex flex-wrap items-center gap-2 text-xs text-ink-muted"><span className="font-mono">n. {r.numero}</span><span>{quando(r.creatoIl)}</span><span className={STATO_MESSAGGIO[r.stato]?.classe ?? "badge-neutral"}>{STATO_MESSAGGIO[r.stato]?.testo ?? r.stato}</span></p>
                <p className="whitespace-pre-wrap break-words">{testo(r.descrizione)}</p>
                {r.allegati.length > 0 && <p className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[13px]">{r.allegati.map((a) => <a key={a.id} className="break-all font-semibold text-brand underline" href={`/api/segnala/${a.id}`}>{a.nome}</a>)}</p>}
              </div>
              {r.risposta && (
                <div className="mr-auto w-full max-w-[92%] rounded-card rounded-bl-sm border border-line bg-surface-raised p-3 text-sm">
                  <p className="mb-1 text-xs font-semibold text-ink-muted">L&apos;ufficio risponde</p>
                  <p className="whitespace-pre-wrap break-words">{r.risposta}</p>
                </div>
              )}
            </li>
          ))}
        </ol>
      )}

      <Scrivi da={partenza} />
    </div>
  );
}
