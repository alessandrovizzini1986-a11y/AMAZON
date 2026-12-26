import { requireUser } from "@/lib/auth";
import { can, stationScope } from "@/lib/rbac";
import { puoAprire } from "@/components/navModel";
import { db } from "@/lib/db";
import { notFound } from "next/navigation";
import { PageHeader, StatusBadge } from "@/components/ui";
import { fmtDate, fmtEur, fmtKm } from "@/lib/format";
import { VehicleForm, STATUS_LABELS, FUEL_LABELS } from "../VehicleForm";
import { updateVehicleAction } from "../actions";
import Link from "next/link";
import { Guida } from "@/components/Guida";
import { Quota } from "@/components/Quota";
import { STATI_FUORI_FLOTTA } from "@/domain/flotta/stati";
import { ELENCO_FLOTTE } from "@/domain/carburante/riconciliazione";

export const dynamic = "force-dynamic";

export default async function VehicleDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const scope = stationScope(user);

  const vehicle = await db.vehicle.findUnique({
    where: { id },
    include: {
      station: true,
      stationHistory: { include: { station: true }, orderBy: { fromDate: "desc" } },
    },
  });
  if (!vehicle) notFound();
  if (scope.stationId && vehicle.stationId !== scope.stationId && user.role !== "DRIVER") notFound();

  const isAdmin = user.role === "ADMIN";
  const canManage = can(user, "vehicle.manage") && (!scope.stationId || vehicle.stationId === scope.stationId);
  const stations = canManage ? await db.station.findMany({ where: { active: true }, orderBy: { code: "asc" } }) : [];
  // canoni di tutta la flotta della station (non dismessi e non sostitutivi, come i costi dei canoni): base della % del canone
  const canoniStation = isAdmin && vehicle.canoneMese ? Number((await db.vehicle.aggregate({ where: { stationId: vehicle.stationId, stato: { notIn: [...STATI_FUORI_FLOTTA] } }, _sum: { canoneMese: true } }))._sum.canoneMese ?? 0) : 0;

  return (
    <div>
      <PageHeader
        title={`${vehicle.targa} — ${vehicle.modello}`}
        subtitle={`${vehicle.station.code} · ${FUEL_LABELS[vehicle.alimentazione]}${vehicle.immatricolazione ? ` · immatricolato ${fmtDate(vehicle.immatricolazione)}` : ""}${vehicle.vin ? ` · VIN ${vehicle.vin}` : ""}`}
        action={<StatusBadge tone={vehicle.stato === "ATTIVO" ? "ok" : vehicle.stato === "DISMESSO" ? "neutral" : "warn"}>{STATUS_LABELS[vehicle.stato]}</StatusBadge>}
        backHref="/vehicles"
        backLabel="Elenco dei furgoni"
      />

      {isAdmin && <div className="mb-4 flex flex-wrap gap-2">
        <Link href={`/telematica/giornata?station=${encodeURIComponent(vehicle.station.code)}&targa=${encodeURIComponent(vehicle.targa)}`} className="btn-secondary">La giornata di ieri, dal GPS</Link>
        {(ELENCO_FLOTTE as string[]).includes(vehicle.station.code) && <Link href={`/telematica/carburante?targa=${encodeURIComponent(vehicle.targa)}`} className="btn-secondary">Gasolio pagato e gasolio messo</Link>}
      </div>}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-6">
        <div className="card p-4">
          <div className="text-xs font-semibold text-ink-muted uppercase">Km scritti nella scheda<Guida cosa="I chilometri scritti nella scheda del furgone." da="Li scrive qualcuno a mano, qui sotto: non si aggiornano da soli." perche="Per sapere quanta strada ha fatto. I km giorno per giorno sono nella Giornata di consegna." /></div>
          <div className="text-2xl font-bold">{fmtKm(vehicle.kmAttuali)}</div>
        </div>
        {isAdmin && (
          <div className="card p-4">
            <div className="text-xs font-semibold text-ink-muted uppercase">Canone noleggio<Guida cosa="Quanto costa al mese il noleggio di questo furgone, con noleggiatore e contratto." da="La Lista Targhe e le fatture dei noleggiatori, o la modifica a mano qui sotto." come="Vale il canone di una fattura recente di un mese pieno; senza fattura, quello già scritto o la tariffa della Lista Targhe. I sostitutivi non hanno canone. In piccolo: % dei canoni della station, senza sostitutivi e dismessi." perche="È il costo fisso del furgone." fonte={{ href: "/vehicles/aggiorna", nome: "Aggiorna da Lista Targhe" }} /></div>
            <div className="text-2xl font-bold">
              {vehicle.canoneMese ? fmtEur(Number(vehicle.canoneMese)) : "—"}
              <span className="text-sm font-normal text-ink-muted">/mese</span>
              <Quota valore={vehicle.canoneMese ? Number(vehicle.canoneMese) : null} base={canoniStation} su={`dei canoni della flotta ${vehicle.station.code}`} className="block" />
            </div>
            <div className="text-xs text-ink-muted">
              {vehicle.leasingCompany ?? "—"}{vehicle.contrattoLeasingNo ? ` · ${vehicle.contrattoLeasingNo}` : ""}
              {vehicle.tipoContratto ? ` · ${vehicle.tipoContratto}` : ""}
            </div>
            {vehicle.franchigiaDanni && (
              <div className="text-xs text-ink-muted">Franchigia danni: {fmtEur(Number(vehicle.franchigiaDanni))}</div>
            )}
          </div>
        )}
      </div>

      {(vehicle.proprieta || vehicle.scadenzaBollo || vehicle.scadenzaAssicurazione || vehicle.prossimaRevisione) && (
        <div className="card mb-6 p-4">
          <div className="text-xs font-semibold uppercase text-ink-muted">Scadenze{vehicle.proprieta ? " · nostro, non a noleggio" : ""}<Guida cosa="Le date di bollo, revisione e assicurazione, con i giorni che mancano." da="La scheda del furgone: si cambiano qui sotto." come="Gli avvisi arrivano al titolare 30, 14, 7 e 1 giorno prima e alla scadenza." perche="Con bollo, revisione o assicurazione scaduti non si può circolare." /></div>
          <div className="mt-2 grid grid-cols-1 gap-2 text-sm sm:grid-cols-3">
            {([["Bollo", vehicle.scadenzaBollo], ["Revisione", vehicle.prossimaRevisione], ["Assicurazione", vehicle.scadenzaAssicurazione]] as const).map(([nome, d]) => {
              const g = d ? Math.round((Date.parse(d.toISOString().slice(0, 10)) - Date.parse(new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" }))) / 864e5) : null;
              return <div key={nome}><div className="text-ink-muted">{nome}</div><div className={`font-semibold ${g === null ? "text-ink-muted" : g < 0 ? "text-danger" : g <= 30 ? "text-warn" : ""}`}>{d ? fmtDate(d) : "manca la data"}{g !== null && <span className="ml-1 text-xs font-normal">({g < 0 ? `scaduta da ${-g} ${g === -1 ? "giorno" : "giorni"}` : g === 0 ? "oggi" : `tra ${g} ${g === 1 ? "giorno" : "giorni"}`})</span>}</div></div>;
            })}
          </div>
        </div>
      )}

      {(vehicle.contrattoDataInizio || vehicle.contrattoDataFine || vehicle.note) && (
        <div className="card p-4 mb-6 text-sm">
          {(vehicle.contrattoDataInizio || vehicle.contrattoDataFine) && (
            <p className="text-ink-muted">
              Contratto: {vehicle.contrattoDataInizio ? fmtDate(vehicle.contrattoDataInizio) : "—"}
              {" → "}
              {vehicle.contrattoDataFine ? fmtDate(vehicle.contrattoDataFine) : "in corso"}
            </p>
          )}
          {vehicle.note && <p className="mt-1">{vehicle.note}</p>}
        </div>
      )}

      {/* storia delle station */}
      <section className="card p-5">
        <h2 className="font-semibold mb-3">In quali station è stato<Guida cosa="Le station in cui il furgone è stato, con le date." da="La Lista Targhe: a ogni cambio di station si aggiunge una riga." come="La riga senza data di fine è la station di oggi." perche="Per sapere di quale station erano il furgone e i suoi costi in un certo periodo." /></h2>
        <div className="overflow-x-auto">
          <table className="table-base">
            <thead><tr><th>Station</th><th>Dal</th><th>Al</th><th>Nota</th></tr></thead>
            <tbody>
              {vehicle.stationHistory.map((h) => (
                <tr key={h.id}>
                  <td>{h.station.code} — {h.station.name}</td>
                  <td>{fmtDate(h.fromDate)}</td>
                  <td>{h.toDate ? fmtDate(h.toDate) : <StatusBadge tone="ok">attuale</StatusBadge>}</td>
                  <td>{h.note ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {canManage && (
        <details className="mt-6">
          <summary className="cursor-pointer font-semibold text-sm text-brand">Modifica i dati del furgone</summary>
          <div className="mt-3">
            <VehicleForm action={updateVehicleAction.bind(null, vehicle.id)} stations={stations} vehicle={vehicle} puoAggiornare={can(user, "import.run") && puoAprire(user, "/vehicles/aggiorna")} />
          </div>
        </details>
      )}
    </div>
  );
}
