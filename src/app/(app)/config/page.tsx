import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { ensureConfigDefaults } from "@/lib/config";
import { PageHeader, SourceNote } from "@/components/ui";
import { fmtDateTime } from "@/lib/format";
import { updateConfigAction } from "./actions";
import { Guida } from "@/components/Guida";
import { RigaConfig } from "./RigaConfig";
import { headers } from "next/headers";
import { codiceConnettoreDal } from "@/lib/connettore/codice";
import { ConnettoreClaude } from "./ConnettoreClaude";

export const dynamic = "force-dynamic";

export default async function ConfigPage({ searchParams }: { searchParams: Promise<{ salvato?: string; errore?: string; chiave?: string }> }) {
  const user = await requireRole("ADMIN");
  const q = await searchParams;
  await ensureConfigDefaults(); // ripristina eventuali chiavi mancanti

  const configs = await db.appConfig.findMany({ orderBy: { key: "asc" } });
  const ids = [...new Set(configs.map((c) => c.updatedById).filter((x): x is string => !!x))];
  const chi = new Map((ids.length ? await db.user.findMany({ where: { id: { in: ids } }, select: { id: true, firstName: true, lastName: true } }) : []).map((u) => [u.id, `${u.firstName} ${u.lastName}`]));

  const dal = user.superAdmin ? await codiceConnettoreDal() : null;
  const indirizzo = `https://${(await headers()).get("host") ?? ""}/api/mcp`;

  return (
    <div className="max-w-4xl">
      <PageHeader
        eyebrow="Impostazioni"
        title="Configurazione"
        subtitle="Soglie, termini e coefficienti usati dal sito: si cambiano qui, senza toccare il programma. Ogni modifica resta nel registro attività."
        action={<a href="/portali" className="btn-secondary">Portali fornitori</a>}
      />
      {q.salvato && <p className="mb-3 rounded border border-emerald-200 bg-emerald-50 p-2 text-sm text-emerald-800">Salvato: {q.salvato}. Vale da subito.</p>}
      {q.errore && <p className="mb-3 rounded border border-red-200 bg-red-50 p-2 text-sm text-red-800">Non salvato{q.chiave ? ` (${q.chiave})` : ""}: {q.errore}</p>}
      {user.superAdmin && <ConnettoreClaude indirizzo={indirizzo} dal={dal ? fmtDateTime(dal) : null} />}
      <div className="mb-2 flex items-center gap-1 text-sm font-semibold">Impostazioni <Guida
        cosa="Ogni riga è un valore che il sito usa nei calcoli, negli avvisi o nei controlli: nome, a cosa serve, valore attuale, chi l'ha cambiato e quando."
        da="Le impostazioni salvate nel sito; se ne manca una, all'apertura della pagina si crea con il valore di partenza."
        come="Mentre scrivi un valore nuovo, sotto la riga compare cosa cambierebbe: utenti aggiunti e tolti con il nome, station che non esistono, e per le soglie l'effetto sui dati di oggi (per esempio quante notti o quante rotte). Un valore sbagliato non si salva. Il valore salvato vale da subito."
        perche="Per cambiare una soglia o un termine senza chiedere una modifica al programma."
        fonte={{ href: "/audit?entity=AppConfig", nome: "Storico delle modifiche" }}
      /></div>
      <div className="space-y-3">
        {configs.map((c) => (
          <form key={c.key} action={updateConfigAction.bind(null, c.key)} className="card p-4 flex flex-wrap items-center gap-3">
            <div className="flex-1 min-w-64">
              <div className="font-mono text-sm font-semibold">{c.key}</div>
              <div className="text-xs text-ink-muted">{c.description}</div>
              <div className="text-[11px] text-ink-faint mt-0.5">
                ultima modifica {fmtDateTime(c.updatedAt)}{c.updatedById ? ` di ${chi.get(c.updatedById) ?? "utente non più presente"}` : ""} · <a href={`/audit?entity=AppConfig&id=${encodeURIComponent(c.key)}`} className="underline">storico</a>
              </div>
            </div>
            <RigaConfig chiave={c.key} valore={c.value} />
          </form>
        ))}
      </div>
      <SourceNote>impostazioni del sito: le modifiche valgono da subito su avvisi, scadenze e riconciliazioni</SourceNote>
    </div>
  );
}
