import Link from "next/link";
import { requireSuperAdmin } from "@/lib/auth";
import { PageHeader, EmptyState } from "@/components/ui";
import { Guida } from "@/components/Guida";
import { copertura, driverDnrInSalita, vistaDriver, vistaStazioni } from "@/lib/costoPacco/dati";
import { Quota } from "@/components/Quota";
import { DS_FATTURATO } from "@/domain/fatture/fatturato";
import { ThSpiegato } from "@/components/ThSpiegato";
import { SchedeCpp, VISTE, vistaValida, eur, cpp, int, etichettaPeriodo } from "../comune";
import { intervalloPeriodo } from "@/lib/costo-pacco/periods";
import { EsportaExcel } from "@/components/EsportaExcel";
import { SegnaCaso } from "@/components/SegnaCaso";
import { chiaveCaso, statoPerChiave } from "@/domain/casi";
import { statiCasi } from "@/lib/casi";
import { quante, sommaDi } from "@/domain/righeTotale";
import { totaleDriver } from "./sintesi";

export const dynamic = "force-dynamic";
export const metadata = { title: "Costo per pacco: driver — FleetDSP" };

/** Costo per pacco di ogni driver Amazon: nomi del portale, solo il super admin. */
export default async function DriverPage({ searchParams }: { searchParams: Promise<{ vista?: string; mese?: string; ds?: string; ordine?: string; tutti?: string }> }) {
  const user = await requireSuperAdmin();
  const sp = await searchParams;
  const tipo = vistaValida(sp.vista);
  const cop = await copertura();
  const testa = (
    <>
      <PageHeader pagina="/costo-pacco/driver" title="Costo per pacco: driver" subtitle="Pacchi, DNR e costo per pacco di ogni driver Amazon. Il costo della persona c'è per i SIC collegati (Costo per rotta); furgoni, carburante, pedaggi, parcheggi e altri si dividono sui driver in base ai pacchi. La vedi solo tu." />
      <SchedeCpp attiva="/costo-pacco/driver" user={user} />
    </>
  );
  if (!cop) return <div className="flex flex-col gap-5">{testa}<EmptyState message="Nessun dato del portale Amazon." /></div>;
  // mese di default: l'ultimo mese intero coperto dal portale
  const ultimoIntero = intervalloPeriodo(cop.a.slice(0, 7), "mese").a === cop.a ? cop.a.slice(0, 7) : new Date(Date.parse(`${cop.a.slice(0, 7)}-01T00:00:00Z`) - 864e5).toISOString().slice(0, 7);
  const mese = /^\d{4}-\d{2}$/.test(sp.mese ?? "") ? sp.mese! : ultimoIntero;
  const ds = DS_FATTURATO.includes(sp.ds ?? "") ? sp.ds! : "";
  const ordine = sp.ordine === "pacchi" || sp.ordine === "dnr" ? sp.ordine : "costo";
  const { da, a } = intervalloPeriodo(mese, "mese");
  const [v, dnr, salvati, vs] = await Promise.all([vistaDriver(tipo, da, a), driverDnrInSalita(), statiCasi(), vistaStazioni(tipo, da, a)]);
  // fatturato per pacco spedito della DS nello stesso periodo (pagina Costo per pacco): Amazon non paga per driver, è la media della DS
  const ricavoDs = new Map((vs?.righe ?? []).filter((x) => x.stazione !== "TOTALE").map((x) => [`${x.periodo}|${x.stazione}`, x.ricavoPerPacco] as const));
  const ricavoPerPaccoDs = (r: { periodo: string; stazioni: string[] }) => (r.stazioni.length === 1 ? ricavoDs.get(`${r.periodo}|${r.stazioni[0]}`) ?? null : null);
  const statoDnr = statoPerChiave(salvati, "DNR");
  const righe = (v?.righe ?? []).filter((r) => r.spediti > 0 && (!ds || r.stazioni.includes(ds)))
    .sort((x, y) => x.periodo.localeCompare(y.periodo) || (ordine === "pacchi" ? y.spediti - x.spediti : ordine === "dnr" ? (y.dnrPerMille ?? 0) - (x.dnrPerMille ?? 0) : (y.conCosto ? y.cppPieno ?? 0 : -1) - (x.conCosto ? x.cppPieno ?? 0 : -1)));
  const nonCollegati = righe.filter((r) => !r.persona);
  // il totale è di tutti i driver scelti, anche di quelli non mostrati
  const tot = totaleDriver(righe);
  const q = (o: Record<string, string>) => `/costo-pacco/driver?${new URLSearchParams({ vista: tipo, mese, ds, ordine, ...o })}`;
  // pagina leggera: le prime 100 righe nell'ordine scelto, tutte a richiesta (l'Excel le ha sempre tutte)
  const MAX = 100, tutti = sp.tutti === "1", mostrate = tutti ? righe : righe.slice(0, MAX);

  return (
    <div className="flex flex-col gap-5">
      {testa}
      <form className="flex flex-wrap items-end gap-3 text-sm" action="/costo-pacco/driver">
        <label className="flex flex-col gap-1">Mese<input type="month" name="mese" defaultValue={mese} className="input" /></label>
        <label className="flex flex-col gap-1">Vista<select name="vista" defaultValue={tipo} className="input">{VISTE.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</select></label>
        <label className="flex flex-col gap-1">DS<select name="ds" defaultValue={ds} className="input"><option value="">Tutte</option>{DS_FATTURATO.map((d) => <option key={d}>{d}</option>)}</select></label>
        <input type="hidden" name="ordine" value={ordine} />
        <button className="btn-secondary">Mostra</button>
        <EsportaExcel nome={`costo-per-pacco-driver-${mese}${ds ? `-${ds}` : ""}.xlsx`} fogli={[{ foglio: "Driver", colonne: [{ name: "Periodo" }, { name: "Driver (portale)" }, { name: "ID Amazon" }, { name: "DS" }, { name: "Persona" }, { name: "Fonte del costo" }, { name: "Spediti" }, { name: "Consegnati" }, { name: "DNR" }, { name: "DNR ogni mille", numFmt: "0.00" }, { name: "Costo persona €", numFmt: "#,##0.00" }, { name: "Furgoni e spese €", numFmt: "#,##0.00" }, { name: "Diretto per pacco €", numFmt: "0.000" }, { name: "Pieno per pacco €", numFmt: "0.000" }, { name: "Fatturato per pacco della DS €", numFmt: "0.000" }, { name: "Margine stimato per pacco €", numFmt: "0.000" }],
          righe: righe.map((r) => [r.periodo, r.nome, r.transporterId, r.stazioni.join(", "), r.persona ?? "", r.fonteCosto ?? "", r.spediti, r.consegnati, r.dnr, r.dnrPerMille, r.conCosto ? r.costoDiretto : null, r.quotaStruttura, r.conCosto ? r.cppDiretto : null, r.conCosto ? r.cppPieno : null, ricavoPerPaccoDs(r), r.conCosto && r.cppPieno != null && ricavoPerPaccoDs(r) != null ? ricavoPerPaccoDs(r)! - r.cppPieno : null]) }]} />
      </form>

      {dnr && dnr.driver.length > 0 && (
        <section className="card overflow-x-auto border-warn p-4 md:p-5">
          <h2 className="mb-1 text-[19px] font-semibold">DNR in salita: {dnr.driver.length} driver<Guida cosa="Driver con i pacchi «consegnati ma non ricevuti» (DNR) in aumento." da="Il portale Amazon, pacchi per driver e giorno." come="Ultime 4 settimane assestate (fino a 14 giorni prima dell'ultimo giorno caricato): almeno 3 DNR e 500 pacchi consegnati, DNR ogni mille pacchi almeno doppio della media della sua DS nelle stesse settimane e più alto delle 8 settimane prima." perche="I DNR si pagano e possono nascondere consegne fatte male: meglio parlarne con il driver subito." /></h2>
          <table className="table-base text-sm">
            <thead><tr><ThSpiegato cosa="Il nome del driver come lo scrive Amazon." come="—" da="Il portale Amazon (pacchi per driver e giorno).">Driver (portale)</ThSpiegato><ThSpiegato cosa="La DS dove ha consegnato di più nelle 4 settimane." come="DLZ3 in DLZ2, DVN5 e DVN6 in DVN1." da="Il portale Amazon (pacchi per driver e giorno).">DS</ThSpiegato><ThSpiegato className="text-right" cosa="Pacchi consegnati nelle ultime 4 settimane assestate." come="Somma dei giorni da 6 settimane a 2 settimane fa." da="Il portale Amazon (pacchi per driver e giorno).">Consegnati</ThSpiegato><ThSpiegato className="text-right" cosa="Pacchi «consegnati ma non ricevuti» dal cliente." come="Somma degli stessi giorni." da="Il portale Amazon (pacchi per driver e giorno).">DNR</ThSpiegato><ThSpiegato className="text-right" cosa="DNR ogni mille pacchi consegnati." come="DNR ÷ consegnati × 1000." da="Il portale Amazon (pacchi per driver e giorno).">DNR ‰</ThSpiegato><ThSpiegato className="text-right" cosa="DNR ogni mille nelle 8 settimane precedenti." come="Stesso conto sulle 8 settimane prima (vuoto se ha consegnato meno di 300 pacchi)." da="Il portale Amazon (pacchi per driver e giorno).">8 sett. prima</ThSpiegato><ThSpiegato className="text-right" cosa="DNR ogni mille di tutta la sua DS nelle stesse 4 settimane." come="DNR della DS ÷ consegnati della DS × 1000." da="Il portale Amazon (pacchi per driver e giorno).">Media DS</ThSpiegato><th><span className="sr-only">Gestito</span></th></tr></thead>
            <tbody>{dnr.driver.map((d) => (
              <tr key={d.transporterId}><td>{d.nome}</td><td>{d.stazione}</td><td className="text-right font-mono">{int(d.consegnatiRecenti)}</td><td className="text-right font-mono">{d.dnrRecenti}</td><td className="text-right font-mono font-semibold text-danger">{eur(d.perMilleRecente, 2)}</td><td className="text-right font-mono">{eur(d.perMillePrima, 2)}</td><td className="text-right font-mono">{eur(d.perMilleStation, 2)}</td><td><SegnaCaso controllo="DNR" chiave={chiaveCaso.dnr(d, dnr.fine)} titolo={`${d.nome} (${d.stazione}): ${d.dnrRecenti} DNR`} stato={statoDnr[chiaveCaso.dnr(d, dnr.fine)]} /></td></tr>
            ))}</tbody>
            <tfoot><tr className="font-semibold"><td>Totale</td><td>{dnr.driver.length} driver</td><td className="text-right font-mono">{int(sommaDi(dnr.driver, (d) => d.consegnatiRecenti))}</td><td className="text-right font-mono">{sommaDi(dnr.driver, (d) => d.dnrRecenti)}</td><td className="text-right font-mono">{eur((sommaDi(dnr.driver, (d) => d.dnrRecenti) / (sommaDi(dnr.driver, (d) => d.consegnatiRecenti) || 1)) * 1000, 2)}</td><td></td><td></td><td></td></tr></tfoot>
          </table>
        </section>
      )}

      <section className="card overflow-x-auto p-4 md:p-5">
        <h2 className="mb-1 text-[19px] font-semibold">Driver nel mese ({righe.length})<Guida cosa="Per ogni driver Amazon: pacchi, DNR, costo della persona, quota di furgoni e spese, costo per pacco." da="Pacchi e DNR: il portale Amazon. Costo della persona: Costo per rotta (payroll, o buste × coefficiente), solo SIC collegati. Furgoni e spese: il Conto economico." come="Costo per pacco diretto = costo della persona ÷ pacchi spediti. Pieno = (costo della persona + quota di furgoni, carburante, pedaggi, parcheggi e altri della DS, divisa sui driver in base ai pacchi di ogni giorno) ÷ pacchi spediti. Senza costo della persona (STD o non collegati) il pieno non si mostra: sarebbe troppo basso. Sotto il costo della persona e i furgoni e spese, in piccolo, la loro quota del costo pieno (costo persona + furgoni e spese) del driver. Fatturato per pacco: Amazon non paga per driver, è la media della sua DS nello stesso periodo (pagina Costo per pacco); il margine stimato è quella media meno il suo costo pieno per pacco." perche="Per capire chi consegna a costo più alto e chi ha molti DNR." /></h2>
        <p className="mb-3 text-xs text-ink-muted">Ordina per: {[["costo", "costo per pacco"], ["pacchi", "pacchi"], ["dnr", "DNR"]].map(([k, l], i) => <span key={k}>{i > 0 && " · "}{k === ordine ? <strong>{l}</strong> : <Link className="underline" href={q({ ordine: k })}>{l}</Link>}</span>)}. {nonCollegati.length > 0 && <>{nonCollegati.length} driver non collegati a una persona: <Link className="underline" href="/costo-pacco/collegamento">collegali</Link>. </>}Costo degli STD: fattura Adecco per persona {v?.mesiAdit.length ? `(${v.mesiAdit.join(", ")})` : "(nessun mese)"}{v?.mesiOre.length ? `, ore del Report Adecco × tariffe per ${v.mesiOre.join(", ")}` : ""}.</p>
        <table className="table-base text-sm">
          <thead><tr>{tipo !== "mese" && <ThSpiegato cosa="La settimana, con le date." come="Settimana ISO lun–dom o Amazon dom–sab, come scelto sopra." da="Calendario.">Settimana</ThSpiegato>}<ThSpiegato cosa="Il nome del driver come lo scrive Amazon." come="—" da="Il portale Amazon (pacchi per driver e giorno).">Driver (portale)</ThSpiegato><ThSpiegato cosa="Le DS dove ha consegnato nel periodo." come="DLZ3 in DLZ2, DVN5 e DVN6 in DVN1." da="Il portale Amazon (pacchi per driver e giorno).">DS</ThSpiegato><ThSpiegato cosa="A chi del sito è collegato: SIC (dipendente) o STD (somministrato), e da dove viene il suo costo." come="Collegamento automatico per nome o a mano in «Collegamento driver»." da="Archivio buste (SIC), file dell'agenzia e fatture Adecco (STD).">Persona</ThSpiegato><ThSpiegato className="text-right" cosa="Pacchi affidati al driver." come="Somma dei giorni del periodo." da="Il portale Amazon (pacchi per driver e giorno).">Spediti</ThSpiegato><ThSpiegato className="text-right" cosa="Quota dei pacchi spediti che ha consegnato." come="Consegnati ÷ spediti × 100." da="Il portale Amazon (pacchi per driver e giorno).">Consegnati</ThSpiegato><ThSpiegato className="text-right" cosa="Pacchi «consegnati ma non ricevuti» ogni mille consegnati." come="DNR ÷ consegnati × 1000." da="Il portale Amazon (pacchi per driver e giorno).">DNR ‰</ThSpiegato><ThSpiegato className="text-right" cosa="Quanto ci è costata la persona nel periodo." come="SIC: costo pieno del mese (payroll, o buste × coefficiente) come in Costo per rotta. STD: la fattura di Adecco (ADIT) di quella persona e mese; dove manca, le ore del Report ore lavorate × le tariffe dell'ADIT. Il costo del mese si divide sui giorni in proporzione ai suoi pacchi. In piccolo: % del costo pieno del driver (costo persona + furgoni e spese)." da="Costo per rotta (payroll e buste), fatture e Report ore di Adecco.">Costo persona €</ThSpiegato><ThSpiegato className="text-right" cosa="La sua parte di furgoni, carburante, pedaggi, parcheggi e altri costi della DS." come="Costi della DS del giorno divisi sui driver in proporzione ai pacchi spediti quel giorno. In piccolo: % del costo pieno del driver (costo persona + furgoni e spese), solo se c'è il costo della persona." da="Il Conto economico.">Furgoni e spese €</ThSpiegato><ThSpiegato className="text-right" cosa="Costo della persona per ogni pacco." come="Costo persona ÷ spediti. «—» se manca il costo della persona." da="Costo per rotta, Adecco e portale Amazon.">Diretto / pacco</ThSpiegato><ThSpiegato className="text-right" cosa="Costo totale per ogni pacco: persona più furgoni e spese." come="(Costo persona + furgoni e spese) ÷ spediti. «—» se manca il costo della persona: sarebbe troppo basso. In piccolo: % del fatturato per pacco della sua DS (colonna dopo)." da="Costo per rotta, Adecco, Conto economico e portale Amazon.">Pieno / pacco</ThSpiegato><ThSpiegato className="text-right" cosa="Quanto Amazon paga in media per ogni pacco spedito nella DS del driver. Non è il fatturato del driver: Amazon non paga per driver." come="Fatturato della DS nel periodo ÷ pacchi spediti della DS, lo stesso numero della pagina Costo per pacco. «—» se il driver ha consegnato in più DS nel periodo o se le fatture della DS non sono ancora arrivate fino alla fine del periodo." da="Fatture Amazon e portale Amazon (pagina Costo per pacco).">Fatturato per pacco della DS</ThSpiegato><ThSpiegato className="text-right" cosa="Stima del margine su ogni pacco del driver." come="Fatturato per pacco della DS − costo pieno per pacco del driver. In piccolo: % del fatturato per pacco della DS. «—» se manca uno dei due." da="Colonne Pieno / pacco e Fatturato per pacco della DS.">Margine stimato per pacco</ThSpiegato></tr></thead>
          <tbody>{mostrate.map((r) => {
            const { da: d1, a: d2 } = intervalloPeriodo(r.periodo, tipo);
            const pieno = r.costoDiretto + r.quotaStruttura;
            const fatt = ricavoPerPaccoDs(r);
            const margine = r.conCosto && r.cppPieno != null && fatt != null ? fatt - r.cppPieno : null;
            return (
              <tr key={`${r.periodo}|${r.transporterId}`}>
                {tipo !== "mese" && <td className="whitespace-nowrap">{etichettaPeriodo(r.periodo, tipo, d1, d2)}</td>}
                <td>{r.nome || r.transporterId}</td><td>{r.stazioni.join(", ")}</td>
                <td className="text-xs">{r.persona ? r.persona.split(":")[0] : r.fonteCosto?.startsWith("STD") ? "STD" : <span className="text-warn">non collegato</span>}{r.fonteCosto && <span className="block text-ink-muted">costo: {r.fonteCosto === "SIC" ? "payroll o buste" : r.fonteCosto.replace("STD ", "Adecco, ")}</span>}</td>
                <td className="text-right font-mono">{int(r.spediti)}</td>
                <td className="text-right font-mono">{r.spediti ? `${((r.consegnati / r.spediti) * 100).toLocaleString("it-IT", { maximumFractionDigits: 1 })} %` : "—"}</td>
                <td className="text-right font-mono">{eur(r.dnrPerMille, 2)}</td>
                <td className="text-right font-mono">{r.conCosto ? <>{eur(r.costoDiretto)}<Quota valore={r.costoDiretto} base={pieno} su="del pieno" className="block" /></> : "—"}</td>
                <td className="text-right font-mono">{eur(r.quotaStruttura)}{r.conCosto && <Quota valore={r.quotaStruttura} base={pieno} su="del pieno" className="block" />}</td>
                <td className="text-right font-mono">{r.conCosto ? cpp(r.cppDiretto) : "—"}</td>
                <td className="text-right font-mono">{r.conCosto ? <>{cpp(r.cppPieno)}<Quota valore={r.cppPieno} base={fatt} su="del fatt. DS" className="block" /></> : "—"}</td>
                <td className="text-right font-mono">{cpp(fatt)}</td>
                <td className={`text-right font-mono ${margine != null && margine < 0 ? "text-danger" : ""}`}>{margine != null ? <>{cpp(margine)}<Quota valore={margine} base={fatt} su="del fatt. DS" className="block" /></> : "—"}</td>
              </tr>
            );
          })}</tbody>
          {tot && (
            <tfoot><tr className="font-semibold">
              <td>Totale</td>{tipo !== "mese" && <td>{quante(righe.length, "riga", "righe")}</td>}<td></td><td>{tot.driver} driver</td>
              <td className="text-right font-mono">{int(tot.spediti)}</td>
              <td className="text-right font-mono">{tot.consegnatiPct === null ? "—" : `${tot.consegnatiPct.toLocaleString("it-IT", { maximumFractionDigits: 1 })} %`}</td>
              <td className="text-right font-mono">{eur(tot.dnrPerMille, 2)}</td>
              <td className="text-right font-mono">{eur(tot.costoPersone)}</td>
              <td className="text-right font-mono">{eur(tot.struttura)}</td>
              <td className="text-right font-mono">{cpp(tot.cppDiretto)}</td><td className="text-right font-mono">{cpp(tot.cppPieno)}</td><td></td><td></td>
            </tr></tfoot>
          )}
        </table>
        {righe.length > MAX && <p className="mt-2 text-sm">{tutti ? <Link className="underline" href={q({})}>Mostra solo le prime {MAX}</Link> : <>Sono le prime {MAX} righe su {righe.length}. <Link className="font-semibold text-brand underline" href={q({ tutti: "1" })}>Mostra tutti i {righe.length}</Link> (l&apos;Excel le ha sempre tutte).</>}</p>}
      </section>
    </div>
  );
}
