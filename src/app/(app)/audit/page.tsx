import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { PageHeader, SourceNote, EmptyState } from "@/components/ui";
import { fmtDateTime } from "@/lib/format";
import Link from "next/link";

/** Righe mostrate subito; con "Mostra fino a 200 righe" (?tutte=1) si arriva alle ultime 200, come prima. */
const RIGHE_SUBITO = 50;
const RIGHE_MASSIMO = 200;

export const dynamic = "force-dynamic";

export default async function AuditPage({
  searchParams,
}: {
  searchParams: Promise<{ entity?: string; action?: string; user?: string; tutte?: string }>;
}) {
  await requireRole("ADMIN");
  const params = await searchParams;

  const where = {
    ...(params.entity ? { entity: params.entity } : {}),
    ...(params.action ? { action: { contains: params.action } } : {}),
    ...(params.user ? { user: { email: { contains: params.user } } } : {}),
  };

  const tutte = params.tutte === "1";
  const [lette, entities] = await Promise.all([
    db.auditLog.findMany({
      where,
      include: { user: { select: { email: true, firstName: true, lastName: true } } },
      orderBy: { createdAt: "desc" },
      // una riga in più del necessario: dice se ce ne sono altre da mostrare
      take: tutte ? RIGHE_MASSIMO : RIGHE_SUBITO + 1,
    }),
    db.auditLog.groupBy({ by: ["entity"], _count: true }),
  ]);

  const rows = tutte ? lette : lette.slice(0, RIGHE_SUBITO);
  const altre = !tutte && lette.length > RIGHE_SUBITO;
  const qsTutte = new URLSearchParams({ ...(params.entity ? { entity: params.entity } : {}), ...(params.action ? { action: params.action } : {}), ...(params.user ? { user: params.user } : {}), tutte: "1" }).toString();

  return (
    <div>
      <PageHeader
        eyebrow="Impostazioni"
        title="Registro attività"
        subtitle="Chi ha fatto cosa, quando — ogni azione applicativa è registrata. Solo Admin."
      />

      <form className="mb-4 flex flex-wrap gap-2" method="get">
        <select className="input max-w-52" name="entity" defaultValue={params.entity ?? ""}>
          <option value="">Tutte le entità</option>
          {entities.map((e) => <option key={e.entity} value={e.entity}>{e.entity} ({e._count})</option>)}
        </select>
        <input className="input max-w-52" name="action" placeholder="azione (es. fine.)" defaultValue={params.action ?? ""} />
        <input className="input max-w-52" name="user" placeholder="email utente" defaultValue={params.user ?? ""} />
        {tutte && <input type="hidden" name="tutte" value="1" />}
        <button className="btn-secondary">Filtra</button>
      </form>

      {rows.length === 0 ? (
        <EmptyState message="Nessuna riga di audit con questi filtri." />
      ) : (
        <div className="card overflow-x-auto">
          <table className="table-base">
            <thead>
              <tr><th>Quando</th><th>Chi</th><th>Azione</th><th>Entità</th><th>Dettagli</th></tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="whitespace-nowrap text-xs">{fmtDateTime(r.createdAt)}</td>
                  <td className="text-xs">{r.user ? `${r.user.firstName} ${r.user.lastName}` : "sistema"}</td>
                  <td className="font-mono text-xs">{r.action}</td>
                  <td className="text-xs">{r.entity}{r.entityId ? <span className="text-ink-faint"> · {r.entityId.slice(0, 10)}…</span> : null}</td>
                  <td className="text-xs max-w-md truncate">{r.meta ? JSON.stringify(r.meta) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {altre && (
            <div className="border-t border-line p-3 text-center">
              <Link href={`/audit?${qsTutte}`} className="btn-secondary">Mostra fino a {RIGHE_MASSIMO} righe</Link>
            </div>
          )}
          <div className="px-3 pb-3">
            <SourceNote>tabella AuditLog — ultime {tutte ? RIGHE_MASSIMO : RIGHE_SUBITO} righe con i filtri correnti{altre ? `; le altre (fino a ${RIGHE_MASSIMO}) si aprono con il pulsante qui sopra` : ""}</SourceNote>
          </div>
        </div>
      )}
    </div>
  );
}
