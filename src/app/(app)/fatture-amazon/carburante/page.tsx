import { Guida } from "@/components/Guida";
import Link from "next/link";
import { FiltroDs, dsScelta } from "@/components/FiltroDs";
import { db } from "@/lib/db";
import { meseScelto } from "@/lib/meseServer";
import { SelettoreMese } from "@/components/SelettoreMese";
import { MeseIncompleto } from "@/components/MeseIncompleto";
import { SchedePagina } from "@/components/SchedePagina";
import { PageHeader } from "@/components/ui";
import { Quota, fmtQuota, quota } from "@/components/Quota";
import { DS_FATTURATO, codiciDs, dsAmazon } from "@/domain/fatture/fatturato";
import { carburanteKm, etichettaTaglio, fineMese, type GiornoTelematica, type Unita } from "@/domain/fatture/carburanteKm";
import { stationUtente, utenteCon } from "../dati";
import { puoAprire } from "@/components/navModel";
import { ExportCarburanteKm } from "./ExportCarburanteKm";
import { rispostaCarburante, senzaSpesaQ8, vistaCarburante, type RigaVista } from "./sintesi";

export const dynamic = "force-dynamic";
export const metadata = { title: "Gasolio: spesa e rimborso — FleetDSP" };

const MESI = ["", "gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];
const num = (x: number | null, d = 0) => (x === null ? "—" : x.toLocaleString("it-IT", { minimumFractionDigits: d, maximumFractionDigits: d }));
const eur = (x: number | null) => num(x, 0);
const iso = (d: Date) => d.toISOString().slice(0, 10);

function Diff({ v }: { v: number | null }) {
  if (v === null) return <span className="text-ink-muted">—</span>;
  return <span className={v < -0.5 ? "font-semibold text-danger" : v > 0.5 ? "text-ok" : ""}>{v > 0.5 ? "+" : ""}{eur(v)}</span>;
}

function Consumo({ r, unita }: { r: RigaVista; unita: Unita }) {
  if (r.litri100 === null) return <span className="text-ink-muted">—</span>;
  const sopra = r.pareggio100 !== null && r.litri100 > r.pareggio100 + 0.2;
  return <span className={sopra ? "font-semibold text-danger" : ""}>{num(unita === "kml" ? r.kmLitro : r.litri100, 1)}</span>;
}

/** Scelta dell'unità del consumo: litri ogni 100 km o km con un litro. */
function SceltaUnita({ unita, mese, ds }: { unita: Unita; mese: string; /** la station scelta, che resta */ ds: string }) {
  const op: { u: Unita; l: string }[] = [{ u: "l100", l: "Litri ogni 100 km" }, { u: "kml", l: "Km con un litro" }];
  return (
    <div role="group" aria-label="Unità del consumo" className="flex flex-col gap-1">
      <span className="text-xs font-semibold text-ink-muted">Consumo in</span>
      <div className="flex gap-1">
        {op.map((o) => (
          <Link key={o.u} href={`/fatture-amazon/carburante?mese=${mese}${ds ? `&ds=${ds}` : ""}${o.u === "kml" ? "&unita=kml" : ""}`} aria-current={unita === o.u ? "true" : undefined} scroll={false}
            className={`inline-flex h-10 items-center rounded-full border px-4 text-sm font-semibold ${unita === o.u ? "border-brand bg-brand text-white" : "border-[#d5dbe3] bg-surface-raised text-ink hover:border-brand hover:text-brand"}`}>{o.l}</Link>
        ))}
      </div>
    </div>
  );
}

export default async function CarburanteKmPage({ searchParams }: { searchParams: Promise<{ mese?: string; unita?: string; ds?: string }> }) {
  const user = await utenteCon("fatturato.view");
  const sp = await searchParams;
  // una DS sola: quella del responsabile di station, oppure quella scelta con ?ds= (dal Cruscotto o dai pulsanti)
  const dsUtente = await stationUtente(user);
  const scelta = dsUtente ? "" : dsScelta(sp.ds);
  const solo = dsUtente ?? (scelta || null);
  const dsList = solo ? [solo] : DS_FATTURATO;
  const filtroDs = solo ? { ds: { in: codiciDs(solo) } } : {};
  const ultimaFuel = await db.amazonInvoiceLine.findFirst({ where: { classe: "EXTRA_CARBURANTE", ...filtroDs }, orderBy: { data: "desc" }, select: { data: true } }).catch(() => null);
  const unita: Unita = sp.unita === "kml" ? "kml" : "l100";
  const kml = unita === "kml";
  const mese = await meseScelto(sp.mese, ultimaFuel ? iso(ultimaFuel.data).slice(0, 7) : new Date().toISOString().slice(0, 7));
  const da = new Date(`${mese}-01T00:00:00Z`), a = new Date(`${fineMese(mese)}T23:59:59Z`);
  const stazioni = solo ? codiciDs(solo) : undefined;

  // una lettura che non riesce è null: «non riesco a leggere» e «il dato non c'è» sono due risposte diverse
  const [lineeLette, q8Letto, tel, veicoli, ultimoQ8] = await Promise.all([
    db.amazonInvoiceLine.findMany({ where: { data: { gte: da, lte: a }, ...filtroDs }, select: { ds: true, data: true, classe: true, descrizione: true, quantita: true, avere: true } }).catch(() => null),
    db.q8Transazione.groupBy({ by: ["station", "giorno"], where: { giorno: { gte: `${mese}-01`, lte: fineMese(mese) }, ...(stazioni ? { station: { in: stazioni } } : {}) }, _sum: { litri: true, importoNoIva: true } }).catch(() => null),
    db.telematicaGiorno.findMany({ where: { giorno: { gte: `${mese}-01`, lte: fineMese(mese) } }, select: { targa: true, giorno: true, km: true, litri: true, fermoMotoreAccSec: true } }).catch(() => []),
    db.vehicle.findMany({ where: { stato: { not: "DISMESSO" } }, select: { targa: true, stato: true, station: { select: { code: true } } } }).catch(() => []),
    // fin dove arriva il file Q8 del mese: conta tutta Amazon anche quando la pagina mostra una station sola
    db.q8Transazione.aggregate({ where: { giorno: { gte: `${mese}-01`, lte: fineMese(mese) }, station: { in: DS_FATTURATO.flatMap(codiciDs) }, litri: { gt: 0 } }, _max: { giorno: true } }).catch(() => null),
  ]);
  const linee = lineeLette ?? [], q8 = q8Letto ?? [], nonLetto = !lineeLette ? "le fatture Amazon" : !q8Letto || !ultimoQ8 ? "la spesa Q8" : null;
  const stationDi = new Map(veicoli.map((v) => [v.targa.replace(/\s/g, "").toUpperCase(), dsAmazon(v.station.code)]));
  const flotta: Record<string, number> = {};
  for (const v of veicoli) if (v.stato !== "UFFICIO") { const s = dsAmazon(v.station.code); flotta[s] = (flotta[s] ?? 0) + 1; }
  const giorniTel: GiornoTelematica[] = tel.flatMap((t) => { const ds = stationDi.get(t.targa); return ds && dsList.includes(ds) ? [{ ds, targa: t.targa, giorno: t.giorno, km: t.km, litri: t.litri, fermoSec: t.fermoMotoreAccSec }] : []; });
  const rifornimenti = q8.filter((x) => x.station).map((x) => ({ ds: x.station!, giorno: x.giorno, litri: x._sum.litri ?? 0, euro: x._sum.importoNoIva ?? 0 }));
  const c = carburanteKm(
    mese,
    linee.map((l) => ({ ds: l.ds, data: iso(l.data), classe: l.classe, descrizione: l.descrizione, quantita: l.quantita, avere: Number(l.avere) })),
    rifornimenti,
    giorniTel, flotta, dsList, unita,
  );
  const nomeMese = `${MESI[Number(mese.slice(5, 7))]} ${mese.slice(0, 4)}`;
  const tagliUguali = c.taglioMin && c.taglioMin === c.taglioMax && c.righe.every((r) => r.taglio === c.taglioMin);
  const fine = fineMese(mese);
  // la risposta in testa; dove manca la spesa Q8 (o le fatture) la differenza è un trattino: con la spesa a zero sembrerebbe un avanzo
  const q8FinoAl = ultimoQ8?._max.giorno ?? null, senzaQ8 = senzaSpesaQ8(c, q8FinoAl), risposta = rispostaCarburante(c, senzaQ8, solo, fine, nonLetto);
  const v = vistaCarburante(c, senzaQ8, q8FinoAl), t = v.totale, righe = [...v.righe, t];
  const conFatture = !!c.taglioMax, haQ8 = conFatture && !!t.q8Litri, diffTotale = t.differenza;
  const filtri = [scelta && `ds=${scelta}`, kml && "unita=kml"].filter(Boolean).join("&");
  // dal numero alla fonte: fatture Amazon del mese nel registro (periodo che finisce tra il 1° del mese e 6 giorni dopo la fine, per prendere l'ultima settimana)
  const aRegistro = (() => { const d = new Date(`${fine}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + 6); return iso(d); })();
  const registro = (ds?: string) => `/fatture-amazon/registro?${ds && ds !== "Totale" ? `ds=${ds}&` : ""}da=${mese}-01&a=${aRegistro}`;
  // collegamenti solo verso le pagine che questo utente può aprire (il responsabile mezzi vede questa pagina ma non il registro né Q8)
  const puoRegistro = puoAprire(user, "/fatture-amazon/registro"), puoQ8 = puoAprire(user, "/carburante-telepass/q8");
  const Ds = ({ ds }: { ds: string }) => (ds === "Totale" || !puoRegistro ? <>{ds}</> : <Link className="underline" href={registro(ds)}>{ds}</Link>);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader pagina="/fatture-amazon/carburante" title="Gasolio: spesa e rimborso"
        subtitle="Per ogni DS: km che Amazon paga, rimborso carburante, spesa Q8 negli stessi giorni, costo al km e fatturato. IVA esclusa." />
      <p className={`text-[17px] font-semibold ${risposta.stato === "no" ? "text-danger" : risposta.stato === "si" ? "text-ok" : ""}`}>{risposta.testo}</p>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        {[
          { l: "Km pagati", v: conFatture ? num(t.kmPagati) : "—", href: puoRegistro ? registro() : undefined, g: { cosa: "I km che Amazon ha pagato in fattura nel mese, tutte le station insieme.", da: "le fatture Amazon (righe del rimborso carburante)", come: "Somma delle quantità delle righe di carburante pagate a km, fino all'ultimo giorno fatturato.", perche: "Sono i km su cui si misura se il rimborso basta." } },
          { l: "Rimborso carburante", v: conFatture ? `${eur(t.rimborso)} €` : "—", peso: fmtQuota(quota(t.rimborso, t.fatturato.totale)), href: puoRegistro ? registro() : undefined, g: { cosa: "Quanto Amazon ha rimborsato di carburante nel mese, senza IVA.", da: "le fatture Amazon (righe del rimborso carburante)", come: "Somma delle righe di carburante in fattura. La percentuale in piccolo è il rimborso sul fatturato di tutte le station negli stessi giorni (la tessera Fatturato).", perche: "È l'entrata da confrontare con la spesa Q8." } },
          { l: "Spesa Q8", v: haQ8 ? `${eur(t.q8Euro)} €` : "—", peso: haQ8 ? fmtQuota(quota(t.q8Euro, t.fatturato.totale)) : "", nota: haQ8 && senzaQ8.length ? "non è completa" : "", href: puoQ8 ? "/carburante-telepass/q8" : undefined, g: { cosa: "Quanto hai pagato di carburante a Q8 negli stessi giorni, senza IVA.", da: "le fatture Q8", come: "Somma dei rifornimenti di ogni station fino al suo ultimo giorno fatturato da Amazon. La percentuale in piccolo è la spesa sul fatturato degli stessi giorni (la tessera Fatturato).", perche: "È il costo da confrontare con il rimborso." } },
          { l: "Rimborso − Q8", v: diffTotale === null ? "—" : `${diffTotale > 0 ? "+" : ""}${eur(diffTotale)} €`, peso: fmtQuota(quota(diffTotale, t.fatturato.totale)), nota: diffTotale === null ? "" : "Spesa presa dalle fatture Q8", tone: diffTotale === null ? "" : diffTotale < 0 ? "text-danger" : "text-ok", href: "#rimborso-q8",
            anteprima: righe.filter((r) => r.ds !== "Totale").map((r): [string, string] => { const d = r.differenza; return [r.ds, d === null ? "—" : `${d > 0 ? "+" : ""}${eur(d)} €`]; }),
            g: { cosa: "Quanto avanza o manca tra il rimborso di Amazon e la spesa Q8.", da: "le fatture Amazon e le fatture Q8", come: "Rimborso carburante − spesa Q8, sugli stessi giorni; la percentuale in piccolo è la differenza sul fatturato degli stessi giorni. Tocca il numero per la tabella station per station; col mouse sopra vedi la differenza di ogni station.", perche: "Rosso = il rimborso non copre il carburante." } },
          { l: "Fatturato", v: conFatture ? `${eur(t.fatturato.totale)} €` : "—", href: puoRegistro ? registro() : undefined, g: { cosa: "Il fatturato Amazon del mese, senza IVA, tutte le station insieme.", da: "le fatture Amazon del mese", come: "Somma delle righe di fattura fino all'ultimo giorno fatturato.", perche: "Per pesare il carburante sul fatturato degli stessi giorni." } },
        ].map((k) => (
          <div key={k.l} className="group card relative p-4">
            <div className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{k.l}<Guida {...k.g} /></div>
            <div className={`mt-1 text-xl font-bold tabular-nums md:text-2xl ${k.tone ?? ""}`}>{k.href ? (k.href.startsWith("#") ? <a className="hover:underline" href={k.href}>{k.v}</a> : <Link className="hover:underline" href={k.href}>{k.v}</Link>) : k.v}</div>
            {"peso" in k && k.peso && <div className="text-xs text-ink-muted">{k.peso}</div>}
            {"nota" in k && k.nota && <div className="text-xs text-ink-muted">{k.nota}</div>}
            {"anteprima" in k && k.anteprima && k.anteprima.length > 0 && k.anteprima.length <= 15 && (
              <div role="tooltip" className="pointer-events-none absolute left-0 top-full z-30 mt-1 hidden w-[min(340px,86vw)] rounded-control border border-line bg-surface-raised p-3 text-sm shadow-lg group-focus-within:block group-hover:block">
                {k.anteprima.map(([a, b]) => <span key={a} className="flex justify-between gap-4"><span className="truncate">{a}</span><span className="whitespace-nowrap font-mono">{b}</span></span>)}
              </div>
            )}
          </div>
        ))}
      </div>
      <MeseIncompleto mesi={[mese]} domini={["fatturato", "carburante"]} cosa="rimborso, spesa Q8 e costo al km" />
      <div className="flex flex-wrap items-end gap-3 text-sm">
        <SelettoreMese value={mese} href={`/fatture-amazon/carburante${filtri ? `?${filtri}` : ""}`} />
        <SceltaUnita unita={unita} mese={mese} ds={scelta} />
        <ExportCarburanteKm dati={v} />
      </div>
      {!dsUtente && <FiltroDs base="/fatture-amazon/carburante" parametri={{ mese, unita: kml ? "kml" : undefined }} attiva={scelta} />}

      <div role="note" className="rounded-lg border border-brand/30 bg-brand/5 p-3 text-sm">
        {!lineeLette ? <>Non riesco a leggere le fatture Amazon: ricarica la pagina tra poco.</> : !c.taglioMax ? <>Nessuna fattura di carburante per {nomeMese}: il confronto parte quando arrivano le fatture.</> : tagliUguali
          ? <>Confronto allineato: fatture e spesa Q8 dal 1° al <b>{etichettaTaglio(c.taglioMin)}</b>{c.taglioMin! < fine ? <> (ultimo giorno fatturato). I rifornimenti dopo questa data aspettano le prossime fatture.</> : <> (mese intero).</>}</>
          : <>Confronto allineato station per station, fino all&apos;ultimo giorno fatturato: {c.righe.map((r) => `${r.ds} ${etichettaTaglio(r.taglio)}`).join(" · ")}.</>}
      </div>

      <SchedePagina schede={[{ id: "carburante", label: "Carburante" }, { id: "perche", label: "Perché" }, { id: "fatturato", label: "Fatturato e km" }, { id: "telematica", label: "Telematica" }, { id: "settimane", label: "Settimane" }]} />

      <section id="rimborso-q8" data-scheda="carburante" className="card scroll-mt-28 p-4 md:p-5">
        <h2 className="text-[19px] font-semibold">Rimborso carburante contro spesa Q8 — {nomeMese}<Guida cosa={"Per ogni station quanto Amazon rimborsa di carburante e quanto hai pagato a Q8, negli stessi giorni."} da={"le fatture Amazon (righe Fuel Allowance) e le fatture Q8"} come={"Il Q8 si conta fino all'ultimo giorno fatturato da Amazon per quella station. Litri ogni 100 km = litri Q8 ÷ km pagati. Il nome della DS apre le sue fatture del mese nel registro; i rifornimenti sono in Soldi → Gasolio → Spesa Q8 del mese. La percentuale in piccolo sotto rimborso, Q8 e differenza è il loro peso sul fatturato della stessa station negli stessi giorni (colonna Fatturato € della scheda Fatturato e km)."} perche={"Per vedere dove il rimborso non copre la spesa."} /></h2>
        <p className="mt-1 text-xs text-ink-muted">Km pagati = quantità delle righe FuelAllowance. {kml ? <>Km per litro = km pagati ÷ litri Q8. Pareggio = km con un litro sotto i quali il rimborso non copre la spesa (€ al litro ÷ € al km pagato).</> : <>Pareggio = litri ogni 100 km a cui il rimborso copre la spesa (€ al km pagato ÷ € al litro).</>} In rosso i consumi oltre il pareggio e le differenze negative. In piccolo sotto rimborso, Q8 e differenza: % del fatturato della stessa DS negli stessi giorni.</p>
        <div className="mt-2 overflow-x-auto">
          <table className="table-base text-sm">
            <thead><tr><th>DS</th><th>Fino al</th><th className="text-right">Km pagati</th><th className="text-right">Rimborso €</th><th className="text-right">€/km pagato</th><th className="text-right">Q8 €</th><th className="text-right">Litri</th><th className="text-right">€/litro</th><th className="text-right">Rimborso − Q8</th><th className="text-right">Q8 €/km pagato</th><th className="text-right">{kml ? "Km pagati per litro" : "L/100 km pagati"}</th><th className="text-right">{kml ? "Pareggio km/litro" : "Pareggio L/100"}</th></tr></thead>
            <tbody>
              {righe.map((r) => (
                <tr key={r.ds} className={r.ds === "Totale" ? "font-semibold" : ""}>
                  <td><Ds ds={r.ds} /></td><td>{r.ds === "Totale" ? "" : etichettaTaglio(r.taglio)}</td>
                  <td className="text-right font-mono">{num(r.kmPagati)}</td><td className="text-right font-mono">{eur(r.rimborso)}<Quota valore={r.rimborso} base={r.fatturato.totale} su="" className="block" /></td><td className="text-right font-mono">{num(r.euroKmPagato, 3)}</td>
                  <td className="text-right font-mono">{eur(r.q8Euro)}<Quota valore={r.q8Euro} base={r.fatturato.totale} su="" className="block" /></td><td className="text-right font-mono">{num(r.q8Litri)}</td><td className="text-right font-mono">{num(r.euroLitro, 3)}</td>
                  <td className="text-right font-mono"><Diff v={r.differenza} /><Quota valore={r.differenza} base={r.fatturato.totale} su="" className="block" /></td><td className="text-right font-mono">{num(r.q8EuroKm, 3)}</td>
                  <td className="text-right font-mono"><Consumo r={r} unita={unita} /></td><td className="text-right font-mono">{num(kml ? r.pareggioKmLitro : r.pareggio100, 1)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section data-scheda="perche" className="card p-4 md:p-5">
        <h2 className="text-[19px] font-semibold">Perché, station per station<Guida cosa={"Le ragioni, in parole, per cui una station è sopra o sotto il pareggio."} da={"le fatture Amazon (righe Fuel Allowance) e le fatture Q8, più la telematica"} come={"Confronto tra prezzo al litro, litri per km pagato e km fatti contro km pagati."} perche={"Per capire se il problema è il prezzo, il consumo o i km non pagati."} /></h2>
        <p className="mt-1 text-xs text-ink-muted">Amazon paga la stessa cifra al km a tutte le DS: la differenza la fanno i litri consumati per ogni km pagato e il prezzo al litro. Dove c&apos;è la telematica con i litri, il consumo reale dice se i km in più sono fatti davvero o se il furgone consuma tanto.</p>
        <ul className="mt-3 flex flex-col gap-3">
          {[...v.righe].sort((x, y) => (x.differenza ?? 1e12) - (y.differenza ?? 1e12)).map((r) => (
            <li key={r.ds} className="rounded-lg border border-[#e3e8ef] p-3">
              <div className="flex flex-wrap items-baseline gap-x-3"><b>{r.ds}</b><span className="text-sm">rimborso − Q8: <Diff v={r.differenza} />{r.differenza !== null && " €"}</span><span className="text-xs text-ink-muted">costo al km pagato {num(r.q8EuroKm, 3)} € · rimborso {num(r.euroKmPagato, 3)} €</span></div>
              <ul className="mt-1 list-disc pl-5 text-sm">{r.motivi.map((m) => <li key={m}>{m}</li>)}</ul>
            </li>
          ))}
        </ul>
      </section>

      <section data-scheda="fatturato" className="card p-4 md:p-5">
        <h2 className="text-[19px] font-semibold">Fatturato e km — {nomeMese}, stessi giorni<Guida cosa={"Il fatturato della station diviso per tipo (rotte, premi, carburante, rimborsi) e rapportato a rotte e km."} da={"le fatture Amazon del mese"} come={"Somma delle righe di fattura fino all'ultimo giorno fatturato; € per rotta = rotte € ÷ numero di rotte. Le rotte si contano come in Fatturato → Rotte e € per rotta: next tutte, same day A più il maggiore tra B e C per giorno. Percentuale in piccolo: sotto il fatturato di una station = la station sul fatturato di tutte le station; sotto rotte, premi, carburante, rimborsi, cancellazioni e altro = quella parte sul fatturato della stessa station negli stessi giorni."} perche={"Per pesare il carburante sul fatturato della stessa station e degli stessi giorni."} /></h2>
        <p className="mt-1 text-xs text-ink-muted">Fatturato = tutte le righe di fattura fino all&apos;ultimo giorno fatturato. Premi = Premio di Risultato e bonus; Rimborsi = pedaggi, parcheggi, OTR e tutti gli altri incentivi tranne il Premio di Risultato (classe della riga in fattura: è più largo della pagina Rimborsi, che conta solo parcheggi, pedaggi e OTR riconoscendoli dalla descrizione); Altro = training, note credito e il resto.</p>
        <div className="mt-2 overflow-x-auto">
          <table className="table-base text-sm">
            <thead><tr><th>DS</th><th className="text-right">Fatturato €</th><th className="text-right">Rotte €</th><th className="text-right">Rotte</th><th className="text-right">€/rotta</th><th className="text-right">Premi €</th><th className="text-right">Carburante €</th><th className="text-right">Rimborsi €</th><th className="text-right">Cancellazioni €</th><th className="text-right">Altro €</th><th className="text-right">Fatturato/km</th><th className="text-right">Km/rotta</th><th className="text-right">Q8 €/rotta</th><th className="text-right">Q8 % fatturato</th></tr></thead>
            <tbody>
              {righe.map((r) => { const f = r.fatturato; return (
                <tr key={r.ds} className={r.ds === "Totale" ? "font-semibold" : ""}>
                  <td><Ds ds={r.ds} /></td><td className="text-right font-mono">{eur(f.totale)}{r.ds !== "Totale" && <Quota valore={f.totale} base={t.fatturato.totale} su="del totale" className="block" />}</td><td className="text-right font-mono">{eur(f.rotte)}<Quota valore={f.rotte} base={f.totale} su="del fatturato" className="block" /></td><td className="text-right font-mono">{num(f.nRotte)}</td><td className="text-right font-mono">{num(r.euroRotta, 2)}</td>
                  {[f.premi, f.carburante, f.rimborsi, f.cancellazioni, f.altro].map((v, i) => <td key={i} className="text-right font-mono">{eur(v)}<Quota valore={v} base={f.totale} su="del fatturato" className="block" /></td>)}
                  <td className="text-right font-mono">{num(r.fatturatoKm, 2)}</td><td className="text-right font-mono">{num(r.kmRotta, 1)}</td><td className="text-right font-mono">{num(r.carburanteRotta, 2)}</td><td className="text-right font-mono">{r.q8SuFatturato === null ? "—" : `${num(r.q8SuFatturato, 1)}%`}</td>
                </tr>
              ); })}
            </tbody>
          </table>
        </div>
      </section>

      <section data-scheda="telematica" className="card p-4 md:p-5">
        <h2 className="text-[19px] font-semibold">Km fatti e consumo reale (telematica)<Guida cosa={"I km davvero percorsi dai furgoni e il loro consumo, per station."} da={"la telematica dei furgoni (solo quelli che la hanno)"} come={"Km e litri letti dai furgoni negli stessi giorni. Km per furgone al giorno = km fatti ÷ giorni in cui un furgone si è mosso. Consumo = litri ÷ km × 100, solo sui furgoni che mandano i litri e solo se questi hanno fatto più di 500 km; sotto la soglia c'è un trattino."} perche={"I km pagati da Amazon sono meno di quelli fatti: qui vedi la differenza."} /></h2>
        <p className="mt-1 text-xs text-ink-muted">Solo i furgoni con la telematica collegata, negli stessi giorni. Consumo reale = {kml ? "km fatti ÷ litri riforniti" : "litri riforniti ÷ km fatti"}, contato solo sui furgoni che mandano i litri. Dove la telematica copre pochi furgoni i km fatti non si possono confrontare con quelli pagati.</p>
        <div className="mt-2 overflow-x-auto">
          <table className="table-base text-sm">
            <thead><tr><th>DS</th><th className="text-right">Furgoni con telematica</th><th className="text-right">Km fatti</th><th className="text-right">Km per furgone al giorno</th><th className="text-right">{kml ? "Km con un litro (reale)" : "Consumo reale L/100"}</th><th className="text-right">{kml ? "Km pagati per litro" : "L/100 km pagati"}</th><th className="text-right">Ore a motore acceso da fermo</th></tr></thead>
            <tbody>
              {righe.map((r) => (
                <tr key={r.ds} className={r.ds === "Totale" ? "font-semibold" : ""}>
                  <td>{r.ds}</td><td className="text-right font-mono">{r.tel.furgoni ? `${r.tel.furgoni} su ${r.tel.flotta}` : `0 su ${r.tel.flotta}`}</td><td className="text-right font-mono">{r.tel.furgoni ? num(r.tel.km) : "—"}</td>
                  <td className="text-right font-mono">{num(r.tel.kmFurgoneGiorno)}</td><td className="text-right font-mono">{num(kml ? r.tel.kmLitro : r.tel.consumo100, 1)}</td><td className="text-right font-mono">{num(kml ? r.kmLitro : r.litri100, 1)}</td><td className="text-right font-mono">{r.tel.furgoni ? num(r.tel.oreFermo) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section data-scheda="settimane" className="card p-4 md:p-5">
        <h2 className="text-[19px] font-semibold">Settimana per settimana: rimborso − Q8<Guida cosa={"Per ogni settimana Amazon la differenza tra rimborso e spesa Q8, per station."} da={"le fatture Amazon (righe Fuel Allowance) e le fatture Q8"} come={"Rimborso della settimana meno Q8 dei giorni della stessa settimana."} perche={"Per vedere se il risultato del mese viene da una settimana sola."} /></h2>
        <p className="mt-1 text-xs text-ink-muted">Settimane Amazon (domenica–sabato), solo i giorni del mese già fatturati per ogni DS. Il trattino vuol dire che per quei giorni mancano le fatture o la spesa Q8.</p>
        <div className="mt-2 overflow-x-auto">
          <table className="table-base text-sm">
            <thead><tr><th>Sett.</th><th>Giorni</th><th className="text-right">Km pagati</th><th className="text-right">Rimborso €</th><th className="text-right">Q8 €</th><th className="text-right">Diff.</th>{dsList.map((d) => <th key={d} className="text-right">{d}</th>)}</tr></thead>
            <tbody>
              {v.settimane.map((w) => (
                <tr key={w.week}><td>{w.week}</td><td className="whitespace-nowrap">{etichettaTaglio(w.dal)}–{etichettaTaglio(w.al)}</td><td className="text-right font-mono">{num(w.km)}</td><td className="text-right font-mono">{eur(w.rimborso)}</td><td className="text-right font-mono">{eur(w.q8)}</td><td className="text-right font-mono"><Diff v={w.diff} /></td>{dsList.map((d) => <td key={d} className="text-right font-mono"><Diff v={w.perDs[d].diff} /></td>)}</tr>
              ))}
              {!c.settimane.length && <tr><td colSpan={6 + dsList.length} className="text-ink-muted">Nessuna settimana fatturata nel mese.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
