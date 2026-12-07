import { requireSuperAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import { Decidi } from "./Decidi";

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

/** Le richieste di modifica fatte nella chat dell'assistente: le lavora Claude Code e qui si vede a che punto sono. */
export default async function RichiestePage() {
  await requireSuperAdmin();
  const tutte = await db.richiestaSviluppo.findMany({ orderBy: { creatoIl: "desc" }, take: 200, include: { allegati: { select: { id: true, nome: true } } } });
  // prima quelle che aspettano una decisione
  const righe = [...tutte.filter((r) => r.stato === "DA_APPROVARE"), ...tutte.filter((r) => r.stato !== "DA_APPROVARE")];
  return (
    <div className="flex flex-col gap-5">
      <PageHeader eyebrow="Impostazioni" title="Richieste di modifica"
        subtitle="Quelle chieste nella chat dell'assistente (✦ Chiedi). Quelle degli altri utenti aspettano la tua approvazione; le approvate le legge Claude Code alla sessione di sviluppo. Qui vedi lo stato, la risposta e il link alla modifica." />
      {righe.length === 0 ? <p className="card p-5 text-sm text-ink-muted">Ancora nessuna richiesta. Nella chat scrivi cosa vorresti cambiare nel sito: l&apos;assistente riassume e, se confermi, la salva qui.</p> : (
        <div className="flex flex-col gap-3">
          {righe.map((r) => (
            <section key={r.id} className="card flex flex-col gap-2 p-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-sm text-ink-muted">#{r.numero}</span>
                <h2 className="text-base font-semibold">{r.titolo}</h2>
                <span className={STATO[r.stato]?.classe ?? "badge-neutral"}>{STATO[r.stato]?.testo ?? r.stato}</span>
                <span className="ml-auto text-xs text-ink-muted">{r.creatoDa} · {quando(r.creatoIl)}{r.pagina ? ` · da ${r.pagina}` : ""}</span>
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
          ))}
        </div>
      )}
    </div>
  );
}
