import { fmtDateTime } from "@/lib/format";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import { EsitoOps } from "./EsitoOps";
import { Guida } from "@/components/Guida";
import { PASSO } from "@/domain/percorsi/percorso";

export const dynamic = "force-dynamic";

const ddmm = (d: Date) => d.toISOString().slice(8, 10) + "/" + d.toISOString().slice(5, 7);
const CAT_LABEL: Record<string, string> = {
  "+1": "Trasferta senza rotta (+1)", "-1": "Rotta senza ore (−1)", H: "Ore senza Amazon (H)", A: "Su Amazon, non nei tracking (A)",
  DELTA: "Ore diverse da Zucchetti", NON_ABBINATO: "C'è da una parte sola", "6+DOM": "Cinque giorni più la domenica", CONSECUTIVI: "Più di 6 giorni di fila",
};

export default async function EsecuzionePage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const run = await db.presenzeRun.findUnique({ where: { id }, include: { risultati: { orderBy: [{ station: "asc" }, { categoria: "asc" }, { driver: "asc" }] } } });
  if (!run) notFound();
  const aperti = run.risultati.filter((r) => r.esitoOps === "aperto").length;
  // un controllo settimanale salvato si rilegge e basta: le risposte delle station si segnano solo nella Verifica (titolare 24/12/2026)
  const settimanale = run.tipo === "SETTIMANALE", back = settimanale ? "/presenze/settimanale" : "/presenze/fine-mese";
  return (
    <div>
      <PageHeader
        backHref={back}
        backLabel={settimanale ? "Controllo settimanale" : "Fine mese"}
        pagina="/presenze/esecuzioni" poi={settimanale ? "controllo settimanale salvato" : "controllo di fine mese salvato"}
        title={`${run.station ?? "Tutte le station"} · ${ddmm(run.periodoDa)}–${ddmm(run.periodoA)}/${run.periodoA.getUTCFullYear()}`}
        subtitle={`Fatto da ${run.eseguitoDa} il ${fmtDateTime(run.eseguitoIl)}: ${run.risultati.length} righe, ${aperti} ${settimanale ? "rimaste" : "ancora"} aperte`}
      />
      {settimanale && <p className="mb-4 text-sm">Questo controllo si può solo rileggere. Le richieste alle station si segnano nella Verifica: <Link className="font-semibold text-brand underline" href={PASSO.verifica(run.periodoA.toISOString().slice(0, 7)).href}>apri la Verifica tracking</Link>.</p>}
      {run.risultati.length === 0 ? (
        <p className="card p-6 text-sm text-ink-muted">✓ In questo controllo non c'era niente da sistemare.</p>
      ) : (
        <div className="card overflow-x-auto">
          <h2 className="px-4 pt-4 text-[19px] font-semibold">Cosa ha trovato<Guida cosa="Una riga per ogni caso trovato quel giorno." da="Il controllo salvato." come="Le risposte le scrivi tu nell'ultima colonna, se è un controllo di fine mese." perche="Per seguire cosa ha risposto la station, caso per caso." /></h2>
          <table className="table-base text-sm">
            <thead><tr><th>Station</th><th>Cosa</th><th>Tipo</th><th>Persona</th><th>Codice</th><th>Giorni</th><th>Nota</th><th>Risposta</th></tr></thead>
            <tbody>
              {run.risultati.map((r) => {
                const giorni = (r.giorni as { data?: string }[]).map((g) => (g.data ? g.data.slice(8, 10) + "/" + g.data.slice(5, 7) : "")).filter(Boolean);
                return (
                  <tr key={r.id} className={r.esitoOps === "aperto" ? "" : "opacity-60"}>
                    <td className="font-mono">{r.station}</td>
                    <td className="whitespace-nowrap font-semibold">{CAT_LABEL[r.categoria] ?? r.categoria}</td>
                    <td>{r.tipo}</td>
                    <td className="font-semibold">{r.driver}</td>
                    <td className="font-mono text-xs">{r.driverId}</td>
                    <td className="max-w-[200px]">{giorni.join(", ")}</td>
                    <td className="min-w-[240px] text-ink-muted">{r.nota}</td>
                    <td className="min-w-[260px]"><EsitoOps id={r.id} esito={r.esitoOps} nota={r.notaOps ?? ""} disabled={settimanale || !can(user, "presenze.run")} /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
