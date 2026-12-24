import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { can, stationScope } from "@/lib/rbac";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import { schedeSezione } from "@/components/navModel";
import { STATUS_LABELS, FUEL_LABELS } from "./VehicleForm";
import { VehicleTable, type VehicleRow } from "./VehicleTable";
import type { VehicleStatus } from "@prisma/client";
import { Aiuto } from "@/components/Aiuto";
import { Guida } from "@/components/Guida";
import { Quota } from "@/components/Quota";
import { STATI_FUORI_FLOTTA } from "@/domain/flotta/stati";
import { NOME_SCADENZA } from "@/domain/flotta/scadenze";
import { Esplodi } from "@/components/Esplodi";
import { ThSpiegato } from "@/components/ThSpiegato";
import { BarrePezzi } from "@/components/panoramica/Grafici";
import { COLORI } from "@/components/panoramica/colori";
import { ancoraSeQui, GIORNI_VICINA, pl, quando, scadenzeElenco } from "./sintesi";

export const dynamic = "force-dynamic";

/** Colore di ogni stato nel grafico: sempre lo stesso, anche quando uno stato non c'è. */
const COLORE_STATO: Record<string, string> = { ATTIVO: COLORI.blu, IN_OFFICINA: COLORI.arancio, SOSTITUTIVO: COLORI.acqua, UFFICIO: COLORI.giallo, DISMESSO: COLORI.grigio };
const giorno = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);
const dataIt = (iso: string) => iso.slice(0, 10).split("-").reverse().join("/");

/**
 * Un numero di sintesi in testa alla pagina: porta all'elenco già filtrato. Verso un punto della stessa pagina è un <a> vero
 * (il browser avvisa del cambio di ancora e la sezione chiusa si apre da sola); verso un altro indirizzo è un Link.
 */
function Numero({ href, etichetta, valore, tono = "", children }: { href: string; etichetta: string; valore: string; tono?: string; children?: React.ReactNode }) {
  const classe = "flex flex-col gap-0.5 rounded-control border border-line bg-surface p-3 hover:bg-surface-sunken md:p-4";
  const dentro = (
    <>
      <span className="text-sm text-ink-muted">{etichetta}</span>
      <span className={`whitespace-nowrap text-[24px] font-semibold leading-tight tracking-tight tabular-nums md:text-[32px] ${tono}`}>{valore}</span>
      {children}
    </>
  );
  return href.startsWith("#") ? <a href={href} className={classe}>{dentro}</a> : <Link href={href} className={classe}>{dentro}</Link>;
}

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

  // riassunto prima dell'elenco: quanti per stato e per station (si contano i mezzi già letti per l'elenco)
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
  // bollo, revisione e assicurazione dei mezzi in elenco: le date sono nelle schede già lette (stessa regola del semaforo dei Controlli)
  const oggi = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" });
  const scad = scadenzeElenco(vehicles.map((v) => ({ id: v.id, targa: v.targa, station: v.station.code, stato: v.stato, proprieta: v.proprieta, scadenzaBollo: giorno(v.scadenzaBollo), prossimaRevisione: giorno(v.prossimaRevisione), scadenzaAssicurazione: giorno(v.scadenzaAssicurazione) })), oggi);

  // chip stazione: link GET che preservano il filtro stato
  const stationHref = (stationId?: string) => {
    const q = new URLSearchParams();
    if (stationId) q.set("station", stationId);
    if (params.stato) q.set("stato", params.stato);
    const qs = q.toString();
    return qs ? `/vehicles?${qs}` : "/vehicles";
  };
  // dal numero all'elenco: stessa station (se scelta) e lo stato del numero; vuoto = non dismessi.
  // Se l'indirizzo è quello di adesso resta solo «#elenco»: l'elenco chiuso si apre senza ricaricare la pagina.
  const vHref = (stato?: string, stationId: string | undefined = params.station, extra = "") => {
    const q = new URLSearchParams();
    if (stationId) q.set("station", stationId);
    if (stato) q.set("stato", stato);
    if (extra) q.set("ordine", extra);
    const qs = q.toString();
    return ancoraSeQui(`/vehicles${qs ? `?${qs}` : ""}#elenco`, "/vehicles", params);
  };
  const chip = (active: boolean) =>
    `inline-flex h-10 items-center rounded-full border px-3.5 text-sm font-semibold transition-colors ${
      active ? "border-brand bg-brand text-white" : "border-[#d5dbe3] bg-surface-raised text-ink hover:border-brand hover:text-brand"
    }`;
  // l'elenco parte aperto se nell'indirizzo c'è un filtro, un ordine o un noleggiatore; chi cerca una targa lo apre scrivendo
  const elencoAperto = Boolean(params.station || params.stato || params.ordine || params.noleggio);
  const stationScelta = stations.find((s) => s.id === stationElenco)?.code ?? null;
  const perimetro = `${stationScelta ?? "tutte le station"} · ${params.stato && params.stato in STATUS_LABELS ? STATUS_LABELS[params.stato].toLowerCase() : "non dismessi"}`;
  const link = "text-brand hover:underline";
  /** Collegamento a un elenco filtrato: nella stessa pagina è un <a> vero (vedi `Numero`). */
  const Vai = ({ href, className = link, children }: { href: string; className?: string; children: React.ReactNode }) => (href.startsWith("#") ? <a href={href} className={className}>{children}</a> : <Link href={href} className={className}>{children}</Link>);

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
    <div className="flex flex-col gap-5">
      <PageHeader
        pagina="/vehicles"
        title={scope.stationId ? "Le targhe della tua stazione" : "Elenco dei furgoni"}
        action={can(user, "vehicle.manage") ? <span className="inline-flex flex-wrap items-center gap-2">{!schedeSezione(user.role, user.nascosti ?? [], "mezzi").some((v) => v.href === "/vehicles/listini") && <Link href="/vehicles/listini" className="btn-secondary">Listini noleggiatori</Link>}<Link href="/vehicles/new" className="btn-primary">+ Nuovo veicolo</Link><Aiuto k="flotta.nuovo" /></span> : undefined}
      />

      {params.error && (
        <p className="text-sm text-danger bg-danger-soft rounded-control px-3 py-2">{params.error}</p>
      )}

      <section className="card p-4 md:p-5" aria-label="I mezzi in sintesi">
        <h2 className="mb-1 text-[19px] font-semibold">Quanti mezzi ci sono<span className="font-normal text-ink-muted"> · {perimetro}</span><Guida
          cosa={`I mezzi dell'elenco con i filtri scelti (${perimetro}): quanti sono, quanti in servizio, quanti fermi in officina${isAdmin ? " e quanto costano di canone al mese" : " e quanti sostitutivi"}. Sotto, le scadenze di bollo, revisione e assicurazione e i mezzi di ogni station divisi per stato.`}
          da={FLOTTA}
          come={`Si contano le righe dell'elenco: senza filtro di stato sono tutti i non dismessi. Attivi, in officina e sostitutivi sono gli stati scritti nella scheda del mezzo.${isAdmin ? " Canoni al mese = somma del canone di ogni mezzo in elenco; chi non ha il canone scritto non conta. In piccolo, quando l'elenco è filtrato: % dei canoni della flotta della station scelta (o di tutte), cioè dei mezzi non dismessi e non sostitutivi. Non c'è la % sul fatturato: qui non c'è un mese, il canone è quello di adesso." : ""}`}
          perche="Per vedere subito quanti mezzi ci sono e dove sono fermi, senza scorrere l'elenco. Ogni numero apre l'elenco di quei mezzi." /></h2>
        <div className="mb-3 mt-2 grid grid-cols-2 gap-3 md:grid-cols-4">
          <Numero href={vHref(params.stato)} etichetta="Mezzi in elenco" valore={rows.length.toLocaleString("it-IT")}>
            <span className="text-xs text-ink-muted">{perimetro}</span>
          </Numero>
          <Numero href={vHref("ATTIVO")} etichetta="Attivi" valore={conta("ATTIVO").toLocaleString("it-IT")}>
            <span className="text-xs text-ink-muted">in servizio, disponibili per le rotte</span>
          </Numero>
          <Numero href={vHref("IN_OFFICINA")} etichetta="In officina" valore={conta("IN_OFFICINA").toLocaleString("it-IT")} tono={conta("IN_OFFICINA") ? "text-warn" : ""}>
            <span className="text-xs text-ink-muted">fermi: pagano il canone ma non fanno rotte{isAdmin && conta("SOSTITUTIVO") ? ` · ${pl(conta("SOSTITUTIVO"), "sostitutivo", "sostitutivi")} in uso` : ""}</span>
          </Numero>
          {isAdmin ? (
            <Numero href={vHref(params.stato, params.station, "canone")} etichetta="Canoni al mese" valore={rows.some((r) => r.canoneMese) ? `${Math.round(canoniElenco).toLocaleString("it-IT")} €` : "—"}>
              {Math.round(canoniElenco) !== Math.round(canoniBase) && <Quota valore={canoniElenco} base={canoniBase} su="dei canoni della flotta" className="block" />}
              <span className="text-xs text-ink-muted">canone intero dei mezzi di oggi: il costo di un mese è in «Stima costi dei mezzi»</span>
            </Numero>
          ) : (
            <Numero href={vHref("SOSTITUTIVO")} etichetta="Sostitutivi" valore={conta("SOSTITUTIVO").toLocaleString("it-IT")}>
              <span className="text-xs text-ink-muted">in uso al posto di un mezzo fermo</span>
            </Numero>
          )}
        </div>
        <a href="#scadenze" className="mb-4 block rounded-control py-1 text-sm hover:bg-surface-sunken">
          <span className="text-ink-muted">Bollo, revisione e assicurazione: </span>
          {scad.tutte.length === 0 ? <span className="text-ink-muted">nessuna data scritta nelle schede di questi mezzi</span>
            : scad.vicine.length === 0 ? <span>nessuna scadenza nei prossimi {GIORNI_VICINA} giorni <span className="text-ink-muted">({pl(scad.tutte.length, "data", "date")} nelle schede)</span></span>
              : <><b className={scad.scadute ? "text-danger" : "text-warn"}>{pl(scad.vicine.length, "scadenza", "scadenze")} entro {GIORNI_VICINA} giorni{scad.scadute ? `, ${scad.scadute} già ${scad.scadute === 1 ? "passata" : "passate"}` : ""}</b> <span className="text-ink-muted">· {NOME_SCADENZA[scad.vicine[0].tipo]} di {scad.vicine[0].targa}: {quando(scad.vicine[0].giorni)}</span></>}
          <span aria-hidden className="ml-1 text-ink-muted">›</span>
        </a>
        {rows.length > 0 && perStation.length > 0 && (
          <figure className="m-0">
            <figcaption className="mb-2 text-sm font-semibold">{perStation.length > 1 ? "Mezzi per station, divisi per stato" : `Mezzi di ${perStation[0].code}, divisi per stato`}</figcaption>
            <BarrePezzi descrizione="Mezzi in elenco per station, divisi per stato." serie={stati.map((st) => ({ nome: STATUS_LABELS[st], colore: COLORE_STATO[st] ?? COLORI.grigio }))}
              righe={perStation.map((x) => ({ nome: x.code, parti: stati.map((st) => x.n[st] || null), href: perStation.length > 1 ? vHref(params.stato, x.id) : undefined }))} />
            {perStation.length > 1 && <p className="mt-2 text-xs text-ink-muted">Tocca una station per vedere le sue targhe. Gli stessi numeri sono in <a className="text-brand underline" href="#per-station">Per station e stato</a>.</p>}
          </figure>
        )}
      </section>

      <VehicleTable key={`${params.ordine ?? ""}|${params.noleggio ?? ""}`} vehicles={rows} statusLabels={STATUS_LABELS} isAdmin={isAdmin} filters={filters} perCanone={isAdmin && params.ordine === "canone"} noleggio={params.noleggio} canoniStation={canoniStationPerCodice} aperto={elencoAperto}
        intro={<p className="mb-2 text-sm text-ink-muted">Una riga per mezzo: la targa apre la scheda con lo storico.<Guida cosa="Una riga per veicolo: targa, station, modello, stato, noleggiatore e canone. La targa apre la scheda con lo storico." da={FLOTTA} come="Si vedono le prime righe; il resto si apre con il pulsante in fondo o si trova scrivendo la targa. Sotto il canone, in piccolo: % dei canoni di tutta la flotta della sua station (veicoli non dismessi e non sostitutivi). L'ultima riga è il totale dei mezzi trovati." perche="Per trovare un mezzo e sapere dov'è." /></p>} />

      {perStation.length > 1 && (
        <Esplodi id="per-station" titolo="Per station e stato"
          riassunto={<>{pl(perStation.length, "station", "station")} · {stati.map((st) => `${STATUS_LABELS[st].toLowerCase()} ${conta(st).toLocaleString("it-IT")}`).join(" · ")}</>}>
          <p className="mb-2 text-sm text-ink-muted">Quanti mezzi ha ogni station, stato per stato. Ogni numero apre l&apos;elenco di quei mezzi.<Guida cosa="Quanti veicoli ha ogni station, divisi per stato." da={FLOTTA} come="Conta i veicoli dell'elenco per station e stato." perche="Per vedere subito dove mancano mezzi o dove ce ne sono troppi fermi, senza scorrere l'elenco. Ogni numero apre l'elenco di quei veicoli." /></p>
          <table className="table-base text-sm">
            <thead><tr>
              <ThSpiegato cosa="La station: apre l'elenco delle sue targhe." da={FLOTTA}>Station</ThSpiegato>
              {stati.map((st) => <ThSpiegato key={st} className="text-right" cosa={`Mezzi della station nello stato «${STATUS_LABELS[st]}».`} come="Conta i mezzi dell'elenco con quello stato nella scheda." da={FLOTTA}>{STATUS_LABELS[st]}</ThSpiegato>)}
              <ThSpiegato className="text-right" cosa="Tutti i mezzi della station che sono in elenco." come="Somma degli stati della riga." da={FLOTTA}>Totale</ThSpiegato>
            </tr></thead>
            <tbody>{perStation.map((x) => <tr key={x.code}><td className="font-semibold"><Link className="text-brand underline" href={`${stationHref(x.id)}#elenco`}>{x.code}</Link></td>{stati.map((st) => <td key={st} className="text-right font-mono">{x.n[st] ? <Vai href={vHref(st, x.id)}>{x.n[st]}</Vai> : ""}</td>)}<td className="text-right font-mono font-semibold"><Vai href={vHref(params.stato, x.id)}>{x.tot}</Vai></td></tr>)}</tbody>
            <tfoot><tr className="font-semibold"><td>Totale</td>{stati.map((st) => <td key={st} className="text-right font-mono"><Vai href={vHref(st, params.station)}>{conta(st)}</Vai></td>)}<td className="text-right font-mono"><Vai href={vHref(params.stato)}>{rows.length}</Vai></td></tr></tfoot>
          </table>
        </Esplodi>
      )}

      <Esplodi id="scadenze" titolo="Bollo, revisione e assicurazione"
        riassunto={scad.tutte.length === 0 ? "Nessuna data scritta nelle schede di questi mezzi." : <>{scad.vicine.length ? <b className={scad.scadute ? "text-danger" : "text-warn"}>{pl(scad.vicine.length, "scadenza", "scadenze")} entro {GIORNI_VICINA} giorni</b> : `Nessuna scadenza nei prossimi ${GIORNI_VICINA} giorni`} · {pl(scad.tutte.length, "data", "date")} nelle schede</>}>
        <p className="mb-2 text-sm text-ink-muted">Le scadenze scritte nelle schede dei mezzi in elenco, dalla più vicina.<Guida cosa="Bollo, revisione e assicurazione dei mezzi in elenco che hanno la data scritta nella scheda, dalla scadenza più vicina." da="le date nella scheda di ogni mezzo (oggi le hanno i mezzi di proprietà)" come={`Giorni tra oggi e la scadenza: «vicina» = entro ${GIORNI_VICINA} giorni o già passata, come nel controllo di «Cosa non torna». Bollo e assicurazione di ogni mezzo che ha la data; la revisione solo dei mezzi di proprietà (quella dei mezzi a noleggio la segue il noleggiatore). Un mezzo senza date non compare: la data manca, non vuol dire che è a posto.`} perche="Un mezzo con il bollo, la revisione o l'assicurazione scaduti non può circolare. Gli avvisi arrivano 30, 14, 7 e 1 giorno prima e alla scadenza." /></p>
        {scad.tutte.length === 0 ? <p className="text-sm text-ink-muted">Nessuno dei mezzi in elenco ha una data di bollo, revisione o assicurazione nella scheda. Le date si scrivono nella scheda del mezzo (per i mezzi di proprietà).</p> : (
          <table className="table-base text-sm">
            <thead><tr>
              <ThSpiegato cosa="La targa: apre la scheda del mezzo, dove si aggiorna la data." da={FLOTTA}>Targa</ThSpiegato>
              <ThSpiegato cosa="La station del mezzo." da={FLOTTA}>Station</ThSpiegato>
              <ThSpiegato cosa="Bollo, revisione o assicurazione." da="la scheda del mezzo">Cosa scade</ThSpiegato>
              <ThSpiegato cosa="La data di scadenza scritta nella scheda." da="la scheda del mezzo">Scade il</ThSpiegato>
              <ThSpiegato cosa="Quanto manca da oggi." come="Giorni tra oggi e la scadenza; «scaduta» = la data è già passata." da="la scheda del mezzo">Quando</ThSpiegato>
            </tr></thead>
            <tbody>{scad.tutte.map((x) => (
              <tr key={`${x.vehicleId}|${x.tipo}`}>
                <td><Link href={`/vehicles/${x.vehicleId}`} className="font-mono font-semibold text-brand hover:underline">{x.targa}</Link></td>
                <td className="font-mono">{x.station}</td>
                <td>{NOME_SCADENZA[x.tipo]}</td>
                <td className="whitespace-nowrap">{dataIt(x.scadenza)}</td>
                <td className={x.giorni < 0 ? "font-semibold text-danger" : x.giorni <= GIORNI_VICINA ? "font-semibold text-warn" : ""}>{quando(x.giorni)}</td>
              </tr>
            ))}</tbody>
            <tfoot><tr><td colSpan={5} className="font-semibold">Totale: {pl(scad.tutte.length, "scadenza", "scadenze")}, {scad.vicine.length} entro {GIORNI_VICINA} giorni{scad.scadute ? ` (${scad.scadute} già ${scad.scadute === 1 ? "passata" : "passate"})` : ""}</td></tr></tfoot>
          </table>
        )}
      </Esplodi>
    </div>
  );
}
