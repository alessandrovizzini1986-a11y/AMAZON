import { requireUser } from "@/lib/auth";
import { can, stationScope } from "@/lib/rbac";
import { puoAprire } from "@/components/navModel";
import { db } from "@/lib/db";
import { notFound } from "next/navigation";
import { PageHeader, StatusBadge, SourceNote } from "@/components/ui";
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
        <Link href={`/telematica/giornata?station=${encodeURIComponent(vehicle.station.code)}&targa=${encodeURIComponent(vehicle.targa)}`} className="btn-secondary">Giornata di ieri in telematica</Link>
        {(ELENCO_FLOTTE as string[]).includes(vehicle.station.code) && <Link href={`/telematica/carburante?targa=${encodeURIComponent(vehicle.targa)}`} className="btn-secondary">Carburante: Q8 e telematica</Link>}
      </div>}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-6">
        <div className="card p-4">
          <div className="text-xs font-semibold text-ink-muted uppercase">Km attuali<Guida cosa="I chilometri del veicolo scritti nella sua scheda." da="L'anagrafica dei veicoli del sito: il primo caricamento o la modifica a mano qui sotto. Non si aggiornano da soli dalla telematica." perche="Per sapere quanto ha percorso il mezzo. I km fatti giorno per giorno sono nella giornata della telematica." /></div>
          <div className="text-2xl font-bold">{fmtKm(vehicle.kmAttuali)}</div>
        </div>
        {isAdmin && (
          <div className="card p-4">
            <div className="text-xs font-semibold text-ink-muted uppercase">Canone noleggio<Guida cosa="Il canone mensile del noleggio di questo veicolo, con noleggiatore, numero e tipo di contratto." da="Aggiorna da Lista Targhe (Lista Targhe del noleggiatore e fatture) o la modifica a mano qui sotto." come="All'aggiornamento vince il canone di una fattura recente di un mese pieno. Senza fattura resta il canone già scritto (scelta consigliata, già spuntata) oppure si prende la tariffa della Lista Targhe. I sostitutivi non hanno canone. In piccolo: % dei canoni di tutta la flotta della station (veicoli non dismessi e non sostitutivi)." perche="È il costo fisso del mezzo, che entra nei costi dei furgoni." fonte={{ href: "/vehicles/aggiorna", nome: "Aggiorna da Lista Targhe" }} /></div>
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
          <div className="text-xs font-semibold uppercase text-ink-muted">Scadenze{vehicle.proprieta ? " · mezzo di proprietà" : ""}<Guida cosa="Le date di bollo, revisione e assicurazione del mezzo, con i giorni che mancano." da="La scheda del mezzo: si cambiano con «Modifica» qui sotto." come="Giorni tra oggi e la scadenza. Gli avvisi arrivano ai super admin 30, 14, 7 e 1 giorno prima e il giorno dopo la scadenza." perche="Un mezzo con bollo, revisione o assicurazione scaduti non può circolare." /></div>
          <div className="mt-2 grid grid-cols-1 gap-2 text-sm sm:grid-cols-3">
            {([["Bollo", vehicle.scadenzaBollo], ["Revisione", vehicle.prossimaRevisione], ["Assicurazione", vehicle.scadenzaAssicurazione]] as const).map(([nome, d]) => {
              const g = d ? Math.round((Date.parse(d.toISOString().slice(0, 10)) - Date.parse(new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" }))) / 864e5) : null;
              return <div key={nome}><div className="text-ink-muted">{nome}</div><div className={`font-semibold ${g === null ? "text-ink-muted" : g < 0 ? "text-danger" : g <= 30 ? "text-warn" : ""}`}>{d ? fmtDate(d) : "da inserire"}{g !== null && <span className="ml-1 text-xs font-normal">({g < 0 ? `scaduta da ${-g} gg` : g === 0 ? "oggi" : `tra ${g} gg`})</span>}</div></div>;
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

      {/* storico stazioni */}
      <section className="card p-5">
        <h2 className="font-semibold mb-3">Storico assegnazioni stazione<Guida cosa="Le station a cui il veicolo è stato assegnato, con le date di inizio e fine." da="L'anagrafica dei veicoli del sito: si aggiunge una riga quando cambia la station, a mano o con Aggiorna da Lista Targhe." come="Una riga per periodo; quella senza data di fine è la station di oggi." perche="Per sapere a quale station attribuire il mezzo, e i suoi costi, in un certo periodo." /></h2>
        <div className="overflow-x-auto">
          <table className="table-base">
            <thead><tr><th>Stazione</th><th>Dal</th><th>Al</th><th>Nota</th></tr></thead>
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
          <SourceNote>storico delle station del veicolo {vehicle.targa}, dall&apos;anagrafica dei veicoli del sito</SourceNote>
        </div>
      </section>

      {canManage && (
        <details className="mt-6">
          <summary className="cursor-pointer font-semibold text-sm text-brand">Modifica dati veicolo</summary>
          <div className="mt-3">
            <VehicleForm action={updateVehicleAction.bind(null, vehicle.id)} stations={stations} vehicle={vehicle} puoAggiornare={can(user, "import.run") && puoAprire(user, "/vehicles/aggiorna")} />
          </div>
        </details>
      )}
    </div>
  );
}
