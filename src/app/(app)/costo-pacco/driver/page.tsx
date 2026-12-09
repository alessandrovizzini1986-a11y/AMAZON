import Link from "next/link";
import { requireSuperAdmin } from "@/lib/auth";
import { PageHeader, EmptyState } from "@/components/ui";
import { Guida } from "@/components/Guida";
import { copertura, driverDnrInSalita, vistaDriver } from "@/lib/costoPacco/dati";
import { DS_FATTURATO } from "@/domain/fatture/fatturato";
import { SchedeCpp, VISTE, vistaValida, eur, cpp, int, etichettaPeriodo } from "../comune";
import { intervalloPeriodo } from "@/lib/costo-pacco/periods";
import { SegnaCaso } from "@/components/SegnaCaso";
import { chiaveCaso, statoPerChiave } from "@/domain/casi";
import { statiCasi } from "@/lib/casi";

export const dynamic = "force-dynamic";
export const metadata = { title: "Costo per pacco: driver — FleetDSP" };

/** Costo per pacco di ogni driver Amazon: nomi del portale, solo il super admin. */
export default async function DriverPage({ searchParams }: { searchParams: Promise<{ vista?: string; mese?: string; ds?: string; ordine?: string }> }) {
  const user = await requireSuperAdmin();
  const sp = await searchParams;
  const tipo = vistaValida(sp.vista);
  const cop = await copertura();
  const testa = (
    <>
      <PageHeader eyebrow="Soldi · Amazon" title="Costo per pacco: driver" subtitle="Pacchi, DNR e costo per pacco di ogni driver Amazon. Il costo della persona c'è per i SIC collegati (Costo per rotta); furgoni, carburante, pedaggi, parcheggi e altri si dividono sui driver in base ai pacchi. La vedi solo tu." />
      <SchedeCpp attiva="/costo-pacco/driver" superAdmin={!!user.superAdmin} />
    </>
  );
  if (!cop) return <div className="flex flex-col gap-5">{testa}<EmptyState message="Nessun dato del portale Amazon." /></div>;
  // mese di default: l'ultimo mese intero coperto dal portale
  const ultimoIntero = intervalloPeriodo(cop.a.slice(0, 7), "mese").a === cop.a ? cop.a.slice(0, 7) : new Date(Date.parse(`${cop.a.slice(0, 7)}-01T00:00:00Z`) - 864e5).toISOString().slice(0, 7);
  const mese = /^\d{4}-\d{2}$/.test(sp.mese ?? "") ? sp.mese! : ultimoIntero;
  const ds = DS_FATTURATO.includes(sp.ds ?? "") ? sp.ds! : "";
  const ordine = sp.ordine === "pacchi" || sp.ordine === "dnr" ? sp.ordine : "costo";
  const { da, a } = intervalloPeriodo(mese, "mese");
  const [v, dnr, salvati] = await Promise.all([vistaDriver(tipo, da, a), driverDnrInSalita(), statiCasi()]);
  const statoDnr = statoPerChiave(salvati, "DNR");
  const righe = (v?.righe ?? []).filter((r) => r.spediti > 0 && (!ds || r.stazioni.includes(ds)))
    .sort((x, y) => x.periodo.localeCompare(y.periodo) || (ordine === "pacchi" ? y.spediti - x.spediti : ordine === "dnr" ? (y.dnrPerMille ?? 0) - (x.dnrPerMille ?? 0) : (y.conCosto ? y.cppPieno ?? 0 : -1) - (x.conCosto ? x.cppPieno ?? 0 : -1)));
  const nonCollegati = righe.filter((r) => !r.persona);
  const q = (o: Record<string, string>) => `/costo-pacco/driver?${new URLSearchParams({ vista: tipo, mese, ds, ordine, ...o })}`;

  return (
    <div className="flex flex-col gap-5">
      {testa}
      <form className="flex flex-wrap items-end gap-3 text-sm" action="/costo-pacco/driver">
        <label className="flex flex-col gap-1">Mese<input type="month" name="mese" defaultValue={mese} className="input" /></label>
        <label className="flex flex-col gap-1">Vista<select name="vista" defaultValue={tipo} className="input">{VISTE.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</select></label>
        <label className="flex flex-col gap-1">DS<select name="ds" defaultValue={ds} className="input"><option value="">Tutte</option>{DS_FATTURATO.map((d) => <option key={d}>{d}</option>)}</select></label>
        <input type="hidden" name="ordine" value={ordine} />
        <button className="btn-secondary">Mostra</button>
      </form>

      {dnr && dnr.driver.length > 0 && (
        <section className="card overflow-x-auto border-warn p-4 md:p-5">
          <h2 className="mb-1 text-[19px] font-semibold">DNR in salita: {dnr.driver.length} driver<Guida cosa="Driver con i pacchi «consegnati ma non ricevuti» (DNR) in aumento." da="Il portale Amazon, pacchi per driver e giorno." come="Ultime 4 settimane assestate (fino a 14 giorni prima dell'ultimo giorno caricato): almeno 3 DNR e 500 pacchi consegnati, DNR ogni mille pacchi almeno doppio della media della sua DS nelle stesse settimane e più alto delle 8 settimane prima." perche="I DNR si pagano e possono nascondere consegne fatte male: meglio parlarne con il driver subito." /></h2>
          <table className="table-base text-sm">
            <thead><tr><th>Driver (portale)</th><th>DS</th><th className="text-right">Consegnati</th><th className="text-right">DNR</th><th className="text-right">DNR ‰</th><th className="text-right">8 sett. prima</th><th className="text-right">Media DS</th><th /></tr></thead>
            <tbody>{dnr.driver.map((d) => (
              <tr key={d.transporterId}><td>{d.nome}</td><td>{d.stazione}</td><td className="text-right font-mono">{int(d.consegnatiRecenti)}</td><td className="text-right font-mono">{d.dnrRecenti}</td><td className="text-right font-mono font-semibold text-danger">{eur(d.perMilleRecente, 2)}</td><td className="text-right font-mono">{eur(d.perMillePrima, 2)}</td><td className="text-right font-mono">{eur(d.perMilleStation, 2)}</td><td><SegnaCaso controllo="DNR" chiave={chiaveCaso.dnr(d, dnr.fine)} titolo={`${d.nome} (${d.stazione}): ${d.dnrRecenti} DNR`} stato={statoDnr[chiaveCaso.dnr(d, dnr.fine)]} /></td></tr>
            ))}</tbody>
          </table>
        </section>
      )}

      <section className="card overflow-x-auto p-4 md:p-5">
        <h2 className="mb-1 text-[19px] font-semibold">Driver nel mese ({righe.length})<Guida cosa="Per ogni driver Amazon: pacchi, DNR, costo della persona, quota di furgoni e spese, costo per pacco." da="Pacchi e DNR: il portale Amazon. Costo della persona: Costo per rotta (payroll, o buste × coefficiente), solo SIC collegati. Furgoni e spese: il Conto economico." come="Costo per pacco diretto = costo della persona ÷ pacchi spediti. Pieno = (costo della persona + quota di furgoni, carburante, pedaggi, parcheggi e altri della DS, divisa sui driver in base ai pacchi di ogni giorno) ÷ pacchi spediti. Senza costo della persona (STD o non collegati) il pieno non si mostra: sarebbe troppo basso." perche="Per capire chi consegna a costo più alto e chi ha molti DNR." /></h2>
        <p className="mb-3 text-xs text-ink-muted">Ordina per: {[["costo", "costo per pacco"], ["pacchi", "pacchi"], ["dnr", "DNR"]].map(([k, l], i) => <span key={k}>{i > 0 && " · "}{k === ordine ? <strong>{l}</strong> : <Link className="underline" href={q({ ordine: k })}>{l}</Link>}</span>)}. {nonCollegati.length > 0 && <>{nonCollegati.length} driver non collegati a una persona: <Link className="underline" href="/costo-pacco/collegamento">collegali</Link>.</>}</p>
        <table className="table-base text-sm">
          <thead><tr>{tipo !== "mese" && <th>Settimana</th>}<th>Driver (portale)</th><th>DS</th><th>Persona</th><th className="text-right">Spediti</th><th className="text-right">Consegnati</th><th className="text-right">DNR ‰</th><th className="text-right">Costo persona €</th><th className="text-right">Furgoni e spese €</th><th className="text-right">Diretto / pacco</th><th className="text-right">Pieno / pacco</th></tr></thead>
          <tbody>{righe.map((r) => {
            const { da: d1, a: d2 } = intervalloPeriodo(r.periodo, tipo);
            return (
              <tr key={`${r.periodo}|${r.transporterId}`}>
                {tipo !== "mese" && <td className="whitespace-nowrap">{etichettaPeriodo(r.periodo, tipo, d1, d2)}</td>}
                <td>{r.nome || r.transporterId}</td><td>{r.stazioni.join(", ")}</td>
                <td className="text-xs">{r.persona ? r.persona.split(":")[0] : <span className="text-warn">non collegato</span>}</td>
                <td className="text-right font-mono">{int(r.spediti)}</td>
                <td className="text-right font-mono">{r.spediti ? `${((r.consegnati / r.spediti) * 100).toLocaleString("it-IT", { maximumFractionDigits: 1 })} %` : "—"}</td>
                <td className="text-right font-mono">{eur(r.dnrPerMille, 2)}</td>
                <td className="text-right font-mono">{r.conCosto ? eur(r.costoDiretto) : "—"}</td>
                <td className="text-right font-mono">{eur(r.quotaStruttura)}</td>
                <td className="text-right font-mono">{r.conCosto ? cpp(r.cppDiretto) : "—"}</td>
                <td className="text-right font-mono">{r.conCosto ? cpp(r.cppPieno) : "—"}</td>
              </tr>
            );
          })}</tbody>
        </table>
      </section>
    </div>
  );
}
