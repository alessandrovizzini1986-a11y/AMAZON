import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { IMPORT_SPECS } from "@/domain/importing";
import { PageHeader, SourceNote } from "@/components/ui";
import { StatusBadge } from "@/components/ui";
import { fmtDateTime } from "@/lib/format";
import { puoAprire } from "@/components/navModel";
import { ImportWizard } from "./ImportWizard";

export const dynamic = "force-dynamic";

export default async function ImportPage() {
  const user = await requireRole("ADMIN");

  const jobs = await db.importJob.findMany({
    orderBy: { createdAt: "desc" },
    take: 30,
    include: { user: { select: { firstName: true, lastName: true } } },
  });

  const specs = Object.values(IMPORT_SPECS).map((s) => ({
    entity: s.entity,
    label: s.label,
    description: s.description,
    fields: s.fields.map((f) => ({ key: f.key, label: f.label, required: f.required })),
  }));

  return (
    <div>
      <PageHeader
        pagina="/import"
        title="Import iniziale"
        subtitle="Scarica il modello, riempilo, caricalo: vedi l'anteprima prima di salvare."
      />
      <div className="mb-5 flex flex-col gap-1 rounded-control bg-surface-sunken px-4 py-3 text-sm">
        <p><b>I mezzi e i canoni di ogni mese</b> non si caricano da qui: arrivano dalla Lista Targhe e dalle fatture dei noleggiatori, in {puoAprire(user, "/vehicles/aggiorna") ? <Link className="font-semibold text-brand underline" href="/vehicles/aggiorna">Aggiorna da Lista Targhe</Link> : "Aggiorna da Lista Targhe"}.</p>
        <p><b>Un utente nuovo</b> si crea in <Link className="font-semibold text-brand underline" href="/users">Utenti e accessi</Link>.</p>
      </div>
      <ImportWizard specs={specs} />

      <section className="card p-5 mt-6">
        <h2 className="font-semibold mb-3">Caricamenti fatti</h2>
        {jobs.length === 0 ? (
          <p className="text-sm text-ink-muted">Da qui nessuno ha ancora caricato niente.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="table-base">
              <thead>
                <tr>
                  <th>Data</th><th>Chi</th><th>Cosa</th><th>File</th>
                  <th>Esito</th><th>Righe salvate</th><th>Righe scartate</th><th>Cosa non andava</th>
                </tr>
              </thead>
              <tbody>
                {jobs.map((j) => {
                  const errors = (j.errorLog as { row: number; error: string }[] | null) ?? [];
                  return (
                    <tr key={j.id}>
                      <td className="whitespace-nowrap">{fmtDateTime(j.createdAt)}</td>
                      <td>{j.user.firstName} {j.user.lastName}</td>
                      <td>{IMPORT_SPECS[j.entity]?.label ?? j.entity}</td>
                      <td className="font-mono text-xs">{j.fileName}</td>
                      <td>
                        <StatusBadge tone={j.status === "COMPLETATO" ? "ok" : j.status === "PARZIALE" ? "warn" : "danger"}>
                          {j.status === "COMPLETATO" ? "salvato" : j.status === "PARZIALE" ? "salvato in parte" : "non salvato"}
                        </StatusBadge>
                      </td>
                      <td>{j.importedRows} su {j.totalRows}</td>
                      <td>{j.skippedRows}</td>
                      <td className="max-w-md">
                        {errors.length > 0 && (
                          <details>
                            <summary className="cursor-pointer text-xs text-ink-muted">{errors.length === 1 ? "1 riga" : `${errors.length} righe`}</summary>
                            <ul className="text-xs mt-1 space-y-0.5">
                              {errors.slice(0, 20).map((e, i) => (
                                <li key={i}><span className="font-mono">riga {e.row}</span>: {e.error}</li>
                              ))}
                            </ul>
                          </details>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <SourceNote>ultimi 30 caricamenti, dal più recente</SourceNote>
          </div>
        )}
      </section>
    </div>
  );
}
