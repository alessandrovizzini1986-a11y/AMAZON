import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { oggiRoma } from "@/lib/portale-sync/server";
import { can } from "@/lib/rbac";
import { db } from "@/lib/db";
import { PageHeader, EmptyState } from "@/components/ui";
import { Guida } from "@/components/Guida";
import { copertura, qualita, rotteFatturaPortale, ultimoImport } from "@/lib/costoPacco/dati";
import { intervalloPeriodo } from "@/lib/costo-pacco/periods";
import { ThSpiegato } from "@/components/ThSpiegato";
import { Esplodi } from "@/components/Esplodi";
import { int, dataIt } from "../comune";
import { settimanaScritta } from "@/lib/mesi";
import { giorniDalGiro, quantoFa } from "@/domain/costoPacco/giroFermo";
import { datiVecchi, NOMI_ANOMALIE, perTipo, rispostaDati } from "./sintesi";

export const dynamic = "force-dynamic";
export const metadata = { title: "Dati di Amazon: manca qualcosa? — FleetDSP" };

const it = (d: string) => d.split("-").reverse().join("/");

export default async function QualitaPage() {
  const user = await requireUser();
  if (!can(user, "costi.view")) redirect("/");
  const [cop, ultimo, imp] = await Promise.all([copertura(), ultimoImport(), db.portaleImport.findMany({ where: { completato: true }, orderBy: { creatoIl: "desc" }, take: 8, select: { creatoIl: true, periodoDa: true, periodoA: true, nuove: true, aggiornate: true, invariate: true, righeDriver: true, righeRotte: true } })]);
  const testa = <PageHeader pagina="/costo-pacco/qualita" title="Dati di Amazon: manca qualcosa?" subtitle="I pacchi e le rotte di Amazon: cosa non torna e fino a che giorno ci sono." />;
  if (!cop) return <div className="flex flex-col gap-5">{testa}<EmptyState message="Mancano i pacchi di Amazon: arrivano con il giro del portale." /></div>;
  const [q, rotte, rotteRange] = await Promise.all([qualita(cop.da, cop.a), rotteFatturaPortale(new Date(Date.parse(`${cop.a}T00:00:00Z`) - 70 * 864e5).toISOString().slice(0, 10), cop.a), db.rottaGiorno.aggregate({ _min: { data: true }, _max: { data: true }, _count: { _all: true } })]);
  const stazioni = [...new Set(q.volumi.map((v) => v.stazione))].sort();
  const mesi = [...new Set(q.volumi.map((v) => v.data.slice(0, 7)))].sort();
  const giorni = new Map<string, number>();
  for (const v of q.volumi) if (v.spediti > 0) giorni.set(`${v.stazione}|${v.data.slice(0, 7)}`, (giorni.get(`${v.stazione}|${v.data.slice(0, 7)}`) ?? 0) + 1);
  const giorniDa = giorniDalGiro(ultimo?.creatoIl, oggiRoma());
  const vecchi = datiVecchi(giorniDa, cop.a, oggiRoma());
  const risposta = rispostaDati(q.anomalie, new Date(Date.parse(`${cop.a}T00:00:00Z`) - 27 * 864e5).toISOString().slice(0, 10), vecchi ? it(cop.a) : null), tipi = perTipo(q.anomalie);
  const settimane = [...new Set(rotte.map((r) => r.settimana))].sort().slice(-8);
  const dsR = [...new Set(rotte.map((r) => r.ds))].sort();

  return (
    <div className="flex flex-col gap-5">
      {testa}
      <section className="card p-4 md:p-5">
        <p className={`text-lg font-semibold ${risposta.torna ? "text-ok" : "text-warn"}`}>{risposta.frase}</p>
        {risposta.cosa.length > 0 && <ul className="mt-1 list-disc pl-5 text-sm">{risposta.cosa.map((x) => <li key={x}>{x}</li>)}</ul>}
        {risposta.segnali && <p className="mt-1 text-sm text-ink-muted">{risposta.segnali}</p>}
        {risposta.prima > 0 && <p className="mt-1 text-sm text-ink-muted">Nei mesi prima {risposta.prima === 1 ? "c'è un caso che non torna" : `ci sono ${risposta.prima.toLocaleString("it-IT", { useGrouping: "always" })} casi che non tornano`}: li trovi qui sotto.</p>}
        {!vecchi && <p className="mt-1 text-sm">I pacchi arrivano fino al <b>{it(cop.a)}</b>. Ultimo giro del portale: {quantoFa(giorniDa)}.</p>}
        {vecchi && <p className="mt-3 rounded-control border border-warn bg-warn-soft px-3 py-2 text-sm">{vecchi === "pacchi" ? "Il giro del portale è stato fatto ma questi pacchi non sono arrivati: va rifatto" : <>I giorni nuovi li porta il giro del portale ({giorniDa === null ? "non ne risulta nessuno" : `l'ultimo: ${quantoFa(giorniDa)}`})</>}. {user.fuoriMenu?.includes("/portale-amazon") ? "Chiedilo a chi lo segue." : <Link className="font-semibold underline" href="/portale-amazon#giro">Fai il giro del portale →</Link>} Dopo circa 92 giorni Amazon cancella le rotte e non si recuperano più.</p>}
      </section>

      <section className="card p-4 md:p-5">
        <h2 className="mb-2 text-[19px] font-semibold">Che cosa non torna<Guida cosa="I giorni in cui i dati di Amazon non tornano tra loro." da="Il portale Amazon, pacchi per station e per autista." come="Il sito controlla i pacchi di ogni station e giorno contro le rotte, contro la somma degli autisti e contro i giorni normali." perche="Sono segnali da guardare, non errori certi: pochi pacchi a rotta, per esempio, vuol dire spesso molte rotte brevi." /></h2>
        {tipi.length === 0 ? <p className="text-sm text-ok">✓ Non ho trovato niente che non torni.</p> : tipi.map(({ codice: c, righe: l, quante, conta }) => (
          <details key={c} className="border-t border-line py-2 text-sm">
            <summary className="cursor-pointer"><strong>{NOMI_ANOMALIE[c]?.titolo ?? c}</strong>: {int(quante)}{!conta && <span className="text-ink-muted"> (da sapere, non è un errore)</span>}</summary>
            <ul className="mt-1 list-disc pl-5 text-xs">{l.slice(0, 40).map((a, i) => <li key={i}>{a.stazione ? `${a.stazione} ` : ""}{a.data ? `${dataIt(a.data)}: ` : ""}{a.dettaglio}</li>)}{l.length > 40 && <li>… e altri {int(l.length - 40)}</li>}</ul>
          </details>
        ))}
      </section>

      <Esplodi titolo="Di quali giorni ci sono i pacchi?" riassunto={`Dal ${it(cop.da)} al ${it(cop.a)}, ${stazioni.length} station`}>
        <p className="mb-2 text-sm text-ink-muted">In giallo i mesi a cui mancano più di 5 giorni.<Guida cosa="Per ogni station e mese, quanti giorni hanno pacchi." da="Il portale Amazon." come="DLZ3, DVN5 e DVN6 sono a parte come nel portale: nei conti stanno in DLZ2 e DVN1." perche="Per vedere se manca qualche giorno." /></p>
        <div className="overflow-x-auto">
        <table className="table-base text-sm">
          <thead><tr><ThSpiegato cosa="La station, come nel portale." da="Il portale Amazon.">Station</ThSpiegato>{mesi.map((m) => <ThSpiegato key={m} className="text-right" cosa={`Giorni di ${m.slice(5)}/${m.slice(0, 4)} con pacchi.`} come="Giorni con almeno un pacco affidato; in giallo se ne mancano più di 5." da="Il portale Amazon.">{`${m.slice(5)}/${m.slice(2, 4)}`}</ThSpiegato>)}</tr></thead>
          <tbody>{stazioni.map((s) => <tr key={s}><td>{s}</td>{mesi.map((m) => { const g = giorni.get(`${s}|${m}`) ?? 0, tot = Number(intervalloPeriodo(m, "mese").a.slice(8)); return <td key={m} className={`text-right font-mono ${g && g < tot - 5 && !["DLZ3", "DVN5", "DVN6"].includes(s) ? "text-warn" : ""}`}>{g || "·"}</td>; })}</tr>)}</tbody>
        </table>
        </div>
      </Esplodi>

      <Esplodi titolo="Quando sono arrivati i dati?" riassunto={`Ultimo giro ${quantoFa(giorniDa)}: pacchi fino al ${it(cop.a)}, rotte fino al ${rotteRange._max.data ? it(rotteRange._max.data) : "—"}`}>
        <p className="text-sm">Pacchi dal {it(cop.da)} al {it(cop.a)}. Rotte dal {rotteRange._min.data ? it(rotteRange._min.data) : "—"} al {rotteRange._max.data ? it(rotteRange._max.data) : "—"}: {int(rotteRange._count._all)}.<Guida cosa="Gli ultimi giri del portale e i giorni che hanno portato." da="Il giro del portale, che si fa in Amazon → Rotte fatte." come="Ogni giro aggiunge i giorni nuovi e corregge quelli recenti: pacchi non ricevuti e resi cambiano per circa due settimane. Non cancella mai niente." perche="Se passano più di 60 giorni tra due giri si perdono delle rotte." /></p>
        {imp.length > 0 && (
          <div className="overflow-x-auto">
          <table className="table-base mt-3 text-sm">
            <thead><tr><ThSpiegato cosa="Quando è stato fatto il giro." da="Il giro del portale.">Quando</ThSpiegato><ThSpiegato cosa="I giorni letti in quel giro." da="Il giro del portale.">Giorni letti</ThSpiegato><ThSpiegato className="text-right" cosa="Righe che il sito non aveva." come="Station, autisti e rotte insieme." da="Il giro del portale.">Righe nuove</ThSpiegato><ThSpiegato className="text-right" cosa="Righe che il sito aveva già e che Amazon ha cambiato." come="Vale il giro più recente." da="Il giro del portale.">Corrette</ThSpiegato><ThSpiegato className="text-right" cosa="Righe che il sito aveva già, senza cambi." da="Il giro del portale.">Uguali a prima</ThSpiegato></tr></thead>
            <tbody>{imp.map((i) => <tr key={i.creatoIl.toISOString()}><td>{i.creatoIl.toLocaleString("it-IT", { timeZone: "Europe/Rome" })}</td><td>{it(i.periodoDa)} – {it(i.periodoA)}</td><td className="text-right font-mono">{int(i.nuove)}</td><td className="text-right font-mono">{int(i.aggiornate)}</td><td className="text-right font-mono">{int(i.invariate)}</td></tr>)}</tbody>
          </table>
          </div>
        )}
      </Esplodi>

      <Esplodi titolo="Rotte in fattura e rotte del portale" riassunto="Si contano in modo diverso: una differenza non è per forza un errore">
        <p className="mb-3 text-sm text-ink-muted">Prima le rotte in fattura, poi quelle del portale. Guarda se la differenza cambia molto da una settimana all&apos;altra.<Guida cosa="Per station e settimana: le rotte in fattura e quelle completate secondo il portale." da="Fatture Amazon e portale Amazon." come="In fattura il same day conta, ogni giorno, il giro del mattino più il maggiore dei due del pomeriggio; il portale conta ogni rotta completata. Le ultime settimane possono non essere ancora in fattura." perche="Dove la differenza cambia di colpo può esserci una rotta non pagata." /></p>
        <div className="overflow-x-auto">
        <table className="table-base text-sm">
          <thead><tr><ThSpiegato cosa="La station." come="DLZ3 in DLZ2, DVN5 e DVN6 in DVN1." da="Fatture e portale Amazon.">Station</ThSpiegato>{settimane.map((w) => <ThSpiegato key={w} className="text-right" cosa={`${settimanaScritta(w)[0].toUpperCase()}${settimanaScritta(w).slice(1)}: rotte in fattura e rotte completate del portale.`} come="Nel costo per pacco valgono quelle in fattura." da="Fatture Amazon e portale Amazon.">{settimanaScritta(w)}</ThSpiegato>)}</tr></thead>
          <tbody>{dsR.map((d) => <tr key={d}><td>{d}</td>{settimane.map((w) => { const r = rotte.find((x) => x.ds === d && x.settimana === w); return <td key={w} className="whitespace-nowrap text-right font-mono">{r ? `${int(r.fattura)} / ${int(r.portale)}` : "·"}</td>; })}</tr>)}</tbody>
        </table>
        </div>
      </Esplodi>
    </div>
  );
}
