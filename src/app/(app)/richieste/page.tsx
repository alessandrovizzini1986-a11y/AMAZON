import { requireSuperAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import { Decidi } from "./Decidi";
import Link from "next/link";
import { Guida } from "@/components/Guida";

export const dynamic = "force-dynamic";
export const metadata = { title: "Richieste di modifica — FleetDSP" };

const STATO: Record<string, { testo: string; classe: string }> = {
  DA_APPROVARE: { testo: "Da approvare", classe: "badge-warn" },
  NUOVA: { testo: "Nuova", classe: "badge-info" },
  IN_LAVORO: { testo: "In lavoro", classe: "badge-warn" },
  FATTA: { testo: "Fatta", classe: "badge-ok" },
  SCARTATA: { testo: "Scartata", classe: "badge-neutral" },
};
const quando = (d: Date) => d.toLocaleString("it-IT", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Rome" });

/** Le richieste di modifica dalla chat dell'assistente e da «Scrivi all'ufficio»: le lavora la sessione di sviluppo e qui si vede a che punto sono. */
export default async function RichiestePage() {
  await requireSuperAdmin();
  const tutte = await db.richiestaSviluppo.findMany({ orderBy: { creatoIl: "desc" }, take: 200, include: { allegati: { select: { id: true, nome: true } } } });
  // prima quelle che aspettano una decisione
  const righe = [...tutte.filter((r) => r.stato === "DA_APPROVARE"), ...tutte.filter((r) => r.stato !== "DA_APPROVARE")];
  // aperte = ancora da decidere o da fare; chiuse (fatte, scartate) restano in un elenco a richiesta
  const CHIUSE = ["FATTA", "SCARTATA"];
  const aperte = righe.filter((r) => !CHIUSE.includes(r.stato)), chiuse = righe.filter((r) => CHIUSE.includes(r.stato));
  const daDecidere = righe.filter((r) => r.stato === "DA_APPROVARE").length;
  const scheda = (r: (typeof righe)[number]) => (
            <section key={r.id} className="card flex flex-col gap-2 p-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-sm text-ink-muted">#{r.numero}</span>
                <h2 className="text-base font-semibold">{r.titolo}</h2>
                <span className={STATO[r.stato]?.classe ?? "badge-neutral"}>{STATO[r.stato]?.testo ?? r.stato}</span>
                <span className="ml-auto text-xs text-ink-muted">{r.creatoDa} · {quando(r.creatoIl)}{r.pagina ? <> · da {r.pagina.startsWith("/") ? <Link href={r.pagina} className="underline">{r.pagina}</Link> : r.pagina}</> : null}</span>
              </div>
              <p className="whitespace-pre-wrap text-sm">{r.descrizione}</p>
              {r.allegati.length > 0 && (
                <p className="flex flex-wrap gap-2 text-xs">Allegati: {r.allegati.map((a) => <a key={a.id} className="text-brand underline" href={`/api/richieste/${a.id}`}>{a.nome}</a>)}</p>
              )}
              {r.stato === "DA_APPROVARE" && <Decidi id={r.id} />}
              {(r.risposta || r.pr) && (
                <div className="rounded-control bg-surface px-3 py-2 text-sm">
                  {r.risposta && <p className="whitespace-pre-wrap">{r.risposta}</p>}
                  {r.pr && /^https:\/\/github\.com\//.test(r.pr) && <a className="text-xs text-brand underline" href={r.pr} target="_blank" rel="noreferrer">Vedi la modifica</a>}
                </div>
              )}
            </section>
  );
  return (
    <div className="flex flex-col gap-5">
      <PageHeader eyebrow="Impostazioni" title="Richieste di modifica"
        subtitle="Quelle fatte nella chat dell'assistente (✦ Chiedi) e i messaggi di «Scrivi all'ufficio». Quelle degli altri aspettano il tuo sì; dopo, le fa la sessione di sviluppo. Qui vedi a che punto sono, la risposta e il collegamento alla modifica." />
      {righe.length === 0 ? <p className="card p-5 text-sm text-ink-muted">Ancora nessuna richiesta. Nella chat scrivi cosa vorresti cambiare nel sito: l&apos;assistente riassume e, se confermi, la salva qui.</p> : (
        <div className="flex flex-col gap-3">
          <p className="text-sm">
            <b>{daDecidere}</b> da approvare · <b>{aperte.length - daDecidere}</b> nuove o in lavoro · {chiuse.length} chiuse (fatte o scartate)
            <Guida
              cosa="Le richieste di modifica del sito: prima quelle che aspettano una tua decisione, poi quelle nuove o in lavoro. Fatte e scartate sono chiuse in fondo."
              da="La chat dell'assistente (✦ Chiedi), dove la richiesta si salva quando confermi, e «Scrivi all'ufficio», dove ogni messaggio diventa una richiesta da approvare. Tutte dicono da quale pagina sono partite."
              come="Ultime 200 richieste, dalla più recente. Da approvare = chieste da altri utenti; nuove e in lavoro = da fare nella sessione di sviluppo."
              perche="Per sapere cosa aspetta te e cosa è già stato fatto, con il link alla modifica."
            />
          </p>
          {aperte.length === 0 ? <p className="card p-4 text-sm text-ink-muted">Nessuna richiesta aperta.</p> : aperte.map(scheda)}
          {chiuse.length > 0 && (
            <details className="flex flex-col gap-3">
              <summary className="cursor-pointer text-sm font-semibold text-brand">Fatte e scartate ({chiuse.length})</summary>
              <div className="mt-3 flex flex-col gap-3">{chiuse.map(scheda)}</div>
            </details>
          )}
        </div>
      )}
    </div>
  );
}
