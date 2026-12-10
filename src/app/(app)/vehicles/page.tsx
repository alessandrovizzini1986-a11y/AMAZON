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
import { Quota } from "@/components/Quota";
import { STATI_FUORI_FLOTTA } from "@/domain/flotta/stati";

export const dynamic = "force-dynamic";

export default async function VehiclesPage({
  searchParams,
}: {
  searchParams: Promise<{ station?: string; stato?: string; ordine?: string; noleggio?: string; error?: string }>;
}) {
  const user = await requireUser();
  const params = await searchParams;
  const scope = stationScope(user);

  const where = {
    ...(scope.stationId ? { stationId: scope.stationId } : params.station ? { stationId: params.station } : {}),
    ...(params.stato ? { stato: params.stato as VehicleStatus } : { stato: { not: "DISMESSO" as VehicleStatus } }),
  };

  const [vehicles, stations, canoniPerStation] = await Promise.all([
    db.vehicle.findMany({ where, include: { station: true }, orderBy: { targa: "asc" } }),
    db.station.findMany({ where: { active: true }, orderBy: { code: "asc" } }),
    // canoni della flotta di ogni station (non dismessi e non sostitutivi, come i costi dei canoni): base delle percentuali
    db.vehicle.groupBy({ by: ["stationId"], where: { stato: { notIn: [...STATI_FUORI_FLOTTA] } }, _sum: { canoneMese: true } }),
  ]);
  const canoniFlotta = new Map(canoniPerStation.map((g) => [g.stationId, Number(g._sum.canoneMese ?? 0)]));

  const isAdmin = user.role === "ADMIN";

  const rows: VehicleRow[] = vehicles.map((v) => ({
    id: v.id,
    targa: v.targa,
    vin: v.vin,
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
  const canoniElenco = rows.reduce((a, r) => a + (r.canoneMese ?? 0), 0);
  // base: canoni della flotta delle station dell'elenco (la station scelta, o tutte)
  const stationElenco = scope.stationId ?? params.station;
  const canoniBase = stationElenco ? canoniFlotta.get(stationElenco) ?? 0 : [...canoniFlotta.values()].reduce((a, x) => a + x, 0);
  const canoniStationPerCodice = Object.fromEntries(stations.map((s) => [s.code, canoniFlotta.get(s.id) ?? 0]));
  for (const v of vehicles) if (!(v.station.code in canoniStationPerCodice)) canoniStationPerCodice[v.station.code] = canoniFlotta.get(v.stationId) ?? 0;
  const FLOTTA = "l'anagrafica dei veicoli del sito, aggiornata dalla Lista Targhe";

  // chip stazione: link GET che preservano il filtro stato
  const stationHref = (stationId?: string) => {
    const q = new URLSearchParams();
    if (stationId) q.set("station", stationId);
    if (params.stato) q.set("stato", params.stato);
    const qs = q.toString();
    return qs ? `/vehicles?${qs}` : "/vehicles";
  };
  // dal numero all'elenco: stessa station (se scelta) e lo stato del numero; vuoto = non dismessi
  const vHref = (stato?: string, stationId: string | undefined = params.station, extra = "") => {
    const q = new URLSearchParams();
    if (stationId) q.set("station", stationId);
    if (stato) q.set("stato", stato);
    if (extra) q.set("ordine", extra);
    const qs = q.toString();
    return `/vehicles${qs ? `?${qs}` : ""}#elenco`;
  };
  const numero = "mt-1 block text-2xl font-bold tabular-nums hover:text-brand hover:underline";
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
        <div className="card p-4"><div className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Veicoli in elenco<Guida cosa="Quanti veicoli ci sono nell'elenco qui sotto, con i filtri scelti." da={FLOTTA} come="Conta le righe: senza filtro di stato sono tutti i non dismessi." /></div><Link href={vHref(params.stato)} className={numero}>{rows.length}</Link></div>
        <div className="card p-4"><div className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Attivi<Guida cosa="Veicoli in servizio." da={FLOTTA} come="Conta i veicoli nello stato Attivo." perche="Sono quelli disponibili per le rotte." /></div><Link href={vHref("ATTIVO")} className={numero}>{conta("ATTIVO")}</Link></div>
        <div className="card p-4"><div className="text-xs font-semibold uppercase tracking-wide text-ink-muted">In officina<Guida cosa="Veicoli fermi in officina o carrozzeria." da={FLOTTA} come="Conta i veicoli nello stato In officina." perche="Pagano il canone ma non fanno rotte." /></div><Link href={vHref("IN_OFFICINA")} className={`${numero} ${conta("IN_OFFICINA") ? "text-amber-700" : ""}`}>{conta("IN_OFFICINA")}</Link></div>
        {isAdmin ? <div className="card p-4"><div className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Canoni al mese<Guida cosa="La somma dei canoni mensili dei veicoli in elenco." da={FLOTTA} come="Somma del canone di ogni veicolo; chi non ha il canone scritto vale zero. In piccolo, quando l'elenco è filtrato per stato: % dei canoni della flotta della station scelta (o di tutte), cioè dei veicoli non dismessi e non sostitutivi. Non c'è la % sul fatturato: qui non c'è un mese, il canone è quello di adesso." perche="È il costo fisso di noleggio del mese. Il numero apre l'elenco ordinato dal canone più alto." /></div><Link href={vHref(params.stato, params.station, "canone")} className={numero}>{Math.round(canoniElenco).toLocaleString("it-IT")} €</Link>{Math.round(canoniElenco) !== Math.round(canoniBase) && <Quota valore={canoniElenco} base={canoniBase} su="dei canoni della flotta" className="block" />}</div>
          : <div className="card p-4"><div className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Sostitutivi<Guida cosa="Veicoli sostitutivi in uso." da={FLOTTA} come="Conta i veicoli nello stato Sostitutivo." /></div><Link href={vHref("SOSTITUTIVO")} className={numero}>{conta("SOSTITUTIVO")}</Link></div>}
      </div>
      {perStation.length > 1 && (
        <section className="card mb-5 p-4 md:p-5">
          <h2 className="text-[19px] font-semibold">Per station e stato<Guida cosa="Quanti veicoli ha ogni station, divisi per stato." da={FLOTTA} come="Conta i veicoli dell'elenco per station e stato." perche="Per vedere subito dove mancano mezzi o dove ce ne sono troppi fermi, senza scorrere l'elenco. Ogni numero apre l'elenco di quei veicoli." /></h2>
          <div className="mt-2">
            <table className="table-base text-sm">
              <thead><tr><th>Station</th>{stati.map((st) => <th key={st} className="text-right">{STATUS_LABELS[st]}</th>)}<th className="text-right">Totale</th></tr></thead>
              <tbody>{perStation.map((x) => <tr key={x.code}><td className="font-semibold"><Link className="text-brand underline" href={stationHref(x.id)}>{x.code}</Link></td>{stati.map((st) => <td key={st} className="text-right font-mono">{x.n[st] ? <Link className="text-brand hover:underline" href={vHref(st, x.id)}>{x.n[st]}</Link> : ""}</td>)}<td className="text-right font-mono font-semibold"><Link className="text-brand hover:underline" href={vHref(params.stato, x.id)}>{x.tot}</Link></td></tr>)}</tbody>
            </table>
          </div>
        </section>
      )}
      <h2 id="elenco" className="mb-2 text-[19px] font-semibold">Elenco delle targhe<Guida cosa="Una riga per veicolo: targa, station, modello, stato, noleggiatore e canone. La targa apre la scheda con lo storico." da={FLOTTA} come="Si vedono le prime righe; il resto si apre con il pulsante in fondo o si trova scrivendo la targa. Sotto il canone, in piccolo: % dei canoni di tutta la flotta della sua station (veicoli non dismessi e non sostitutivi)." perche="Per trovare un mezzo e sapere dov'è." /></h2>
      <VehicleTable key={`${params.ordine ?? ""}|${params.noleggio ?? ""}`} vehicles={rows} statusLabels={STATUS_LABELS} isAdmin={isAdmin} filters={filters} perCanone={isAdmin && params.ordine === "canone"} noleggio={params.noleggio} canoniStation={canoniStationPerCodice} />
    </div>
  );
}
