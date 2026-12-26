import Link from "next/link";
import { requireSuperAdmin } from "@/lib/auth";
import { PageHeader, EmptyState } from "@/components/ui";
import { Guida } from "@/components/Guida";
import { copertura, driverDnrInSalita, vistaDriver, vistaStazioni } from "@/lib/costoPacco/dati";
import { Quota } from "@/components/Quota";
import { DS_FATTURATO } from "@/domain/fatture/fatturato";
import { ThSpiegato } from "@/components/ThSpiegato";
import { VISTE, vistaValida, eur, cpp, int, etichettaPeriodo } from "../comune";
import { intervalloPeriodo } from "@/lib/costo-pacco/periods";
import { meseScritto } from "@/lib/mesi";
import { EsportaExcel } from "@/components/EsportaExcel";
import { SegnaCaso } from "@/components/SegnaCaso";
import { chiaveCaso, statoPerChiave } from "@/domain/casi";
import { statiCasi } from "@/lib/casi";
import { quante, sommaDi } from "@/domain/righeTotale";
import { fraseDriver, totaleDriver } from "./sintesi";
import { Esplodi } from "@/components/Esplodi";

export const dynamic = "force-dynamic";
export const metadata = { title: "Costo per pacco, autista per autista — FleetDSP" };

const CHI: Record<string, string> = { SIC: "dipendente", STD: "somministrato" };

/** Costo per pacco di ogni driver Amazon: nomi del portale, solo il super admin. */
export default async function DriverPage({ searchParams }: { searchParams: Promise<{ vista?: string; mese?: string; ds?: string; ordine?: string; tutti?: string }> }) {
  await requireSuperAdmin();
  const sp = await searchParams;
  const tipo = vistaValida(sp.vista);
  const cop = await copertura();
  const testa = <PageHeader pagina="/costo-pacco/driver" title="Costo per pacco, autista per autista" subtitle="Quanto ci costa un pacco di ogni autista, e quanti pacchi i clienti dicono di non aver ricevuto." />;
  if (!cop) return <div className="flex flex-col gap-5">{testa}<EmptyState message="Mancano i pacchi di Amazon: arrivano con il giro del portale." /></div>;
  // mese di default: l'ultimo mese intero coperto dal portale
  const ultimoIntero = intervalloPeriodo(cop.a.slice(0, 7), "mese").a === cop.a ? cop.a.slice(0, 7) : new Date(Date.parse(`${cop.a.slice(0, 7)}-01T00:00:00Z`) - 864e5).toISOString().slice(0, 7);
  const mese = /^\d{4}-\d{2}$/.test(sp.mese ?? "") ? sp.mese! : ultimoIntero;
  const ds = DS_FATTURATO.includes(sp.ds ?? "") ? sp.ds! : "";
  const ordine = sp.ordine === "pacchi" || sp.ordine === "dnr" ? sp.ordine : "costo";
  const { da, a } = intervalloPeriodo(mese, "mese");
  const [v, dnr, salvati, vs] = await Promise.all([vistaDriver(tipo, da, a), driverDnrInSalita(), statiCasi(), vistaStazioni(tipo, da, a)]);
  // fatturato per pacco spedito della DS nello stesso periodo (pagina Costo di un pacco Amazon): Amazon non paga per driver, è la media della DS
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
      <p className="text-[17px] font-semibold">{fraseDriver(tot, mese, ds, cop.a < a ? cop.a.split("-").reverse().join("/") : null)}</p>
      {dnr && dnr.driver.length > 0 && (
        <Esplodi id="non-ricevuti" titolo={<span className="text-warn">Pacchi non ricevuti (DNR) in aumento: {dnr.driver.length} {dnr.driver.length === 1 ? "autista" : "autisti"}</span>} riassunto="Almeno il doppio della loro station, e più di prima">
          <p className="mb-2 text-sm text-ink-muted">Le ultime 4 settimane già definitive, contro le 8 prima.<Guida cosa="Gli autisti con sempre più pacchi segnati consegnati che il cliente dice di non avere (DNR)." da="Il portale Amazon." come="Si guardano 4 settimane, fino a 14 giorni prima dell'ultimo giorno arrivato: prima Amazon corregge ancora i numeri. Entra chi ha almeno 3 DNR e 500 pacchi consegnati, almeno il doppio della media della sua station e più di quanti ne aveva nelle 8 settimane prima." perche="I DNR si pagano: meglio parlarne subito con l'autista." /></p>
          <div className="overflow-x-auto"><table className="table-base text-sm">
            <thead><tr><ThSpiegato cosa="Il nome dell'autista come lo scrive Amazon." da="Il portale Amazon.">Autista</ThSpiegato><ThSpiegato cosa="La station dove ha consegnato di più nelle 4 settimane." come="DLZ3 in DLZ2, DVN5 e DVN6 in DVN1." da="Il portale Amazon.">Station</ThSpiegato><ThSpiegato className="text-right" cosa="Pacchi consegnati nelle 4 settimane." come="I giorni da 6 settimane a 2 settimane fa." da="Il portale Amazon.">Consegnati</ThSpiegato><ThSpiegato className="text-right" cosa="Pacchi segnati consegnati che il cliente dice di non avere." come="Negli stessi giorni." da="Il portale Amazon.">Non ricevuti (DNR)</ThSpiegato><ThSpiegato className="text-right" cosa="Quanti DNR ogni mille pacchi consegnati." come="DNR ÷ consegnati × 1000." da="Il portale Amazon.">Ogni mille</ThSpiegato><ThSpiegato className="text-right" cosa="Quanti ne aveva, ogni mille, nelle 8 settimane prima." come="«—» se aveva consegnato meno di 300 pacchi." da="Il portale Amazon.">8 settimane prima</ThSpiegato><ThSpiegato className="text-right" cosa="Quanti DNR ogni mille ha tutta la sua station nelle stesse settimane." come="DNR della station ÷ consegnati della station × 1000." da="Il portale Amazon.">Media della station</ThSpiegato><th><span className="sr-only">Gestito</span></th></tr></thead>
            <tbody>{dnr.driver.map((d) => (
              <tr key={d.transporterId}><td>{d.nome}</td><td>{d.stazione}</td><td className="text-right font-mono">{int(d.consegnatiRecenti)}</td><td className="text-right font-mono">{d.dnrRecenti}</td><td className="text-right font-mono font-semibold text-danger">{eur(d.perMilleRecente, 2)}</td><td className="text-right font-mono">{eur(d.perMillePrima, 2)}</td><td className="text-right font-mono">{eur(d.perMilleStation, 2)}</td><td><SegnaCaso controllo="DNR" chiave={chiaveCaso.dnr(d, dnr.fine)} titolo={`${d.nome} (${d.stazione}): ${d.dnrRecenti} DNR`} stato={statoDnr[chiaveCaso.dnr(d, dnr.fine)]} /></td></tr>
            ))}</tbody>
            <tfoot><tr className="font-semibold"><td>Totale<span data-quota className="block text-xs font-normal text-ink-muted">{dnr.driver.length} {dnr.driver.length === 1 ? "autista" : "autisti"}</span></td><td></td><td className="text-right font-mono">{int(sommaDi(dnr.driver, (d) => d.consegnatiRecenti))}</td><td className="text-right font-mono">{sommaDi(dnr.driver, (d) => d.dnrRecenti)}</td><td className="text-right font-mono">{eur((sommaDi(dnr.driver, (d) => d.dnrRecenti) / (sommaDi(dnr.driver, (d) => d.consegnatiRecenti) || 1)) * 1000, 2)}</td><td></td><td></td><td></td></tr></tfoot>
          </table></div>
        </Esplodi>
      )}

      <form className="flex flex-wrap items-end gap-3 text-sm" action="/costo-pacco/driver">
        <label className="flex flex-col gap-1">Mese<input type="month" name="mese" defaultValue={mese} className="input" /></label>
        <label className="flex flex-col gap-1">Mesi o settimane<select name="vista" defaultValue={tipo} className="input">{VISTE.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</select></label>
        <label className="flex flex-col gap-1">Station<select name="ds" defaultValue={ds} className="input"><option value="">Tutte</option>{DS_FATTURATO.map((d) => <option key={d}>{d}</option>)}</select></label>
        <input type="hidden" name="ordine" value={ordine} />
        <button className="btn-secondary">Mostra</button>
        <EsportaExcel nome={`costo-per-pacco-driver-${mese}${ds ? `-${ds}` : ""}.xlsx`} fogli={[{ foglio: "Driver", colonne: [{ name: "Periodo" }, { name: "Driver (portale)" }, { name: "ID Amazon" }, { name: "DS" }, { name: "Persona" }, { name: "Fonte del costo" }, { name: "Spediti" }, { name: "Consegnati" }, { name: "DNR" }, { name: "DNR ogni mille", numFmt: "0.00" }, { name: "Costo persona €", numFmt: "#,##0.00" }, { name: "Furgoni e spese €", numFmt: "#,##0.00" }, { name: "Diretto per pacco €", numFmt: "0.000" }, { name: "Pieno per pacco €", numFmt: "0.000" }, { name: "Fatturato per pacco della DS €", numFmt: "0.000" }, { name: "Margine stimato per pacco €", numFmt: "0.000" }],
          righe: righe.map((r) => [r.periodo, r.nome, r.transporterId, r.stazioni.join(", "), r.persona ?? "", r.fonteCosto ?? "", r.spediti, r.consegnati, r.dnr, r.dnrPerMille, r.conCosto ? r.costoDiretto : null, r.quotaStruttura, r.conCosto ? r.cppDiretto : null, r.conCosto ? r.cppPieno : null, ricavoPerPaccoDs(r), r.conCosto && r.cppPieno != null && ricavoPerPaccoDs(r) != null ? ricavoPerPaccoDs(r)! - r.cppPieno : null]) }]} />
      </form>

      <section className="card overflow-x-auto p-4 md:p-5">
        <h2 className="mb-1 text-[19px] font-semibold">Quanto costa un pacco, autista per autista<Guida cosa="Per ogni autista: quanti pacchi, quanti non ricevuti e quanto costa un suo pacco." da="Pacchi: il portale Amazon. Costo della persona: buste, file delle paghe e fatture dell'agenzia. Furgoni e spese: «Quanto ci resta»." come="Costo pieno = costo della persona più la sua parte di furgoni, carburante, pedaggi, parcheggi e altri costi della station, divisa in base ai pacchi di ogni giorno. Dove non si conosce il costo della persona c'è «—»: senza, sarebbe troppo basso." perche="Per capire chi costa di più a pacco e chi ha molti pacchi non ricevuti." /></h2>
        <p className="mb-3 text-xs text-ink-muted">Ordina per: {[["costo", "costo per pacco"], ["pacchi", "pacchi"], ["dnr", "pacchi non ricevuti"]].map(([k, l], i) => <span key={k}>{i > 0 && " · "}{k === ordine ? <strong>{l}</strong> : <Link className="underline" href={q({ ordine: k })}>{l}</Link>}</span>)}. {nonCollegati.length > 0 && <>Di {nonCollegati.length} il sito non sa chi sono: <Link className="underline" href="/costo-pacco/collegamento">collegali</Link>. </>}{v?.mesiAdit.length || v?.mesiOre.length ? `Il costo dei somministrati viene ${[v.mesiAdit.length && `dalla fattura dell'agenzia (${v.mesiAdit.map(meseScritto).join(", ")})`, v.mesiOre.length && `dalle ore pagate dall'agenzia (${v.mesiOre.map(meseScritto).join(", ")})`].filter(Boolean).join(" e ")}.` : "Il costo dei somministrati per questo periodo manca."}</p>
        <table className="table-base text-sm">
          <thead><tr>{tipo !== "mese" && <ThSpiegato cosa="La settimana, con le date." come="Da lunedì a domenica o da domenica a sabato, come scelto." da="Calendario.">Settimana</ThSpiegato>}<ThSpiegato cosa="Il nome dell'autista come lo scrive Amazon." da="Il portale Amazon.">Autista</ThSpiegato><ThSpiegato cosa="Le station dove ha consegnato nel periodo." come="DLZ3 in DLZ2, DVN5 e DVN6 in DVN1." da="Il portale Amazon.">Station</ThSpiegato><ThSpiegato cosa="Se è un nostro dipendente o un somministrato, e da dove viene il suo costo." come="Il collegamento si fa per nome, da solo o a mano in «Autisti da collegare»." da="Cedolini e file dell'agenzia.">Chi è</ThSpiegato><ThSpiegato className="text-right" cosa="Pacchi affidati all'autista." come="Somma dei giorni del periodo." da="Il portale Amazon.">Affidati</ThSpiegato><ThSpiegato className="text-right" cosa="Quanti dei pacchi affidati ha consegnato." come="Consegnati ÷ affidati." da="Il portale Amazon.">Consegnati</ThSpiegato><ThSpiegato className="text-right" cosa="Pacchi segnati consegnati che il cliente dice di non avere, ogni mille consegnati." come="DNR ÷ consegnati × 1000." da="Il portale Amazon.">Non ricevuti (DNR) ogni mille</ThSpiegato><ThSpiegato className="text-right" cosa="Quanto ci è costata la persona nel periodo." come="Dipendenti: il costo del mese, dal file delle paghe o stimato dalla busta. Somministrati: la fattura dell'agenzia o, dove manca, le ore pagate per la tariffa. Il mese si divide sui giorni secondo i suoi pacchi. In piccolo, quanto pesa sul costo pieno." da="File delle paghe, buste, fatture e ore dell'agenzia.">Costo della persona €</ThSpiegato><ThSpiegato className="text-right" cosa="La sua parte di furgoni, carburante, pedaggi, parcheggi e altri costi della station." come="I costi del giorno divisi tra gli autisti secondo i pacchi affidati. In piccolo, quanto pesa sul costo pieno." da="«Quanto ci resta».">Furgoni e spese €</ThSpiegato><ThSpiegato className="text-right" cosa="Solo il costo della persona, per ogni pacco." come="Costo della persona ÷ affidati. «—» se manca il costo della persona." da="Le due colonne di prima.">Solo persona, a pacco</ThSpiegato><ThSpiegato className="text-right" cosa="Costo totale per ogni pacco: persona più furgoni e spese." come="(Costo della persona + furgoni e spese) ÷ affidati. «—» se manca il costo della persona: sarebbe troppo basso. In piccolo, quanto pesa su quello che paga Amazon." da="Le colonne di prima.">Costo pieno a pacco</ThSpiegato><ThSpiegato className="text-right" cosa="Quanto Amazon paga in media per un pacco in quella station. Non è dell'autista: Amazon non paga per autista." come="Fatturato della station ÷ pacchi affidati della station. «—» se l'autista ha consegnato in più station o se mancano ancora delle fatture." da="Fatture Amazon e portale Amazon.">Amazon paga a pacco</ThSpiegato><ThSpiegato className="text-right" cosa="Quanto resta, stimato, su ogni pacco dell'autista." come="Quello che paga Amazon − costo pieno a pacco. «—» se manca uno dei due." da="Le due colonne di prima.">Resta a pacco (stima)</ThSpiegato></tr></thead>
          <tbody>{mostrate.map((r) => {
            const { da: d1, a: d2 } = intervalloPeriodo(r.periodo, tipo);
            const pieno = r.costoDiretto + r.quotaStruttura;
            const fatt = ricavoPerPaccoDs(r);
            const margine = r.conCosto && r.cppPieno != null && fatt != null ? fatt - r.cppPieno : null;
            return (
              <tr key={`${r.periodo}|${r.transporterId}`}>
                {tipo !== "mese" && <td className="whitespace-nowrap">{etichettaPeriodo(r.periodo, tipo, d1, d2)}</td>}
                <td>{r.nome || r.transporterId}</td><td>{r.stazioni.join(", ")}</td>
                <td className="text-xs">{r.persona ? CHI[r.persona.split(":")[0]] ?? r.persona.split(":")[0] : r.fonteCosto?.startsWith("STD") ? CHI.STD : <span className="text-warn">da collegare</span>}{r.fonteCosto && <span className="block text-ink-muted">costo: {r.fonteCosto === "SIC" ? "paghe o buste" : r.fonteCosto.replace("STD ", "agenzia, ")}</span>}</td>
                <td className="text-right font-mono">{int(r.spediti)}</td>
                <td className="text-right font-mono">{r.spediti ? `${((r.consegnati / r.spediti) * 100).toLocaleString("it-IT", { maximumFractionDigits: 1, useGrouping: "always" })} %` : "—"}</td>
                <td className="text-right font-mono">{eur(r.dnrPerMille, 2)}</td>
                <td className="text-right font-mono">{r.conCosto ? <>{eur(r.costoDiretto)}<Quota valore={r.costoDiretto} base={pieno} su="del pieno" className="block" /></> : "—"}</td>
                <td className="text-right font-mono">{eur(r.quotaStruttura)}{r.conCosto && <Quota valore={r.quotaStruttura} base={pieno} su="del pieno" className="block" />}</td>
                <td className="text-right font-mono">{r.conCosto ? cpp(r.cppDiretto) : "—"}</td>
                <td className="text-right font-mono">{r.conCosto ? <>{cpp(r.cppPieno)}<Quota valore={r.cppPieno} base={fatt} su="di quello che paga" className="block" /></> : "—"}</td>
                <td className="text-right font-mono">{cpp(fatt)}</td>
                <td className={`text-right font-mono ${margine != null && margine < 0 ? "text-danger" : ""}`}>{margine != null ? <>{cpp(margine)}<Quota valore={margine} base={fatt} su="di quello che paga" className="block" /></> : "—"}</td>
              </tr>
            );
          })}</tbody>
          {tot && (
            <tfoot><tr className="font-semibold">
              <td>Totale</td>{tipo !== "mese" && <td>{quante(righe.length, "riga", "righe")}</td>}<td></td><td>{tot.driver} {tot.driver === 1 ? "autista" : "autisti"}</td>
              <td className="text-right font-mono">{int(tot.spediti)}</td>
              <td className="text-right font-mono">{tot.consegnatiPct === null ? "—" : `${tot.consegnatiPct.toLocaleString("it-IT", { maximumFractionDigits: 1, useGrouping: "always" })} %`}</td>
              <td className="text-right font-mono">{eur(tot.dnrPerMille, 2)}</td>
              <td className="text-right font-mono">{eur(tot.costoPersone)}</td>
              <td className="text-right font-mono">{eur(tot.struttura)}</td>
              <td className="text-right font-mono">{cpp(tot.cppDiretto)}</td><td className="text-right font-mono">{cpp(tot.cppPieno)}</td><td></td><td></td>
            </tr></tfoot>
          )}
        </table>
        {righe.length > MAX && <p className="mt-2 text-sm">{tutti ? <Link className="underline" href={q({})}>Mostra solo le prime {MAX}</Link> : <><Link className="font-semibold text-brand underline" href={q({ tutti: "1" })}>Mostra tutte le {righe.length} righe</Link></>}</p>}
      </section>
    </div>
  );
}
