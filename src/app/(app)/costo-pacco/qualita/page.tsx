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
import { SchedeCpp, int, dataIt } from "../comune";
import { datiVecchi, NOMI_ANOMALIE, perTipo, quantoFa, rispostaDati } from "./sintesi";

export const dynamic = "force-dynamic";
export const metadata = { title: "Dati del portale: tornano? — FleetDSP" };

const it = (d: string) => d.split("-").reverse().join("/");

export default async function QualitaPage() {
  const user = await requireUser();
  if (!can(user, "costi.view")) redirect("/");
  const [cop, ultimo, imp] = await Promise.all([copertura(), ultimoImport(), db.portaleImport.findMany({ where: { completato: true }, orderBy: { creatoIl: "desc" }, take: 8, select: { creatoIl: true, periodoDa: true, periodoA: true, nuove: true, aggiornate: true, invariate: true, righeDriver: true, righeRotte: true } })]);
  const testa = (
    <>
      <PageHeader pagina="/costo-pacco/qualita" title="Dati del portale: tornano?" subtitle="I pacchi e le rotte che arrivano da Amazon: cosa non torna, e fino a che giorno ci sono." />
      <SchedeCpp attiva="/costo-pacco/qualita" user={user} />
    </>
  );
  if (!cop) return <div className="flex flex-col gap-5">{testa}<EmptyState message="Nessun dato del portale Amazon." /></div>;
  const [q, rotte, rotteRange] = await Promise.all([qualita(cop.da, cop.a), rotteFatturaPortale(new Date(Date.parse(`${cop.a}T00:00:00Z`) - 70 * 864e5).toISOString().slice(0, 10), cop.a), db.rottaGiorno.aggregate({ _min: { data: true }, _max: { data: true }, _count: { _all: true } })]);
  const stazioni = [...new Set(q.volumi.map((v) => v.stazione))].sort();
  const mesi = [...new Set(q.volumi.map((v) => v.data.slice(0, 7)))].sort();
  const giorni = new Map<string, number>();
  for (const v of q.volumi) if (v.spediti > 0) giorni.set(`${v.stazione}|${v.data.slice(0, 7)}`, (giorni.get(`${v.stazione}|${v.data.slice(0, 7)}`) ?? 0) + 1);
  const giorniDa = ultimo ? Math.floor((Date.now() - ultimo.creatoIl.getTime()) / 864e5) : null;
  const vecchi = datiVecchi(giorniDa, Math.round((Date.parse(oggiRoma()) - Date.parse(cop.a)) / 864e5));
  const risposta = rispostaDati(q.anomalie, new Date(Date.parse(`${cop.a}T00:00:00Z`) - 27 * 864e5).toISOString().slice(0, 10), vecchi ? it(cop.a) : null), tipi = perTipo(q.anomalie);
  const settimane = [...new Set(rotte.map((r) => r.settimana))].sort().slice(-8);
  const dsR = [...new Set(rotte.map((r) => r.ds))].sort();

  return (
    <div className="flex flex-col gap-5">
      {testa}
      <section className="card p-4 md:p-5">
        <p className={`text-lg font-semibold ${risposta.torna ? "text-ok" : "text-warn"}`}>{risposta.frase}</p>
        {risposta.segnali && <p className="mt-1 text-sm text-ink-muted">{risposta.segnali}</p>}
        {risposta.prima > 0 && <p className="mt-1 text-sm text-ink-muted">Più indietro {risposta.prima === 1 ? "c'è 1 giorno che non torna" : `ci sono ${risposta.prima.toLocaleString("it-IT")} casi che non tornano`}: sono nell&apos;elenco qui sotto.</p>}
        <p className="mt-1 text-sm">I pacchi arrivano fino al <b>{it(cop.a)}</b>. Ultimo giro del portale: {quantoFa(giorniDa)}.</p>
        {vecchi && <p className="mt-3 rounded-control border border-warn bg-warn-soft px-3 py-2 text-sm"><b>I dati sono vecchi.</b> {vecchi === "pacchi" ? `I pacchi si fermano al ${it(cop.a)}, anche se il giro è stato fatto: forse le letture dei pacchi non sono riuscite. Rifai il giro del portale` : "Serve il giro del portale"}{user.fuoriMenu?.includes("/portale-amazon") ? "" : <> (<Link className="underline" href="/portale-amazon#giro">Dati Amazon</Link>)</>}: Amazon cancella le rotte dopo circa 92 giorni e non si recuperano più.</p>}
      </section>

      <section className="card p-4 md:p-5">
        <h2 className="mb-2 text-[19px] font-semibold">Cosa non torna nei dati<Guida cosa="I controlli di qualità del kit sui dati del portale, raggruppati." da="Il portale Amazon (pacchi per station e per driver) e i collegamenti dei driver." come="Consegnati più degli spediti; pacchi senza rotte; giorni in cui le altre station hanno lavorato e questa no; pacchi a rotta oltre il 40 % lontani dalla mediana della station; somma dei driver diversa dalla station oltre il 2 %; driver senza persona." perche="Sono segnali da guardare, non errori certi: i pacchi a rotta lontani dalla mediana, per esempio, sono spesso giorni con molte rotte brevi." /></h2>
        {tipi.length === 0 ? <p className="text-sm text-ok">Nessun problema trovato.</p> : tipi.map(({ codice: c, righe: l, quante, conta }) => (
          <details key={c} className="border-t border-line py-2 text-sm">
            <summary className="cursor-pointer"><strong>{NOMI_ANOMALIE[c]?.titolo ?? c}</strong>: {int(quante)}{!conta && <span className="text-ink-muted"> (da sapere, non è un errore)</span>}</summary>
            <ul className="mt-1 list-disc pl-5 text-xs">{l.slice(0, 40).map((a, i) => <li key={i}>{a.stazione ? `${a.stazione} ` : ""}{a.data ? `${dataIt(a.data)}: ` : ""}{a.dettaglio}</li>)}{l.length > 40 && <li>… e altri {l.length - 40}</li>}</ul>
          </details>
        ))}
      </section>

      <Esplodi titolo="Giorni coperti per station e mese" riassunto={`Pacchi dal ${it(cop.da)} al ${it(cop.a)}, ${stazioni.length} station del portale`}>
        <p className="mb-2 text-sm text-ink-muted">In giallo i mesi a cui mancano più di 5 giorni.<Guida cosa="Per ogni codice del portale e mese, quanti giorni hanno pacchi." da="Il portale Amazon, pacchi per station e giorno." come="Codici del portale come sono: nei conti DLZ3 va in DLZ2, DVN5 e DVN6 in DVN1. Un mese è completo per il costo per pacco se il portale copre tutti i suoi giorni." perche="Per vedere a colpo d'occhio se manca qualche giorno." /></p>
        <div className="overflow-x-auto">
        <table className="table-base text-sm">
          <thead><tr><ThSpiegato cosa="Codice della station nel portale." come="Codici come nel portale." da="Il portale Amazon.">Station</ThSpiegato>{mesi.map((m) => <ThSpiegato key={m} className="text-right" cosa={`Giorni di ${m.slice(5)}/${m.slice(0, 4)} con pacchi.`} come="Giorni con almeno un pacco spedito; in giallo se mancano più di 5 giorni." da="Il portale Amazon.">{`${m.slice(5)}/${m.slice(2, 4)}`}</ThSpiegato>)}</tr></thead>
          <tbody>{stazioni.map((s) => <tr key={s}><td>{s}</td>{mesi.map((m) => { const g = giorni.get(`${s}|${m}`) ?? 0, tot = Number(intervalloPeriodo(m, "mese").a.slice(8)); return <td key={m} className={`text-right font-mono ${g && g < tot - 5 && !["DLZ3", "DVN5", "DVN6"].includes(s) ? "text-warn" : ""}`}>{g || "·"}</td>; })}</tr>)}</tbody>
        </table>
        </div>
      </Esplodi>

      <Esplodi titolo="Aggiornamento" riassunto={`Ultimo caricamento ${quantoFa(giorniDa)}; pacchi fino al ${it(cop.a)}, rotte fino al ${rotteRange._max.data ? it(rotteRange._max.data) : "—"}`}>
        <p className="mb-2 text-sm text-ink-muted">Gli ultimi caricamenti e fino a che giorno arrivano.<Guida cosa="Quando sono stati caricati i dati del portale e fino a che giorno arrivano." da="Il giro del portale di ogni giorno (Amazon → Dati Amazon)." come="Il portale tiene i pacchi per driver circa 53 settimane e le rotte circa 92 giorni: ogni caricamento aggiunge e aggiorna, non cancella mai." perche="Se passano più di 60 giorni tra due giri le rotte più vecchie spariscono dal portale e non si recuperano più." /></p>
        <p className="text-sm">Pacchi dal {it(cop.da)} al {it(cop.a)}. Rotte dal {rotteRange._min.data ? it(rotteRange._min.data) : "—"} al {rotteRange._max.data ? it(rotteRange._max.data) : "—"} ({int(rotteRange._count._all)}). Ultimo caricamento: {ultimo ? `${ultimo.creatoIl.toLocaleDateString("it-IT", { timeZone: "Europe/Rome" })} (${quantoFa(giorniDa)})` : "mai"}.</p>
        <p className="mt-1 text-sm text-ink-muted">Il giro di ogni giorno rilegge da solo i giorni recenti: DNR e resi si assestano in circa due settimane. Oltre 60 giorni senza un giro si perdono rotte.</p>
        {imp.length > 0 && (
          <div className="overflow-x-auto">
          <table className="table-base mt-3 text-sm">
            <thead><tr><ThSpiegato cosa="Quando è stato fatto il giro (o caricato il file)." come="—" da="Il giro del portale.">Caricato il</ThSpiegato><ThSpiegato cosa="I giorni letti in quel giro." come="—" da="Il giro del portale.">Periodo</ThSpiegato><ThSpiegato className="text-right" cosa="Righe che il sito non aveva." come="Station, driver e rotte insieme." da="Il giro del portale.">Righe nuove</ThSpiegato><ThSpiegato className="text-right" cosa="Righe già presenti con numeri cambiati (DNR e resi si assestano)." come="Vince il caricamento più recente." da="Il giro del portale.">Aggiornate</ThSpiegato><ThSpiegato className="text-right" cosa="Righe già presenti e uguali." come="Non si toccano." da="Il giro del portale.">Invariate</ThSpiegato></tr></thead>
            <tbody>{imp.map((i) => <tr key={i.creatoIl.toISOString()}><td>{i.creatoIl.toLocaleString("it-IT", { timeZone: "Europe/Rome" })}</td><td>{it(i.periodoDa)} – {it(i.periodoA)}</td><td className="text-right font-mono">{int(i.nuove)}</td><td className="text-right font-mono">{int(i.aggiornate)}</td><td className="text-right font-mono">{int(i.invariate)}</td></tr>)}</tbody>
          </table>
          </div>
        )}
      </Esplodi>

      <Esplodi titolo="Rotte in fattura e rotte del portale" riassunto="Un confronto, non un controllo: i due numeri si contano in modo diverso">
        <p className="mb-1 text-sm text-ink-muted">Conta se la differenza cambia molto da una settimana all&apos;altra.<Guida cosa="Per DS e settimana Amazon: le rotte contate dalle fatture e le rotte completate secondo il portale." da="Fatture Amazon (stessa regola di Fatturato) e portale Amazon." come="Fattura: rotte ND più rotte SD (giro A più il maggiore tra B e C), come nel Fatturato. Portale: rotte completate della Performance. I due numeri non si contano allo stesso modo (rotte brevi, cargo bike, rotte del giorno dopo): la differenza tra le due colonne non è per forza un errore." perche="Per accorgersi di una settimana in cui la differenza cambia molto rispetto alle altre: lì può esserci una rotta non pagata." /></p>
        <p className="mb-3 text-xs text-ink-muted">Fattura / portale. Le ultime settimane possono non essere ancora fatturate.</p>
        <div className="overflow-x-auto">
        <table className="table-base text-sm">
          <thead><tr><ThSpiegato cosa="La delivery station." come="DLZ3 in DLZ2, DVN5 e DVN6 in DVN1." da="Fatture e portale Amazon.">DS</ThSpiegato>{settimane.map((w) => <ThSpiegato key={w} className="text-right" cosa={`Settimana Amazon ${w.slice(5)}: rotte in fattura / rotte completate del portale.`} come="Fattura: regola di Fatturato. Portale: rotte completate della Performance. Nel costo per pacco valgono quelle della fattura." da="Fatture Amazon e portale Amazon.">{w.slice(5)}</ThSpiegato>)}</tr></thead>
          <tbody>{dsR.map((d) => <tr key={d}><td>{d}</td>{settimane.map((w) => { const r = rotte.find((x) => x.ds === d && x.settimana === w); return <td key={w} className="whitespace-nowrap text-right font-mono">{r ? `${int(r.fattura)} / ${int(r.portale)}` : "·"}</td>; })}</tr>)}</tbody>
        </table>
        </div>
      </Esplodi>
    </div>
  );
}
