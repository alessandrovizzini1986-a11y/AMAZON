import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { Guida } from "@/components/Guida";
import { PageHeader } from "@/components/ui";
import { NumeroDettaglio } from "@/components/NumeroDettaglio";
import { ThSpiegato } from "@/components/ThSpiegato";
import { quadroCensimento } from "@/lib/telefoni/censimentoSim";
import { FASI, GIORNI_SOSPENSIONE, USI, fasiPossibili, giorniAllaCessazione, type NumeroValutato } from "@/domain/telefoni/censimentoSim";
import { CaricaCensimento, PassiChiusura } from "./CensimentoClient";

export const dynamic = "force-dynamic";
export const metadata = { title: "Censimento SIM — FleetDSP" };

const it = (d: string) => d.slice(0, 10).split("-").reverse().join("/");
const DA = "il file unico del censimento compilato dalle station (caricato qui) e le SIM del sito (file Wind e file delle station)";
const VISTE = { chiusura: "Candidate alla chiusura", ferme: "Ferme: da decidere", spostate: "Cambiano station", conflitti: "Conflitti", doppioni: "Più SIM alla stessa persona", fuori: "Trovate ma non nel sito" } as const;

export default async function CensimentoPage({ searchParams }: { searchParams: Promise<{ vista?: string; tutte?: string }> }) {
  const user = await requireUser();
  if (!can(user, "telefoni.view")) redirect("/");
  const p = await searchParams;
  const vista = (p.vista && p.vista in VISTE ? p.vista : "chiusura") as keyof typeof VISTE;
  const q = await quadroCensimento();
  const oggi = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" });
  const puo = can(user, "telefoni.manage");
  const tot = q.schede.reduce((a, s) => ({ n: a.n + s.numeri, c: a.c + s.compilati }), { n: 0, c: 0 });
  const giorni = Math.ceil((Date.parse(q.giro.scadenza + "T23:59:59Z") - Date.now()) / 864e5);
  const link = (v: keyof typeof VISTE) => `/telefoni/censimento?vista=${v}#elenco`;
  // le liste lunghe si aprono a richiesta: prima le prime RIGHE
  const RIGHE = 60, tutte = p.tutte === "1";
  const taglia = <T,>(l: T[]) => (tutte ? l : l.slice(0, RIGHE));
  const lunghezza = { chiusura: q.candidate.length, ferme: q.ferme.length, spostate: q.spostate.length, conflitti: q.conflitti.length, doppioni: q.doppioni.length, fuori: q.fuoriElenco.length }[vista];
  const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "—");
  const cell = (n: NumeroValutato) => <td className="font-mono">{n.numero}{n.inWind ? "" : <span className="block text-xs text-ink-muted">non in Wind</span>}</td>;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="Mezzi · Telefoni e SIM" title="Censimento SIM" backHref="/telefoni" backLabel="Telefoni e SIM"
        subtitle={`Le station dicono, numero per numero, a chi è ogni SIM. Questo giro: dal ${it(q.giro.inizio)} al ${it(q.giro.scadenza)}; si rifà ogni 6 mesi (prossimo: ${it(q.giro.prossimo)}). Nessun numero si chiude per una risposta sola.`} />

      <section className="space-y-3">
        <h2 className="text-[19px] font-semibold">In sintesi<Guida cosa="A che punto è il censimento e cosa ne esce." da={DA} come="Compilato = numero con l'Uso scelto. Un numero è di una station se lei lo rivendica (Assegnato, Rotazione o Ufficio), anche dalla scheda «Numeri in più». Candidata alla chiusura = SIM che paghiamo (Wind) e che nessuno rivendica." perche="Paghiamo circa mille SIM: ognuna deve avere un padrone, oppure si chiude dopo i controlli." /></h2>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <NumeroDettaglio etichetta="Compilati" valore={`${tot.c} su ${tot.n}`} href="#avanzamento" tono={tot.c === tot.n && tot.n ? "ok" : undefined} sotto={`${pct(tot.c, tot.n)} · ${giorni > 0 ? `mancano ${giorni} giorni` : "scadenza passata"}`}
            anteprima={q.schede.map((s) => [s.scheda, `${s.compilati}/${s.numeri}`])} guida={{ cosa: "Numeri con l'Uso compilato, su tutti quelli del file.", da: DA, come: "Conta i numeri con una risposta caricata.", perche: "Finché una scheda non è completa nessun numero si può sospendere." }} />
          <NumeroDettaglio etichetta="Candidate alla chiusura" valore={q.candidate.length} href={link("chiusura")} attivo={vista === "chiusura"} tono={q.candidate.length ? "warn" : undefined}
            anteprima={q.candidate.slice(0, 5).map((n) => [n.numero, n.fase ? FASI[n.fase] : n.stato === "DA_COMPILARE" ? "da compilare" : USI[n.uso!]])} totaleRighe={q.candidate.length}
            sotto={<>{q.tutteComplete ? "tutte le schede compilate" : "provvisorio: schede ancora da compilare"} · <Link className="underline" href={link("ferme")}>{q.ferme.length} ferme da decidere</Link></>} guida={{ cosa: "SIM che paghiamo e che nessuna station rivendica (per ora).", da: DA, come: "SIM Wind senza risposta o con «Non trovata» / «Non è nostra» da tutti.", perche: "Sono quelle da cercare con l'elenco a tutti e con la prova, prima di pensare a sospenderle." }} />
          <NumeroDettaglio etichetta="Cambiano station" valore={q.spostate.length} href={link("spostate")} attivo={vista === "spostate"}
            anteprima={q.spostate.slice(0, 5).map((n) => [n.numero, `${n.station ?? "?"} → ${n.nuovaStation}`])} totaleRighe={q.spostate.length}
            sotto={`${q.conflitti.length} conflitti`} guida={{ cosa: "Numeri rivendicati da una station diversa da quella del sito.", da: DA, come: "Station che ha scelto Assegnato, Rotazione o Ufficio ≠ station del sito.", perche: "È proprio il caso del numero finito nella station sbagliata: si corregge, non si chiude." }} />
          <NumeroDettaglio etichetta="Più SIM alla stessa persona" valore={q.doppioni.length} href={link("doppioni")} attivo={vista === "doppioni"}
            anteprima={q.doppioni.slice(0, 5).map((d) => [d[0].assegnatoA ?? "", `${d.length} SIM`])} totaleRighe={q.doppioni.length}
            sotto={`${q.fuoriElenco.length} trovate ma non nel sito`} guida={{ cosa: "Persone con più di una SIM assegnata.", da: DA, come: "Stesso nome in «Assegnato a» su più numeri con uso Assegnato.", perche: "Una SIM di troppo è un costo: va ripresa." }} />
        </div>
      </section>

      <section id="avanzamento" className="space-y-3">
        <h2 className="text-[19px] font-semibold">Avanzamento per scheda<Guida cosa="Quanti numeri ha compilato ogni station." da={DA} come="Numeri della scheda con l'Uso scelto ÷ numeri della scheda. «Senza station» = numeri che il sito non attribuisce a nessuna station." perche="Per sapere chi sollecitare." /></h2>
        <div className="card overflow-x-auto">
          <table className="table-base">
            <thead><tr>
              <ThSpiegato cosa="La scheda del file (una per station)." da="il file del censimento">Scheda</ThSpiegato>
              <ThSpiegato className="text-right" cosa="Numeri scritti nella scheda." da="le SIM del sito">Numeri</ThSpiegato>
              <ThSpiegato className="text-right" cosa="Numeri con l'Uso scelto." da="il file caricato">Compilati</ThSpiegato>
              <ThSpiegato className="text-right" cosa="Numeri ancora vuoti." come="Numeri − compilati." da="calcolo">Mancano</ThSpiegato>
              <ThSpiegato className="text-right" cosa="Quanto manca alla fine." come="Compilati ÷ numeri." da="calcolo">%</ThSpiegato>
            </tr></thead>
            <tbody>{q.schede.map((s) => <tr key={s.scheda}><td className="font-semibold">{s.scheda}</td><td className="text-right font-mono">{s.numeri}</td><td className="text-right font-mono">{s.compilati}</td><td className={`text-right font-mono ${s.numeri - s.compilati ? "text-warn" : "text-ok"}`}>{s.numeri - s.compilati}</td><td className="text-right font-mono">{pct(s.compilati, s.numeri)}</td></tr>)}</tbody>
          </table>
        </div>
      </section>

      <section className="card space-y-3 p-4">
        <h2 className="text-[17px] font-semibold">Il file<Guida cosa="Il file unico da mettere su SharePoint e da ricaricare qui." da="le SIM del sito, al momento in cui lo scarichi" come="Una scheda per station con i numeri già scritti, «Senza station», «Numeri in più» e «Avanzamento». Si scrive solo nelle celle gialle." perche="Un file solo: ogni station trova anche i suoi numeri finiti nella scheda sbagliata." /></h2>
        <p className="text-sm">1. <a className="btn-primary inline-flex" href="/api/telefoni/censimento-sim">Scarica il file del censimento</a> <span className="text-ink-muted">(sempre con i numeri di oggi; scaricalo una volta sola, all&apos;inizio)</span></p>
        <p className="text-sm">2. Mettilo su SharePoint e condividilo solo con le persone indicate, con il permesso di modifica. 3. Quando vuoi vedere a che punto sono, scaricalo da SharePoint e trascinalo qui sotto.</p>
        {puo ? <CaricaCensimento /> : <p className="text-sm text-ink-muted">Per caricare il file serve il permesso di gestire i telefoni.</p>}
        <p className="text-xs text-ink-muted">{q.ultimo ? `Ultimo caricamento: ${new Date(q.ultimo).toLocaleString("it-IT", { timeZone: "Europe/Rome" })}` : "Nessun file caricato."} Il passo per passo è nel corso <Link className="text-brand underline" href="/corsi/censimento-sim/a-cosa-serve">Censimento delle SIM</Link>.</p>
      </section>

      <section id="elenco" className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="mr-auto text-[19px] font-semibold">{VISTE[vista]}<Guida cosa="L'elenco dietro il numero scelto." da={DA} come={`Chiusura: elenco a tutti → prova (chiamata o SMS) → sospensione (solo il titolare, solo con tutte le schede compilate) → cessazione dopo ${GIORNI_SOSPENSIONE} giorni di sospensione senza reclami (solo il titolare).`} perche="Nessun numero si chiude per errore: ogni passo resta scritto con chi l'ha fatto e quando." /></h2>
          {(Object.keys(VISTE) as (keyof typeof VISTE)[]).map((v) => <Link key={v} href={link(v)} className={`inline-flex h-9 items-center rounded-full border px-3 text-sm font-semibold ${v === vista ? "border-brand bg-brand text-white" : "border-line hover:border-brand"}`}>{VISTE[v]}</Link>)}
        </div>
        <div className="card overflow-x-auto">
          {vista === "chiusura" && q.risposte === 0 ? <p className="p-4 text-sm text-ink-muted">Ancora nessun file caricato: le candidate alla chiusura si vedono dopo il primo caricamento (oggi sarebbero tutte le SIM Wind).</p> : vista === "chiusura" && (q.candidate.length === 0 ? <p className="p-4 text-sm text-ink-muted">Nessuna SIM candidata alla chiusura.</p> : (
            <table className="table-base">
              <thead><tr>
                <ThSpiegato cosa="Il numero (in grigio se non è nel file Wind)." da="le SIM del sito">Numero</ThSpiegato>
                <ThSpiegato cosa="Station del sito." da="le SIM del sito">Station</ThSpiegato>
                <ThSpiegato cosa="Cosa hanno risposto le station." da="il file caricato">Risposta</ThSpiegato>
                <ThSpiegato cosa="Ultimo passo fatto, con data e nota." da="questa pagina">Passo</ThSpiegato>
                <ThSpiegato cosa="I passi che si possono fare adesso." come="Elenco a tutti → prova → sospensione → cessazione." da="regola del censimento">Prossimo passo</ThSpiegato>
              </tr></thead>
              <tbody>{taglia(q.candidate).map((n) => (
                <tr key={n.numero}>{cell(n)}<td>{n.station ?? "—"}</td><td>{n.uso ? USI[n.uso] : <span className="text-warn">da compilare</span>}</td>
                  <td className="text-sm">{n.fase ? <>{FASI[n.fase]}<span className="block text-xs text-ink-muted">{n.faseIl ? it(n.faseIl) : ""}{n.faseNota ? ` · ${n.faseNota}` : ""}{n.fase === "SOSPESA" ? ` · cessabile tra ${giorniAllaCessazione(n.faseIl, oggi)} giorni` : ""}</span></> : "—"}</td>
                  <td>{puo && <PassiChiusura numero={n.numero} fasi={fasiPossibili(n, { tutteComplete: q.tutteComplete, oggi, titolare: !!user.superAdmin })} />}</td></tr>
              ))}</tbody>
            </table>))}
          {vista === "ferme" && (q.ferme.length === 0 ? <p className="p-4 text-sm text-ink-muted">Nessuna SIM ferma.</p> : (
            <table className="table-base">
              <thead><tr><th>Numero</th><th>Station</th><th>Dove / a chi</th><th>Passo</th><th>Decisione</th></tr></thead>
              <tbody>{taglia(q.ferme).map((n) => (
                <tr key={n.numero}>{cell(n)}<td>{n.nuovaStation ?? n.station ?? "—"}</td><td className="text-sm">{n.assegnatoA ?? ""}</td>
                  <td className="text-sm">{n.fase ? <>{FASI[n.fase]}<span className="block text-xs text-ink-muted">{n.faseIl ? it(n.faseIl) : ""}{n.faseNota ? ` · ${n.faseNota}` : ""}{n.fase === "SOSPESA" ? ` · cessabile tra ${giorniAllaCessazione(n.faseIl, oggi)} giorni` : ""}</span></> : "—"}</td>
                  <td>{puo && <PassiChiusura numero={n.numero} fasi={fasiPossibili(n, { tutteComplete: q.tutteComplete, oggi, titolare: !!user.superAdmin })} />}</td></tr>
              ))}</tbody>
            </table>))}
          {vista === "spostate" && <table className="table-base"><thead><tr><th>Numero</th><th>Station del sito</th><th>Rivendicata da</th><th>Uso</th><th>Assegnato a</th><th>Altre station</th></tr></thead><tbody>{taglia(q.spostate).map((n) => <tr key={n.numero}>{cell(n)}<td>{n.station ?? "—"}</td><td className="font-semibold">{n.nuovaStation}</td><td>{n.uso ? USI[n.uso] : "—"}</td><td>{n.assegnatoA ?? "—"}</td><td className="text-danger">{n.conflitto ?? ""}</td></tr>)}</tbody></table>}
          {vista === "conflitti" && <table className="table-base"><thead><tr><th>Numero</th><th>Rivendicata da</th><th>Anche da</th><th>Assegnato a</th></tr></thead><tbody>{taglia(q.conflitti).map((n) => <tr key={n.numero}>{cell(n)}<td>{n.nuovaStation ?? n.station}</td><td className="text-danger">{n.conflitto}</td><td>{n.assegnatoA ?? "—"}</td></tr>)}</tbody></table>}
          {vista === "doppioni" && <table className="table-base"><thead><tr><th>Persona</th><th>SIM</th><th>Numeri</th></tr></thead><tbody>{taglia(q.doppioni).map((d) => <tr key={d[0].numero}><td>{d[0].assegnatoA}</td><td className="font-mono">{d.length}</td><td className="font-mono text-sm">{d.map((n) => `${n.numero} (${n.nuovaStation ?? n.station})`).join(", ")}</td></tr>)}</tbody></table>}
          {vista === "fuori" && <table className="table-base"><thead><tr><th>Numero</th><th>Station</th><th>Uso</th><th>Assegnato a</th><th>Note</th></tr></thead><tbody>{taglia(q.fuoriElenco).map((r) => <tr key={r.numero}><td className="font-mono">{r.numero}</td><td>{r.station ?? "—"}</td><td>{r.uso ? USI[r.uso] : "—"}</td><td>{r.assegnatoA ?? "—"}</td><td>{r.note ?? ""}</td></tr>)}</tbody></table>}
        </div>
        {!tutte && lunghezza > RIGHE && <Link className="text-sm text-brand underline" href={`/telefoni/censimento?vista=${vista}&tutte=1#elenco`}>Mostra tutte le {lunghezza} righe</Link>}
      </section>
    </div>
  );
}
