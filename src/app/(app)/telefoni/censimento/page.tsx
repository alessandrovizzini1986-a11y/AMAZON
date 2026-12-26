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
import { passiCensimento } from "./sintesi";
import { db } from "@/lib/db";
import { padroniGattino } from "@/lib/telefoni/gattino";
import { NOME_STATO, VITE, energia, statoDi, tempoChe } from "@/domain/telefoni/gattino";
import { quante, sommaDi } from "@/domain/righeTotale";
import { PausaFerie, ProvaGattinoPannello } from "@/components/gattino/Prova";

export const dynamic = "force-dynamic";
export const metadata = { title: "Censimento SIM — FleetDSP" };

const num = (n: number) => n.toLocaleString("it-IT", { useGrouping: "always" });
const it = (d: string) => d.slice(0, 10).split("-").reverse().join("/");
const DA = "Il file del censimento compilato dalle station e le SIM del sito.";
const VISTE = { chiusura: "SIM senza padrone, per ora", ferme: "Ferme: da decidere", spostate: "Cambiano station", conflitti: "Le vogliono in due", doppioni: "Più SIM alla stessa persona", fuori: "Trovate ma non nel sito" } as const;

/** Un passo del censimento. `fatto` solo dove il sito lo sa davvero: per gli altri resta il numero. */
function Passo({ n, titolo, stato, fatto = false, children }: { n: number; titolo: string; stato?: React.ReactNode; fatto?: boolean; children: React.ReactNode }) {
  return (
    <li className="flex gap-3">
      <span aria-hidden className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-bold ${fatto ? "bg-ok text-white" : "border border-line bg-surface-sunken"}`}>{fatto ? "✓" : n}</span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1"><span className="text-[15px] font-semibold"><span className="sr-only">Passo {n}{fatto ? ", fatto" : ""}: </span>{titolo}</span>{stato}</div>
        <div className="mt-0.5 text-ink-muted">{children}</div>
      </div>
    </li>
  );
}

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
  const passi = passiCensimento(q);
  const daSentire = q.candidate.filter((n) => n.stato === "DA_COMPILARE").length;
  const link = (v: keyof typeof VISTE) => `/telefoni/censimento?vista=${v}#elenco`;
  // le liste lunghe si aprono a richiesta: prima le prime RIGHE
  const RIGHE = 60, tutte = p.tutte === "1";
  const taglia = <T,>(l: T[]) => (tutte ? l : l.slice(0, RIGHE));
  const lunghezza = { chiusura: q.candidate.length, ferme: q.ferme.length, spostate: q.spostate.length, conflitti: q.conflitti.length, doppioni: q.doppioni.length, fuori: q.fuoriElenco.length }[vista];
  const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "—");
  const cell = (n: NumeroValutato) => <td className="font-mono">{n.numero}{n.inWind ? "" : <span className="block text-xs text-ink-muted">non la paghiamo a Wind</span>}</td>;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader pagina="/telefoni/censimento" title="Censimento SIM" backHref="/telefoni" backLabel="Telefoni e SIM"
        subtitle={`Ogni station dice a chi è ogni SIM. Questo giro va dal ${it(q.giro.inizio)} al ${it(q.giro.scadenza)}.`} />

      <section className="space-y-3">
        <h2 className="text-[19px] font-semibold">In sintesi<Guida cosa="A che punto è il censimento e cosa ne esce." da={DA} come="Compilato = numero con l'Uso scelto. Un numero è di una station se lei dice che è suo. Si rifà ogni 6 mesi." perche="Paghiamo circa mille SIM: ognuna deve avere un padrone, oppure si chiude dopo i controlli." /></h2>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <NumeroDettaglio etichetta="SIM con una risposta" valore={`${num(tot.c)} su ${num(tot.n)}`} href="#avanzamento" tono={tot.c === tot.n && tot.n ? "ok" : undefined} sotto={`${pct(tot.c, tot.n)} · ${giorni > 0 ? giorni === 1 ? "manca un giorno" : `mancano ${giorni} giorni` : "scadenza passata"}`}
            anteprima={q.schede.map((s) => [s.scheda, `${s.compilati} su ${s.numeri}`])} guida={{ cosa: "Numeri con l'Uso compilato, su tutti quelli del file.", da: DA, come: "Conta i numeri con una risposta caricata.", perche: "Finché una scheda non è completa nessun numero si può sospendere." }} />
          <NumeroDettaglio etichetta="SIM senza padrone" valore={passi.senzaPadrone === null || passi.provvisorio ? "—" : num(passi.senzaPadrone)} href={link("chiusura")} attivo={vista === "chiusura"} tono={passi.senzaPadrone && !passi.provvisorio ? "warn" : undefined}
            anteprima={q.candidate.slice(0, 5).map((n) => [n.numero, n.fase ? FASI[n.fase] : n.stato === "DA_COMPILARE" ? "da compilare" : USI[n.uso!]])} totaleRighe={q.candidate.length}
            sotto={<>{passi.provvisorio ? <>Si saprà quando le station avranno finito. Per ora {num(q.candidate.length)}, di cui {num(daSentire)} ancora senza risposta. </> : passi.senzaPadrone === null ? "Si saprà dopo le prime risposte. " : null}<Link className="underline" href={link("ferme")}>{q.ferme.length ? `${q.ferme.length === 1 ? "Una ferma" : `${num(q.ferme.length)} ferme`} in un cassetto, da decidere` : "Nessuna ferma in un cassetto"}</Link></>} guida={{ cosa: "SIM che paghiamo e che per ora nessuna station dice sue.", da: DA, come: "SIM Wind senza risposta o con «Non trovata» / «Non è nostra» da tutti.", perche: "Sono quelle da cercare. Nessun numero si chiude per una risposta sola." }} />
          <NumeroDettaglio etichetta="Cambiano station" valore={q.spostate.length} href={link("spostate")} attivo={vista === "spostate"}
            anteprima={q.spostate.slice(0, 5).map((n) => [n.numero, `${n.station ?? "?"} → ${n.nuovaStation}`])} totaleRighe={q.spostate.length}
            sotto={<Link className="underline" href={link("conflitti")}>{q.conflitti.length ? `${q.conflitti.length === 1 ? "Una chiesta" : `${num(q.conflitti.length)} chieste`} da due station` : "Nessuna chiesta da due station"}</Link>} guida={{ cosa: "Numeri che una station dice suoi, ma sul sito sono di un'altra.", da: DA, come: "Station che ha scelto Assegnato, Rotazione o Ufficio diversa da quella del sito.", perche: "Il numero era nella station sbagliata: si corregge, non si chiude." }} />
          <NumeroDettaglio etichetta="Più SIM alla stessa persona" valore={q.doppioni.length} href={link("doppioni")} attivo={vista === "doppioni"}
            anteprima={q.doppioni.slice(0, 5).map((d) => [d[0].assegnatoA ?? "", `${d.length} SIM`])} totaleRighe={q.doppioni.length}
            sotto={`${q.fuoriElenco.length} trovate ma non nel sito`} guida={{ cosa: "Persone con più di una SIM assegnata.", da: DA, come: "Stesso nome in «Assegnato a» su più numeri con uso Assegnato.", perche: "Una SIM di troppo è un costo: va ripresa." }} />
        </div>
      </section>

      <section id="passi" className="card space-y-3 p-4 md:p-5">
        <h2 className="text-[19px] font-semibold">Il censimento, passo per passo<Guida cosa="I cinque passi del censimento, e a che punto siamo." da="Le SIM del sito e il file compilato caricato qui." come="Il file ha una scheda per station con i numeri già scritti, «Senza station», «Numeri in più» e «Avanzamento»; si scrive solo nelle celle gialle. I primi due passi il sito non li può controllare: per questo non hanno la spunta." perche="Un file solo: ogni station trova anche i suoi numeri finiti nella scheda sbagliata." /></h2>
        <ol className="space-y-3 text-sm">
          <Passo n={1} titolo="Trova chi compila in ogni station">Chiedilo a chi segue le station (gli operations). Come fare è nella lezione <Link className="text-brand underline" href="/corsi/censimento-sim/chi-compila">Primo passo: chi se ne occupa</Link>.</Passo>
          <Passo n={2} titolo="Scarica il file e mettilo su SharePoint">
            <a className="btn-primary my-1 inline-flex" href="/api/telefoni/censimento-sim">Scarica il file del censimento</a>
            <span className="block">Scaricalo una volta sola, all&apos;inizio. Condividilo solo con chi compila, con il permesso di modifica.</span>
          </Passo>
          <Passo n={3} titolo="Caricalo qui per vedere a che punto sono" stato={passi.caricatoIl ? <span className="badge-ok">ultimo caricamento: {new Date(passi.caricatoIl).toLocaleString("it-IT", { timeZone: "Europe/Rome", dateStyle: "short", timeStyle: "short" })}</span> : <span className="badge-neutral">nessun file caricato in questo giro</span>}>
            <span className="mb-2 block">Scaricalo da SharePoint, anche a metà lavoro, e trascinalo qui.</span>
            {puo ? <CaricaCensimento /> : <span className="block">Il file lo carica chi gestisce i telefoni.</span>}
          </Passo>
          <Passo n={4} fatto={passi.schede.finite} titolo="Fai completare tutte le schede" stato={<Link href="#avanzamento" className={`${passi.schede.finite ? "badge-ok" : "badge-warn"} hover:underline`}>{passi.schede.tutte ? `${passi.schede.complete} complete su ${passi.schede.tutte}` : "—"}</Link>}>
            {passi.schede.finite ? "Sono tutte compilate." : "Qui sotto vedi chi sollecitare. Finché manca una scheda nessun numero si può sospendere."}
          </Passo>
          <Passo n={5} titolo="Cerca il padrone delle SIM rimaste" stato={<Link href={link("chiusura")} className={`${passi.senzaPadrone === 0 && !passi.provvisorio ? "badge-ok" : "badge-neutral"} hover:underline`}>{passi.senzaPadrone === null ? "—" : passi.provvisorio ? "non ancora" : `${num(passi.senzaPadrone)} SIM senza padrone`}</Link>}>
            {passi.senzaPadrone === null ? "Si vede dopo il primo file caricato." : passi.provvisorio ? `Per ora ${q.candidate.length === 1 ? "è una" : `sono ${num(q.candidate.length)}`}: il numero scende man mano che le station finiscono le loro schede.` : "Prima l'elenco a tutti, poi la prova: i passi sono accanto a ogni numero."}
          </Passo>
        </ol>
        <p className="text-xs text-ink-muted">Tutto il lavoro spiegato con calma è nel corso <Link className="text-brand underline" href="/corsi/censimento-sim/a-cosa-serve">Censimento delle SIM</Link>.</p>
      </section>

      <section id="avanzamento" className="space-y-3">
        <h2 className="text-[19px] font-semibold">A che punto è ogni station<Guida cosa="Quanti numeri ha compilato ogni station." da={DA} come="«Senza station» sono i numeri che il sito non sa di chi sono." perche="Per sapere chi sollecitare." /></h2>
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
            {q.schede.length > 0 && (() => { const n = sommaDi(q.schede, (s) => s.numeri), c = sommaDi(q.schede, (s) => s.compilati); return <tfoot><tr className="font-semibold"><td>Totale</td><td className="text-right font-mono">{n}</td><td className="text-right font-mono">{c}</td><td className="text-right font-mono">{n - c}</td><td className="text-right font-mono">{pct(c, n)}</td></tr></tfoot>; })()}
          </table>
        </div>
      </section>

      <section id="elenco" className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="mr-auto text-[19px] font-semibold">{VISTE[vista]}<Guida cosa="L'elenco del numero scelto." da={DA} come={`Per chiudere una SIM: elenco a tutti, poi una prova (chiamata o SMS), poi la sospensione, e la cessazione dopo ${GIORNI_SOSPENSIONE} giorni senza reclami. Gli ultimi due passi li fa solo il titolare, con tutte le schede compilate.`} perche="Nessun numero si chiude per errore: ogni passo resta scritto con chi l'ha fatto e quando." /></h2>
          {(Object.keys(VISTE) as (keyof typeof VISTE)[]).map((v) => <Link key={v} href={link(v)} className={`inline-flex h-10 items-center rounded-full border px-3 text-sm font-semibold ${v === vista ? "border-brand bg-brand-light text-brand" : "border-line hover:border-brand"}`}>{VISTE[v]}</Link>)}
        </div>
        <div className="card overflow-x-auto">
          {vista === "chiusura" && q.risposte === 0 ? <p className="p-4 text-sm text-ink-muted">Ancora nessun file del censimento: queste SIM si vedono dopo il primo.</p> : vista === "chiusura" && (q.candidate.length === 0 ? <p className="p-4 text-sm text-ink-muted">{q.tutteComplete ? `✓ Nessuna SIM senza padrone.${q.ferme.length ? ` Restano da decidere le ferme: ${q.ferme.length}.` : ""}` : "Per ora nessuna, ma mancano ancora delle schede."}</p> : (
            <table className="table-base">
              <thead><tr>
                <ThSpiegato cosa="Il numero." da="le SIM del sito">Numero</ThSpiegato>
                <ThSpiegato cosa="Station del sito." da="le SIM del sito">Station</ThSpiegato>
                <ThSpiegato cosa="Cosa hanno risposto le station." da="il file caricato">Risposta</ThSpiegato>
                <ThSpiegato cosa="Ultimo passo fatto, con data e nota." da="questa pagina">Passo</ThSpiegato>
                <ThSpiegato cosa="I passi che si possono fare adesso." come="Elenco a tutti → prova → sospensione → cessazione." da="regola del censimento">Prossimo passo</ThSpiegato>
              </tr></thead>
              <tbody>{taglia(q.candidate).map((n) => (
                <tr key={n.numero}>{cell(n)}<td>{n.station ?? "—"}</td><td>{n.uso ? USI[n.uso] : <span className="text-warn">da compilare</span>}</td>
                  <td className="text-sm">{n.fase ? <>{FASI[n.fase]}<span className="block text-xs text-ink-muted">{n.faseIl ? it(n.faseIl) : ""}{n.faseNota ? ` · ${n.faseNota}` : ""}{n.fase === "SOSPESA" ? ` · si può chiudere tra ${giorniAllaCessazione(n.faseIl, oggi)} giorni` : ""}</span></> : "—"}</td>
                  <td>{puo && <PassiChiusura numero={n.numero} fasi={fasiPossibili(n, { tutteComplete: q.tutteComplete, oggi, titolare: !!user.superAdmin })} />}</td></tr>
              ))}</tbody><tfoot><tr className="font-semibold"><td>Totale</td><td>{quante(q.candidate.length, "numero", "numeri")}</td><td></td><td></td><td></td></tr></tfoot>
            </table>))}
          {vista === "ferme" && (q.ferme.length === 0 ? <p className="p-4 text-sm text-ink-muted">Nessuna SIM ferma, nelle risposte arrivate finora.</p> : (
            <table className="table-base">
              <thead><tr><th>Numero</th><th>Station</th><th>Dove / a chi</th><th>Passo</th><th>Decisione</th></tr></thead>
              <tbody>{taglia(q.ferme).map((n) => (
                <tr key={n.numero}>{cell(n)}<td>{n.nuovaStation ?? n.station ?? "—"}</td><td className="text-sm">{n.assegnatoA ?? ""}</td>
                  <td className="text-sm">{n.fase ? <>{FASI[n.fase]}<span className="block text-xs text-ink-muted">{n.faseIl ? it(n.faseIl) : ""}{n.faseNota ? ` · ${n.faseNota}` : ""}{n.fase === "SOSPESA" ? ` · si può chiudere tra ${giorniAllaCessazione(n.faseIl, oggi)} giorni` : ""}</span></> : "—"}</td>
                  <td>{puo && <PassiChiusura numero={n.numero} fasi={fasiPossibili(n, { tutteComplete: q.tutteComplete, oggi, titolare: !!user.superAdmin })} />}</td></tr>
              ))}</tbody><tfoot><tr className="font-semibold"><td>Totale</td><td>{quante(q.ferme.length, "numero", "numeri")}</td><td></td><td></td><td></td></tr></tfoot>
            </table>))}
          {vista === "spostate" && <table className="table-base"><thead><tr><th>Numero</th><th>Sul sito è di</th><th>Dice che è sua</th><th>Uso</th><th>Assegnato a</th><th>Altre station</th></tr></thead><tbody>{taglia(q.spostate).map((n) => <tr key={n.numero}>{cell(n)}<td>{n.station ?? "—"}</td><td className="font-semibold">{n.nuovaStation}</td><td>{n.uso ? USI[n.uso] : "—"}</td><td>{n.assegnatoA ?? "—"}</td><td className="text-danger">{n.conflitto ?? ""}</td></tr>)}</tbody><tfoot><tr className="font-semibold"><td>Totale</td><td>{quante(q.spostate.length, "numero", "numeri")}</td><td></td><td></td><td></td><td></td></tr></tfoot></table>}
          {vista === "conflitti" && <table className="table-base"><thead><tr><th>Numero</th><th>Dice che è sua</th><th>E anche</th><th>Assegnato a</th></tr></thead><tbody>{taglia(q.conflitti).map((n) => <tr key={n.numero}>{cell(n)}<td>{n.nuovaStation ?? n.station}</td><td className="text-danger">{n.conflitto}</td><td>{n.assegnatoA ?? "—"}</td></tr>)}</tbody><tfoot><tr className="font-semibold"><td>Totale</td><td>{quante(q.conflitti.length, "numero", "numeri")}</td><td></td><td></td></tr></tfoot></table>}
          {vista === "doppioni" && <table className="table-base"><thead><tr><th>Persona</th><th>SIM</th><th>Numeri</th></tr></thead><tbody>{taglia(q.doppioni).map((d) => <tr key={d[0].numero}><td>{d[0].assegnatoA}</td><td className="font-mono">{d.length}</td><td className="font-mono text-sm">{d.map((n) => `${n.numero} (${n.nuovaStation ?? n.station})`).join(", ")}</td></tr>)}</tbody><tfoot><tr className="font-semibold"><td>Totale</td><td className="font-mono">{sommaDi(q.doppioni, (d) => d.length)}</td><td>{quante(q.doppioni.length, "persona", "persone")}</td></tr></tfoot></table>}
          {vista === "fuori" && <table className="table-base"><thead><tr><th>Numero</th><th>Station</th><th>Uso</th><th>Assegnato a</th><th>Note</th></tr></thead><tbody>{taglia(q.fuoriElenco).map((r) => <tr key={r.numero}><td className="font-mono">{r.numero}</td><td>{r.station ?? "—"}</td><td>{r.uso ? USI[r.uso] : "—"}</td><td>{r.assegnatoA ?? "—"}</td><td>{r.note ?? ""}</td></tr>)}</tbody><tfoot><tr className="font-semibold"><td>Totale</td><td>{quante(q.fuoriElenco.length, "numero", "numeri")}</td><td></td><td></td><td></td></tr></tfoot></table>}
        </div>
        {!tutte && lunghezza > RIGHE && <Link className="text-sm text-brand underline" href={`/telefoni/censimento?vista=${vista}&tutte=1#elenco`}>Mostra tutte le {lunghezza} righe</Link>}
      </section>

      <SezioneGattino user={user} giro={q.giro.inizio} />
    </div>
  );
}

/**
 * Il gattino del censimento (src/domain/telefoni/gattino.ts): la targhetta se se n'è andato e, per il super admin, lo
 * stato del gattino di chi coordina (sola lettura) e il pannello di prova sul suo gattino di prova.
 */
async function SezioneGattino({ user, giro }: { user: { id: string; superAdmin?: boolean }; giro: string }) {
  const padroni = await padroniGattino();
  if (!user.superAdmin && !padroni.includes(user.id)) return null;
  const righe = await db.gattinoCensimento.findMany({ where: user.superAdmin ? {} : { userId: user.id } }).catch(() => []);
  const ora = new Date();
  const veri = righe.filter((r) => !r.prova);
  const andati = veri.filter((r) => r.giro === giro && statoDi(r, ora) === "ADDIO");
  const persone = user.superAdmin && veri.length ? new Map((await db.user.findMany({ where: { id: { in: veri.map((r) => r.userId) } }, select: { id: true, firstName: true, lastName: true } })).map((u) => [u.id, `${u.firstName} ${u.lastName}`.trim()])) : new Map<string, string>();
  if (!user.superAdmin && !andati.length) return null;
  return (
    <section className="space-y-3">
      <h2 className="text-[17px] font-semibold">Il gattino del censimento<Guida cosa="Il gattino che accompagna chi coordina il censimento: consegna l'incarico, spiega le regole e mangia quando il censimento va avanti." da="i caricamenti del file e i passi sui numeri in questa pagina" come="7 giorni di energia dall'ultimo aggiornamento vero (file con novità o passo su un numero; lo stesso file ricaricato non conta). Il primo timer parte il 16 del mese del giro. Sopra 3 giorni felice, poi affamato, ultime 24 ore critico, poi muore. Si rianima 2 volte per giro (24 ore); alla terza morte se ne va. Il timer si ferma nei festivi (25 e 26/12, 1 e 6/1) e con la pausa ferie. Avviso in campanella e sul telefono sotto il 25% di energia. Censimento completo (nessun conflitto) da vivo = adottato subito. Il 15/01 e il 15/07 sono il termine massimo." perche="Per non far passare settimane senza aggiornare il censimento." /></h2>
      {andati.map((r) => <p key={r.userId} className="rounded-control border border-line bg-surface-sunken px-3 py-2 text-sm">🕊️ <b>{r.nome ?? "Il gattino"}</b> ci ha lasciato perché le SIM non sono state aggiornate in tempo.</p>)}
      {user.superAdmin && (
        <>
          {veri.length === 0 ? <p className="text-sm text-ink-muted">Nessun gattino ancora: nasce all&apos;inizio del giro ({giro.split("-").reverse().join("/")}) per chi coordina il censimento.</p> : (
            <div className="card overflow-x-auto p-0">
              <table className="table-base">
                <thead><tr><ThSpiegato cosa="Chi ha il gattino." da="Configurazione, chi segue il censimento">Persona</ThSpiegato><ThSpiegato cosa="Il nome scelto." da="lo sceglie la persona la prima volta">Nome</ThSpiegato><ThSpiegato cosa="Come sta adesso." come="Dai giorni passati dall'ultimo file con novità.">Stato</ThSpiegato><ThSpiegato cosa="Quanto manca prima che muoia di fame, e l'energia che ha." come="7 giorni dall'ultimo aggiornamento (24 ore dopo una rianimazione), senza festivi e pausa ferie.">Prossimo pasto entro</ThSpiegato><ThSpiegato cosa="Rianimazioni rimaste in questo giro." come={`${VITE} per giro.`}>Vite</ThSpiegato><ThSpiegato cosa="File con novità caricati e aggiornamenti delle station in questo giro." da="i caricamenti in questa pagina">Pasti</ThSpiegato></tr></thead>
                <tbody>{veri.map((r) => { const s = statoDi(r, ora); return (
                  <tr key={r.userId}><td data-label="Persona">{persone.get(r.userId) ?? "—"}</td><td data-label="Nome">{r.nome ?? "—"}</td><td data-label="Stato">{NOME_STATO[s]}</td>
                    <td data-label="Prossimo pasto entro">{s === "FELICE" || s === "AFFAMATO" || s === "CRITICO" ? `${tempoChe(r.scadenza.valueOf() - ora.valueOf())} · ${Math.round(energia(r, ora) * 100)}%` : s === "PAUSA" ? "timer fermo" : "—"}</td>
                    <td data-label="Vite">{VITE - r.rianimazioni}/{VITE}</td><td data-label="Pasti">{r.pasti} · {r.aggiornamenti} aggiornamenti</td></tr>); })}</tbody>
              </table>
            </div>
          )}
          <div className="card space-y-2 p-4">
            <h3 className="text-sm font-semibold">Pausa ferie<Guida cosa="Ferma il timer di tutti i gattini finché non la spegni." da="questo interruttore" come="Il tempo in pausa non conta nei 7 giorni. I festivi fissi (25 e 26 dicembre, 1 e 6 gennaio) si fermano da soli." perche="Se l'ufficio è chiuso il gattino non deve morire di fame." /></h3>
            <PausaFerie accesa={righe.some((r) => !!r.pausaDal)} />
          </div>
          <div className="card space-y-2 p-4">
            <h3 className="text-sm font-semibold">Prova il gattino<Guida cosa="Un gattino di prova solo tuo, per vedere tutte le fasi prima che parta il giro." da="questo pannello" come="Avanzare di N giorni sposta indietro l'ultimo pasto. Il gattino di chi coordina il censimento non cambia." perche="Per provare fame, morte, rianimazione e adozione senza aspettare settimane." /></h3>
            <ProvaGattinoPannello ha={righe.some((r) => r.prova && r.userId === user.id)} />
          </div>
        </>
      )}
    </section>
  );
}
