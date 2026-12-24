import Link from "next/link";
import { FiltroDs, dsScelta } from "@/components/FiltroDs";
import { Guida } from "@/components/Guida";
import { can } from "@/lib/rbac";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import { numeroSettimana, addGiorni } from "@/domain/forecast/settimane";
import { utenteCon } from "../dati";
import { calcolaForecast } from "./dati";
import { versioniForecast } from "@/lib/forecastVersioni";
import { eliminaRegolaMappa, salvaRegolaMappa } from "./actions";
import { ExportForecast, ForecastUpload } from "./ForecastClient";
import { GraficoSettimane } from "./Grafico";
import { StimaDelMese } from "./StimaDelMese";
import { Aiuto } from "@/components/Aiuto";
import { oggiRoma, puoGiro } from "@/lib/portale-sync/server";
import { Esplodi } from "@/components/Esplodi";
import { BarreClassifica } from "@/components/panoramica/Grafici";
import { forecastLettiNonSalvati, indirizzoRiprendi } from "@/lib/forecast/nonSalvati";

export const dynamic = "force-dynamic";
export const metadata = { title: "Forecast ricavi Amazon — FleetDSP" };

const eur = (x: number | null | undefined) => (x === null || x === undefined ? "—" : x.toLocaleString("it-IT", { minimumFractionDigits: 0, maximumFractionDigits: 0 }));
const pct = (x: number) => `${x > 0 ? "+" : ""}${x.toLocaleString("it-IT", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;
const gg = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

/** Le schede: [indirizzo, nome, cosa c'è]. Ognuna legge e calcola solo quello che mostra. */
const SCHEDE = [
  ["previsione", "Previsione", "quanto entrerà nel mese e nelle prossime settimane"],
  ["confronto", "Previsto e fatturato", "grafico e backtest: quanto ci ha preso la previsione"],
  ["tariffe", "Come si calcola", "i numeri e le regole su cui si basa la previsione"],
  ["file", "File caricati", "i forecast caricati sul sito"],
] as const;
/** Righe mostrate subito nelle tabelle lunghe: il resto con "Mostra tutte". */
const SETTIMANE_SUBITO = 4, FILE_SUBITO = 15;

export default async function ForecastPage({ searchParams }: { searchParams: Promise<{ n?: string; oggi?: string; scheda?: string; tutte?: string; ds?: string }> }) {
  const user = await utenteCon("forecast.view");
  const p = await searchParams;
  const n = Math.min(12, Math.max(1, Number(p.n) || 5));
  const oggi = p.oggi && /^\d{4}-\d{2}-\d{2}$/.test(p.oggi) ? p.oggi : new Date().toISOString().slice(0, 10);
  // una scheda per indirizzo: la pagina intera era lunga 33 schermate e rifaceva il backtest a ogni apertura
  const scheda = SCHEDE.some(([id]) => id === p.scheda) ? p.scheda! : "previsione";
  const serve = (...ids: string[]) => ids.includes(scheda);
  const tutte = p.tutte === "1";
  const puoImport = can(user, "forecast.import");
  const versP = serve("file") ? versioniForecast() : null;
  // incentivi Peak non ancora pagati (riga a parte: quelli pagati sono già nel fatturato), per chi apre la pagina degli incentivi
  const peak = scheda === "previsione" && (await puoGiro(user)) ? await import("@/lib/incentivi/peak").then((m) => m.incentiviPeak(oggiRoma())).catch(() => null) : null;
  const [d, files, regole, vers, nm, nonSalvati] = await Promise.all([
    serve("file") ? null : calcolaForecast(n, oggi, { conBacktest: serve("confronto"), conAffidabilita: scheda === "previsione" || scheda === "confronto" }),
    serve("file") ? db.forecastFile.findMany({ orderBy: { caricatoIl: "desc" }, select: { id: true, nome: true, linea: true, caricatoIl: true, _count: { select: { righe: true } } } }) : [],
    serve("tariffe") || (puoImport && serve("previsione", "file")) ? db.forecastClasseMap.findMany({ orderBy: [{ serviceType: "asc" }, { cycle: "asc" }, { station: "asc" }] }) : [],
    versP ?? [],
    serve("file") ? db.forecastRoute.groupBy({ by: ["fileId"], where: { classe: "NON_MAPPATO" }, _count: { _all: true } }) : [],
    // file trascinati e rimasti all'anteprima: senza questo avviso sembrano caricati (richiesta #8 del sito, 18/12/2026)
    puoImport ? forecastLettiNonSalvati().catch(() => []) : [],
  ]);
  const quando = (iso: string) => new Date(iso).toLocaleString("it-IT", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Rome" }).replace(", ", " alle ");
  const vMap = new Map(vers.map((f) => [f.id, f]));
  const ultimoPerLinea = new Map<string, string>();
  for (const f of [...vers].sort((a, b) => `${a.versione}|${a.caricatoIl}`.localeCompare(`${b.versione}|${b.caricatoIl}`))) ultimoPerLinea.set(f.linea, f.id);
  const nmPerFile = new Map(nm.map((x) => [x.fileId, x._count._all]));
  const previsione = d?.previsione ?? [], backtest = d?.backtest ?? [];
  // ?ds=: le tabelle mostrano solo quella DS (i totali restano di tutte, per confronto)
  const dsSel = dsScelta(p.ds);
  const ds = [...new Set([...previsione.map((x) => x.ds), ...backtest.map((x) => x.ds)])].sort().filter((x) => !dsSel || x === dsSel);
  const settimane = [...new Set(previsione.map((x) => x.settimana))].sort();
  const cella = (w: string, s: string) => previsione.find((x) => x.settimana === w && x.ds === s);
  const totW = (w: string) => previsione.filter((x) => x.settimana === w).reduce((s, x) => s + x.totale, 0);
  const btSett = [...new Set(backtest.map((x) => x.settimana))].sort();
  const bt = (w: string) => { const r = backtest.filter((x) => x.settimana === w); const pr = r.reduce((s, x) => s + x.previsto, 0), re = r.reduce((s, x) => s + x.reale, 0); return { pr, re, err: re ? ((pr - re) / re) * 100 : 0 }; };
  const punti = [
    ...btSett.map((w) => ({ label: `S${numeroSettimana(w)}`, previsto: bt(w).pr, reale: bt(w).re })),
    ...settimane.filter((w) => previsione.some((x) => x.settimana === w && !x.soloSD)).map((w) => { const f = previsione.filter((x) => x.settimana === w && x.fatturato !== null); return { label: `S${numeroSettimana(w)}`, previsto: totW(w), reale: f.length ? f.reduce((s, x) => s + (x.fatturato ?? 0), 0) : null }; }),
  ];
  const dsCal = Object.keys(d?.cal.settimane ?? {}).sort();
  // tabelle lunghe: subito le ultime settimane chiuse e gli ultimi file, il resto con "Mostra tutte" (il grafico e l'Excel hanno sempre tutto)
  const btMostrate = tutte ? btSett : btSett.slice(-SETTIMANE_SUBITO);
  const fileMostrati = tutte ? files : files.slice(0, FILE_SUBITO);
  const url = (q: Record<string, string>) => `/fatture-amazon/forecast?${new URLSearchParams({ ...(p.n ? { n: String(n) } : {}), ...(p.oggi ? { oggi } : {}), ...(dsSel ? { ds: dsSel } : {}), ...q })}`;
  const pill = (attivo: boolean) => `inline-flex min-h-10 shrink-0 items-center whitespace-nowrap rounded-full border px-4 py-1 text-sm font-semibold ${attivo ? "border-brand bg-brand text-white" : "border-[#d5dbe3] bg-surface-raised text-ink hover:border-brand hover:text-brand"}`;
  const avvisoNonMappate = d && d.nonMappate > 0 ? <p className="text-sm text-warn">{d.nonMappate} rotte con servizio NON_MAPPATO non entrano nella previsione: aggiungi la regola nella mappa{scheda === "tariffe" ? " qui sotto" : <>, nella scheda <Link className="underline" href={url({ scheda: "tariffe" })}>Come si calcola</Link></>}.</p> : null;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader pagina="/fatture-amazon/forecast" title="Forecast" subtitle="Quanto entrerà: fatture già arrivate più il forecast di Amazon per i giorni che mancano." />


      {nonSalvati.length > 0 && (
        <div role="alert" className="rounded-card border-2 border-warn bg-warn-soft px-4 py-3 text-sm">
          <p className="font-semibold text-warn">{nonSalvati.length > 1 ? `${nonSalvati.length} forecast letti ma non salvati` : "Un forecast letto ma non salvato"}: il sito usa ancora quello di prima.</p>
          <ul className="mt-1.5 flex flex-col gap-1.5">
            {nonSalvati.map((f) => (
              <li key={f.hash} className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span><b className="break-all">{f.nome}</b>: trascinato da {f.da} il {quando(f.quando)}, mai confermato.</span>
                {/* un collegamento vero, non <Link>: la zona di caricamento riprende il file quando la pagina si apre */}
                <a className="btn-primary px-3 py-1 text-sm" href={indirizzoRiprendi(f.hash)}>Riprendilo e salvalo</a>
              </li>
            ))}
          </ul>
          <p className="mt-1.5 text-xs text-ink-muted">Il file si riapre con il confronto e si salva solo con «Conferma e salva». Se non serviva, lascia stare: l&apos;avviso sparisce quando salvi un forecast più nuovo della stessa linea, o dopo tre settimane.</p>
        </div>
      )}

      <nav aria-label="Schede del forecast" className="flex gap-1.5 overflow-x-auto py-1 [scrollbar-width:none] print:hidden max-sm:flex-nowrap sm:flex-wrap [&::-webkit-scrollbar]:hidden">
        {SCHEDE.map(([id, nome, descr]) => <Link key={id} href={url(id === "previsione" ? {} : { scheda: id })} title={descr} aria-current={scheda === id ? "page" : undefined} className={pill(scheda === id)}>{nome}</Link>)}
      </nav>
      {(scheda === "previsione" || scheda === "confronto") && <FiltroDs base="/fatture-amazon/forecast" parametri={{ ...(p.n ? { n: String(n) } : {}), ...(p.oggi ? { oggi } : {}), ...(scheda !== "previsione" ? { scheda } : {}) }} attiva={dsSel} />}

      {scheda === "previsione" && d && <StimaDelMese stima={d.stima} affidabilita={d.affidabilita} erroriMese={d.erroriMese} scostamento={d.scostamento} />}

      {puoImport && scheda === "file" && <ForecastUpload regole={regole} />}
      {scheda === "previsione" && avvisoNonMappate}
      {peak && peak.nonPagati.mesi.length > 0 && (
        <section className="card p-4 text-sm md:p-5">
          <h2 className="mb-1 text-[19px] font-semibold">Incentivi Peak non ancora pagati (a parte)<Guida
            cosa="Gli incentivi Peak (P1 + P2) delle settimane che Amazon non ha ancora pagato, per mese di calendario e per settimana ISO. Non sono dentro la previsione qui sopra: si sommano a parte."
            da="La pagina Incentivi Peak: rotte di fatture, Harmony, giro e forecast; regole della stagione."
            come="P1 esatto per giorno; P2 settimanale ripartito sui giorni in proporzione alle rotte. Le settimane già pagate sono nel fatturato (riga «Incentivo stagionale») e qui non entrano."
            perche="Il Peak vale molto e oggi non sta nella previsione dei ricavi: così si vede quanto arriverà in più, mese per mese." /></h2>
          <p className="mb-2">{peak.nonPagati.mesi.map((m) => `${m.mese.slice(5)}/${m.mese.slice(0, 4)}: ${eur(m.totale)} €`).join(" · ")}. È una stima: con ±10% di rotte si muove molto di più (vedi <Link className="underline" href="/incentivi-peak#previsione">Incentivi Peak</Link>).</p>
          <p className="text-xs text-ink-muted">Per settimana ISO: {peak.nonPagati.iso.map((w) => `${w.settimana.replace(/^\d{4}-/, "")} ${eur(w.totale)} €`).join(" · ")}</p>
        </section>
      )}

      {scheda === "file" && <section className="card overflow-x-auto p-4 md:p-5">
        <h2 className="mb-3 text-[19px] font-semibold">File caricati ({files.length})<Guida cosa={"I file di forecast caricati sul sito, con la linea (next day o same day), la settimana di versione e quante righe hanno."} da={"il file di forecast di Amazon, caricato da questa pagina"} come={"NON_MAPPATO = rotte con un tipo di servizio che il sito non sa a quale classe abbinare: non entrano nella previsione."} perche={"Per controllare che l'ultimo forecast sia stato caricato e letto bene."} /></h2>
        {files.length === 0 ? <p className="text-sm text-ink-muted">Nessun forecast caricato.</p> : (
          <table className="table-base text-sm">
            <thead><tr><th>File</th><th>Linea</th><th>Righe</th><th>NON_MAPPATO</th><th>Caricato il</th></tr></thead>
            <tbody>{fileMostrati.map((f) => <tr key={f.id}><td>{f.nome} <span className="text-xs text-ink-muted">(versione wk {vMap.get(f.id) ? numeroSettimana(vMap.get(f.id)!.versione) : "?"})</span>{ultimoPerLinea.get(f.linea) === f.id && <span className="ml-2 badge-ok">ultimo {f.linea}</span>}</td><td>{f.linea}</td><td>{f._count.righe}</td><td className={nmPerFile.get(f.id) ? "font-semibold text-warn" : ""}>{nmPerFile.get(f.id) ?? 0}</td><td>{f.caricatoIl.toLocaleString("it-IT", { timeZone: "Europe/Rome" })}</td></tr>)}</tbody>
          </table>
        )}
        {files.length > FILE_SUBITO && <p className="mt-3 text-sm text-ink-muted">{tutte ? <>Vedi tutti i {files.length} file. <Link className="text-brand underline" href={url({ scheda: "file" })}>Mostra solo gli ultimi {FILE_SUBITO}</Link></> : <>Vedi gli ultimi {FILE_SUBITO} file caricati. <Link className="btn-secondary ml-1 px-3 py-1 text-sm" href={url({ scheda: "file", tutte: "1" })}>Mostra tutti i {files.length} file</Link></>}</p>}
        <p className="mt-2 text-sm text-ink-muted">Se un file ha rotte NON_MAPPATO, aggiungi la regola nella scheda <Link className="text-brand underline" href={url({ scheda: "tariffe" })}>Come si calcola</Link>.</p>
      </section>}

      {scheda === "confronto" && punti.length > 0 && (
        <section className="card p-4 md:p-5">
          <h2 className="mb-3 text-[19px] font-semibold">Previsto e fatturato per settimana (tutte le DS)<Guida cosa={"Settimana per settimana quanto era previsto e quanto è stato fatturato, sommando tutte le station."} da={"il file di forecast di Amazon e le fatture Amazon"} come={"Previsto = rotte del forecast × tariffa media delle ultime settimane chiuse, più gli extra per rotta. Le settimane con il solo forecast same day non sono nel grafico."} perche={"Per vedere a colpo d'occhio se la previsione segue il fatturato vero."} /></h2>
          <GraficoSettimane punti={punti} />
        </section>
      )}

      {scheda === "previsione" && <section className="card p-4 md:p-5">
        <h2 className="mb-1 text-[19px] font-semibold">Le prossime settimane<Guida cosa={"Il fatturato previsto per ogni settimana non ancora chiusa, station per station."} da={"il file di forecast di Amazon (rotte) e le tariffe delle rotte, ricavate dalle fatture Amazon"} come={"Rotte del forecast × tariffa della loro classe, ricavata dalle ultime settimane chiuse, più gli extra per rotta. Incentivi e voci una tantum non sono previsti."} perche={"Per sapere quanto entrerà nelle prossime settimane."} /></h2>
        {settimane.length === 0 ? <p className="text-sm text-ink-muted">Nessun forecast per le prossime settimane.</p> : (
          <>
            <p className="mb-3 text-sm text-ink-muted">Fatturato previsto per ogni settimana non ancora chiusa, tutte le station insieme{dsSel ? <> (la tabella sotto mostra solo {dsSel})</> : null}.</p>
            <BarreClassifica formato="euro" largoNome={92} descrizione="Fatturato previsto per settimana, tutte le station."
              righe={settimane.map((w) => ({ nome: `S${numeroSettimana(w)} · ${gg(w)}`, valore: totW(w) }))} />
            <div className="mt-4"><Esplodi dentro titolo="Settimana per settimana e station per station" riassunto={<>{settimane.length} settimane · {eur(settimane.reduce((a, w) => a + totW(w), 0))} € in tutto</>}>
              <p className="mb-3 text-sm text-ink-muted">Settimane non ancora chiuse coperte da un forecast. <span className="badge-neutral">SD media</span> = nessun forecast SD per la DS: usata la media settimanale SD delle {n} settimane. <span className="badge-warn">stimata</span> = tariffa media della classe sulle altre DS. <span className="badge-warn">solo SD</span> = per quella settimana c&apos;è solo il forecast same-day: previsione parziale, esclusa dal grafico (scheda Previsto e fatturato); nella stima del mese quei giorni contano come &quot;giorni senza dati&quot;.</p>
              <div className="overflow-x-auto">
        
          <table className="table-base text-sm">
            <thead><tr><th>Settimana</th>{ds.map((s) => <th key={s} className="text-right">{s}</th>)}<th className="text-right">TOTALE</th></tr></thead>
            <tbody>
              {settimane.map((w) => (
                <tr key={w}>
                  <td className="whitespace-nowrap font-semibold">S{numeroSettimana(w)} <span className="text-xs font-normal text-ink-muted">{gg(w)}–{gg(addGiorni(w, 6))}</span></td>
                  {ds.map((s) => { const c = cella(w, s); return (
                    <td key={s} className="text-right font-mono" title={c ? `ND ${c.rotteND} rotte · SD ${c.rotteSD} · rotte ${eur(c.previstoND + c.previstoSD)} € + extra ${eur(c.previstoExtra)} €${c.fatturato !== null ? ` · fatturato ${eur(c.fatturato)} €` : ""}` : ""}>
                      {c ? eur(c.totale) : ""}{c?.sdDaMedia && <span className="ml-1 badge-neutral">SD media</span>}{c?.soloSD && <span className="ml-1 badge-warn">solo SD</span>}{c?.tariffeStimate.length ? <span className="ml-1 badge-warn">stimata</span> : null}
                    </td>
                  ); })}
                  <td className="text-right font-mono font-semibold">{eur(totW(w))}</td>
                </tr>
              ))}
            </tbody>
          </table>
              </div>
            </Esplodi></div>
          </>
        )}
      </section>}
      {puoImport && scheda === "previsione" && <ForecastUpload regole={regole} compatta />}

      {scheda === "confronto" && <section className="card overflow-x-auto p-4 md:p-5">
        <h2 className="mb-1 text-[19px] font-semibold">Backtest<Guida cosa={"Per le settimane già chiuse, il confronto tra quello che il sito avrebbe previsto e quello che è stato fatturato."} da={"il file di forecast di Amazon e le fatture Amazon"} come={"Previsto con le tariffe delle settimane precedenti. Errore = (previsto − fatturato) ÷ fatturato. L'errore sulle rotte dice se lo sbaglio viene dal numero di rotte o dalla tariffa."} perche={"Per capire quanto ci si può fidare della previsione."} /></h2>
        <p className="mb-3 text-sm text-ink-muted">Settimane chiuse coperte da un forecast: previsto con le tariffe delle {n} settimane precedenti contro il fatturato (rotte + extra previsti). L&apos;errore sulle rotte separa l&apos;errore di volume da quello di tariffa. Qui si guarda settimana per settimana, in euro: il giudizio sul mese è in <Link className="underline" href={`${url({ scheda: "previsione" })}#affidabilita`}>Quanto ci si può fidare del forecast</Link>.</p>
        {btSett.length === 0 ? <p className="text-sm text-ink-muted">Nessuna settimana chiusa con forecast.</p> : (
          <table className="table-base text-sm">
            <thead><tr><th>Settimana</th><th>DS</th><th className="text-right">Previsto</th><th className="text-right">Fatturato</th><th className="text-right">Errore</th><th className="text-right">Rotte previste</th><th className="text-right">Rotte fatturate</th><th className="text-right">Errore rotte</th></tr></thead>
            <tbody>
              {btMostrate.flatMap((w) => [
                ...backtest.filter((x) => x.settimana === w && (!dsSel || x.ds === dsSel)).map((x) => (
                  <tr key={w + x.ds}><td>S{x.week}</td><td className="font-mono">{x.ds}</td><td className="text-right font-mono">{eur(x.previsto)}</td><td className="text-right font-mono">{eur(x.reale)}</td>
                    <td className={`text-right font-mono ${Math.abs(x.erroreTot) > 5 ? "font-semibold text-warn" : ""}`}>{pct(x.erroreTot)}</td><td className="text-right">{x.rottePreviste}</td><td className="text-right">{x.rotteFatturate}</td><td className="text-right font-mono">{pct(x.erroreRotte)}</td></tr>
                )),
                <tr key={w + "tot"} className="border-t-2 font-bold"><td>S{numeroSettimana(w)}</td><td>Totale</td><td className="text-right font-mono">{eur(bt(w).pr)}</td><td className="text-right font-mono">{eur(bt(w).re)}</td><td className="text-right font-mono">{pct(Math.round(bt(w).err * 10) / 10)}</td><td colSpan={3} /></tr>,
              ])}
            </tbody>
          </table>
        )}
        {btSett.length > SETTIMANE_SUBITO && <p className="mt-3 text-sm text-ink-muted">{tutte ? <>Vedi tutte le {btSett.length} settimane chiuse. <Link className="text-brand underline" href={url({ scheda: "confronto" })}>Mostra solo le ultime {SETTIMANE_SUBITO}</Link></> : <>Vedi le ultime {SETTIMANE_SUBITO} settimane chiuse; il grafico qui sopra e l&apos;Excel le hanno tutte. <Link className="btn-secondary ml-1 px-3 py-1 text-sm" href={url({ scheda: "confronto", tutte: "1" })}>Mostra tutte le {btSett.length} settimane</Link></>}</p>}
      </section>}

      {scheda === "tariffe" && d && <section className="card overflow-x-auto p-4 md:p-5">
        <h2 className="mb-1 text-[19px] font-semibold">Calibrazione: tariffe ed extra per rotta<Guida cosa={"Le tariffe medie per rotta e gli extra per rotta che il sito usa per trasformare le rotte del forecast in euro."} da={"le fatture Amazon delle ultime settimane chiuse"} come={"Tariffa = importo fatturato della classe ÷ numero di rotte. Extra per rotta = importo degli extra ÷ tutte le rotte della station."} perche={"Per controllare su quali numeri si basa la previsione."} /></h2>
        <p className="mb-3 text-sm text-ink-muted">Finestra per DS: {dsCal.length ? dsCal.map((s) => `${s} S${d.cal.settimane[s].map((w) => numeroSettimana(w)).join(",S")}`).join(" · ") : "nessuna settimana chiusa nello storico"}.</p>
        <div className="grid gap-6 lg:grid-cols-2">
          <table className="table-base text-sm">
            <thead><tr><th>DS</th><th>Classe</th><th className="text-right">Rotte</th><th className="text-right">Tariffa €</th></tr></thead>
            <tbody>{d.cal.tariffe.map((t) => <tr key={t.ds + t.classe}><td className="font-mono">{t.ds}</td><td className="font-mono text-xs">{t.classe}</td><td className="text-right">{t.rotte}</td><td className="text-right font-mono">{t.tariffa.toLocaleString("it-IT", { minimumFractionDigits: 2 })}</td></tr>)}</tbody>
          </table>
          <table className="table-base text-sm">
            <thead><tr><th>DS</th><th className="text-right">Extra per rotta €</th><th>di cui</th></tr></thead>
            <tbody>{Object.entries(d.cal.extraPerRotta).map(([s, v]) => <tr key={s}><td className="font-mono">{s}</td><td className="text-right font-mono font-semibold">{v.toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td><td className="text-xs text-ink-muted">{d.cal.extra.filter((e) => e.ds === s).map((e) => `${e.classe.replace("EXTRA_", "").toLowerCase()} ${e.euroPerRotta.toLocaleString("it-IT", { maximumFractionDigits: 2 })}`).join(" · ")}</td></tr>)}</tbody>
          </table>
        </div>
        {d.cal.nonPreviste.length > 0 && <p className="mt-3 text-xs text-ink-faint">Non previsti (mostrati a parte): {d.cal.nonPreviste.map((x) => `${x.ds} ${x.classe.replace("EXTRA_", "").toLowerCase()} ${eur(x.avere)} €`).join(" · ")}.</p>}
      </section>}

      {scheda === "tariffe" && avvisoNonMappate}

      {scheda === "tariffe" && <section className="card overflow-x-auto p-4 md:p-5">
        <h2 className="mb-1 text-[19px] font-semibold">Mappa servizio forecast → classe<Guida cosa={"Le regole che dicono a quale classe di fattura corrisponde ogni tipo di servizio scritto nel forecast."} da={"regole inserite a mano in questa pagina"} come={"Per ogni rotta del forecast vale la regola più specifica: prima quella con la station, poi quella con il ciclo."} perche={"Senza la regola giusta una rotta resta NON_MAPPATO e non entra nella previsione."} /></h2>
        <p className="mb-3 text-sm text-ink-muted">&quot;*&quot; = qualsiasi. La regola più specifica vince (station, poi cycle).</p>
        <table className="table-base text-sm">
          <thead><tr><th>service_type_scheduling</th><th>cycle</th><th>station</th><th>Classe</th>{puoImport && <th></th>}</tr></thead>
          <tbody>{regole.map((r) => <tr key={r.id}><td>{r.serviceType}</td><td className="font-mono text-xs">{r.cycle}</td><td className="font-mono">{r.station}</td><td className="font-mono text-xs">{r.classe}</td>{puoImport && <td><form action={eliminaRegolaMappa.bind(null, r.id)}><button className="btn-secondary px-2 py-1 text-xs">Elimina</button></form></td>}</tr>)}</tbody>
        </table>
        {puoImport && (
          <form action={salvaRegolaMappa} className="mt-3 flex flex-wrap items-end gap-2">
            <input name="serviceType" className="input h-10 w-64" placeholder="service_type_scheduling *" required />
            <input name="cycle" className="input h-10 w-36" placeholder="cycle (*)" />
            <input name="station" className="input h-10 w-28" placeholder="station (*)" />
            <input name="classe" className="input h-10 w-40" placeholder="es. ND_STANDARD" required pattern="(ND|SD)_[A-Z]+" />
            <button className="btn-primary h-10">Aggiungi / aggiorna</button> <Aiuto k="forecast.mappa" />
          </form>
        )}
      </section>}
      <Esplodi titolo="Cambia il calcolo o scarica l'Excel" riassunto={<>Tariffe ricavate dalle ultime {n} settimane chiuse · data di riferimento {oggi.split("-").reverse().join("/")}</>}>
        <p className="mb-3 text-sm text-ink-muted">Rotte del forecast × tariffa per descrizione, ricavata dalle ultime {n} settimane Amazon chiuse (terminate da almeno 14 giorni), più gli extra per rotta. Incentivi e voci una tantum non sono previsti.</p>
        <form className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-xs font-semibold text-ink-muted">Settimane di calibrazione<input name="n" type="number" min={1} max={12} defaultValue={n} className="input h-10 w-28" /></label>
        <label className="flex flex-col gap-1 text-xs font-semibold text-ink-muted">Data di riferimento<input name="oggi" type="date" defaultValue={oggi} className="input h-10 w-44" /></label>
        {scheda !== "previsione" && <input type="hidden" name="scheda" value={scheda} />}
        <button className="btn-primary h-10">Ricalcola</button>
        <span className="ml-auto"><ExportForecast n={n} oggi={oggi} nome={`forecast_${oggi}.xlsx`} /></span>
        </form>
      </Esplodi>
    </div>
  );
}
