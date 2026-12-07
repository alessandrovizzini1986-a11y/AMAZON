import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { can, stationScope } from "@/lib/rbac";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import { STATUS_LABELS, FUEL_LABELS } from "./VehicleForm";
import { VehicleTable, type VehicleRow } from "./VehicleTable";
import type { VehicleStatus } from "@prisma/client";
import { Aiuto } from "@/components/Aiuto";
import { Guida } from "@/components/Guida";

export const dynamic = "force-dynamic";

export default async function VehiclesPage({
  searchParams,
}: {
  searchParams: Promise<{ station?: string; stato?: string; error?: string }>;
}) {
  const user = await requireUser();
  const params = await searchParams;
  const scope = stationScope(user);

  const where = {
    ...(scope.stationId ? { stationId: scope.stationId } : params.station ? { stationId: params.station } : {}),
    ...(params.stato ? { stato: params.stato as VehicleStatus } : { stato: { not: "DISMESSO" as VehicleStatus } }),
  };

  const [vehicles, stations] = await Promise.all([
    db.vehicle.findMany({ where, include: { station: true }, orderBy: { targa: "asc" } }),
    db.station.findMany({ where: { active: true }, orderBy: { code: "asc" } }),
  ]);

  const isAdmin = user.role === "ADMIN";

  const rows: VehicleRow[] = vehicles.map((v) => ({
    id: v.id,
    targa: v.targa,
    modello: v.modello,
    allestimento: v.allestimento,
    alimentazioneLabel: FUEL_LABELS[v.alimentazione],
    hvoNote: v.hvoCompatibile && v.alimentazione !== "DIESEL_HVO",
    stationCode: v.station.code,
    stationName: v.station.name,
    stato: v.stato,
    kmAttuali: v.kmAttuali,
    canoneMese: v.canoneMese ? Number(v.canoneMese) : null,
    leasingCompany: v.leasingCompany,
  }));

  // riassunto prima dell'elenco: quanti per stato e per station
  const conta = (st: string) => rows.filter((r) => r.stato === st).length;
  const stati = (Object.keys(STATUS_LABELS) as VehicleStatus[]).filter((st) => rows.some((r) => r.stato === st));
  const perStation = stations.map((s) => { const xs = rows.filter((r) => r.stationCode === s.code); return { id: s.id, code: s.code, tot: xs.length, n: Object.fromEntries(stati.map((st) => [st, xs.filter((r) => r.stato === st).length])) as Record<string, number> }; }).filter((x) => x.tot > 0);
  const FLOTTA = "l'anagrafica dei veicoli del sito, aggiornata dalla Lista Targhe";

  // chip stazione: link GET che preservano il filtro stato
  const stationHref = (stationId?: string) => {
    const q = new URLSearchParams();
    if (stationId) q.set("station", stationId);
    if (params.stato) q.set("stato", params.stato);
    const qs = q.toString();
    return qs ? `/vehicles?${qs}` : "/vehicles";
  };
  const chip = (active: boolean) =>
    `inline-flex h-10 items-center rounded-full border px-3.5 text-sm font-semibold transition-colors ${
      active ? "border-brand bg-brand text-white" : "border-[#d5dbe3] bg-surface-raised text-ink hover:border-brand hover:text-brand"
    }`;

  const filters = (
    <div className="flex flex-wrap items-center gap-2">
      {isAdmin && (
        <>
          <Link href={stationHref()} className={chip(!params.station)}>Tutte</Link>
          {stations.map((s) => (
            <Link key={s.id} href={stationHref(s.id)} className={chip(params.station === s.id)} title={s.name}>
              {s.code}
            </Link>
          ))}
        </>
      )}
      <form method="get" className="ml-auto">
        {params.station && <input type="hidden" name="station" value={params.station} />}
        <select
          className="input h-10 w-auto"
          name="stato"
          defaultValue={params.stato ?? ""}
          aria-label="Filtra per stato"
        >
          <option value="">Non dismessi</option>
          {Object.entries(STATUS_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <button className="btn-secondary ml-2 h-10">Applica</button> <Aiuto k="flotta.filtri" />
      </form>
    </div>
  );

  return (
    <div>
      <PageHeader
        eyebrow="Mezzi"
        title={scope.stationId ? "Le targhe della tua stazione" : "Mezzi"}
        action={can(user, "vehicle.manage") ? <span className="inline-flex flex-wrap items-center gap-2"><Link href="/vehicles/listini" className="btn-secondary">Listini noleggiatori</Link><Link href="/vehicles/new" className="btn-primary">+ Nuovo veicolo</Link><Aiuto k="flotta.nuovo" /></span> : undefined}
      />

      {params.error && (
        <p className="mb-4 text-sm text-danger bg-danger-soft rounded-control px-3 py-2">{params.error}</p>
      )}

      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4">
        <div className="card p-4"><div className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Veicoli in elenco<Guida cosa="Quanti veicoli ci sono nell'elenco qui sotto, con i filtri scelti." da={FLOTTA} come="Conta le righe: senza filtro di stato sono tutti i non dismessi." /></div><div className="mt-1 text-2xl font-bold tabular-nums">{rows.length}</div></div>
        <div className="card p-4"><div className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Attivi<Guida cosa="Veicoli in servizio." da={FLOTTA} come="Conta i veicoli nello stato Attivo." perche="Sono quelli disponibili per le rotte." /></div><div className="mt-1 text-2xl font-bold tabular-nums">{conta("ATTIVO")}</div></div>
        <div className="card p-4"><div className="text-xs font-semibold uppercase tracking-wide text-ink-muted">In officina<Guida cosa="Veicoli fermi in officina o carrozzeria." da={FLOTTA} come="Conta i veicoli nello stato In officina." perche="Pagano il canone ma non fanno rotte." /></div><div className={`mt-1 text-2xl font-bold tabular-nums ${conta("IN_OFFICINA") ? "text-amber-700" : ""}`}>{conta("IN_OFFICINA")}</div></div>
        {isAdmin ? <div className="card p-4"><div className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Canoni al mese<Guida cosa="La somma dei canoni mensili dei veicoli in elenco." da={FLOTTA} come="Somma del canone di ogni veicolo; chi non ha il canone scritto vale zero." perche="È il costo fisso di noleggio del mese." /></div><div className="mt-1 text-2xl font-bold tabular-nums">{Math.round(rows.reduce((a, r) => a + (r.canoneMese ?? 0), 0)).toLocaleString("it-IT")} €</div></div>
          : <div className="card p-4"><div className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Sostitutivi<Guida cosa="Veicoli sostitutivi in uso." da={FLOTTA} come="Conta i veicoli nello stato Sostitutivo." /></div><div className="mt-1 text-2xl font-bold tabular-nums">{conta("SOSTITUTIVO")}</div></div>}
      </div>
      {perStation.length > 1 && (
        <section className="card mb-5 p-4 md:p-5">
          <h2 className="text-[19px] font-semibold">Per station e stato<Guida cosa="Quanti veicoli ha ogni station, divisi per stato." da={FLOTTA} come="Conta i veicoli dell'elenco per station e stato." perche="Per vedere subito dove mancano mezzi o dove ce ne sono troppi fermi, senza scorrere l'elenco." /></h2>
          <div className="mt-2">
            <table className="table-base text-sm">
              <thead><tr><th>Station</th>{stati.map((st) => <th key={st} className="text-right">{STATUS_LABELS[st]}</th>)}<th className="text-right">Totale</th></tr></thead>
              <tbody>{perStation.map((x) => <tr key={x.code}><td className="font-semibold"><Link className="text-brand underline" href={stationHref(x.id)}>{x.code}</Link></td>{stati.map((st) => <td key={st} className="text-right font-mono">{x.n[st] || ""}</td>)}<td className="text-right font-mono font-semibold">{x.tot}</td></tr>)}</tbody>
            </table>
          </div>
        </section>
      )}
      <h2 className="mb-2 text-[19px] font-semibold">Elenco delle targhe<Guida cosa="Una riga per veicolo: targa, station, modello, stato, noleggiatore e canone. La targa apre la scheda con lo storico." da={FLOTTA} come="Si vedono le prime righe; il resto si apre con il pulsante in fondo o si trova scrivendo la targa." perche="Per trovare un mezzo e sapere dov'è." /></h2>
      <VehicleTable vehicles={rows} statusLabels={STATUS_LABELS} isAdmin={isAdmin} filters={filters} />
    </div>
  );
}
