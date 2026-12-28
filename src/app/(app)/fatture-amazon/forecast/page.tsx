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
import { meseScritto, settimanaScritta } from "@/lib/mesi";
import { nomeClasse } from "../classi";
import { ExportForecast, ForecastUpload } from "./ForecastClient";
import { SCHEDE_FORECAST, SchedeForecast } from "./SchedeForecast";
import { GraficoSettimane } from "./Grafico";
import { StimaDelMese } from "./StimaDelMese";
import { RotteDelMese } from "./RotteDelMese";
import { Suspense } from "react";
import { Aiuto } from "@/components/Aiuto";
import { oggiRoma, puoGiro } from "@/lib/portale-sync/server";
import { Esplodi } from "@/components/Esplodi";
import { BarreClassifica } from "@/components/panoramica/Grafici";
import { forecastLettiNonSalvati, indirizzoRiprendi } from "@/lib/forecast/nonSalvati";

export const dynamic = "force-dynamic";
// a freddo le rotte mese per mese rifanno previsione e prove: poi restano in memoria finché i dati non cambiano
export const maxDuration = 60;
export const metadata = { title: "Rotte previste — FleetDSP" };

const eur = (x: number | null | undefined) => (x === null || x === undefined ? "—" : x.toLocaleString("it-IT", { minimumFractionDigits: 0, maximumFractionDigits: 0, useGrouping: "always" }));
const pct = (x: number) => `${x > 0 ? "+" : ""}${x.toLocaleString("it-IT", { minimumFractionDigits: 1, maximumFractionDigits: 1, useGrouping: "always" })}%`;
const gg = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const LINEA: Record<string, string> = { ND: "Next day", SD: "Same day" };
const sett = (w: string) => `sett. ${numeroSettimana(w)}`;

/** Righe mostrate subito nelle tabelle lunghe: il resto con "Mostra tutte". */
const SETTIMANE_SUBITO = 4, FILE_SUBITO = 15;

export default async function ForecastPage({ searchParams }: { searchParams: Promise<{ n?: string; oggi?: string; scheda?: string; tutte?: string; ds?: string }> }) {
  const user = await utenteCon("forecast.view");
  const p = await searchParams;
  const n = Math.min(12, Math.max(1, Number(p.n) || 5));
  const oggi = p.oggi && /^\d{4}-\d{2}-\d{2}$/.test(p.oggi) ? p.oggi : new Date().toISOString().slice(0, 10);
  // una scheda per indirizzo: la pagina intera era lunga 33 schermate e rifaceva il backtest a ogni apertura
  const scheda = SCHEDE_FORECAST.some(([id]) => id === p.scheda) ? p.scheda! : "previsione";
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
  // ?ds=: numeri, grafici e tabelle sono di quella station; nelle tabelle la colonna Totale resta di tutte, per confronto
  const dsSel = dsScelta(p.ds);
  const ds = [...new Set([...previsione.map((x) => x.ds), ...backtest.map((x) => x.ds)])].sort().filter((x) => !dsSel || x === dsSel);
  const settimane = [...new Set(previsione.map((x) => x.settimana))].sort();
  const cella = (w: string, s: string) => previsione.find((x) => x.settimana === w && x.ds === s);
  const totW = (w: string) => previsione.filter((x) => x.settimana === w).reduce((s, x) => s + x.totale, 0);
  const mieW = (w: string) => previsione.filter((x) => x.settimana === w && (!dsSel || x.ds === dsSel)).reduce((s, x) => s + x.totale, 0);
  const btSett = [...new Set(backtest.map((x) => x.settimana))].sort();
  const bt = (w: string) => { const r = backtest.filter((x) => x.settimana === w); const pr = r.reduce((s, x) => s + x.previsto, 0), re = r.reduce((s, x) => s + x.reale, 0); return { pr, re, err: re ? ((pr - re) / re) * 100 : 0 }; };
  const mia = (x: { ds: string }) => !dsSel || x.ds === dsSel;
  const punti = [
    ...btSett.map((w) => { const r = backtest.filter((x) => x.settimana === w && mia(x)); return { label: sett(w), previsto: r.reduce((s, x) => s + x.previsto, 0), reale: r.reduce((s, x) => s + x.reale, 0) }; }),
    ...settimane.filter((w) => previsione.some((x) => x.settimana === w && !x.soloSD)).map((w) => { const f = previsione.filter((x) => x.settimana === w && x.fatturato !== null && mia(x)); return { label: sett(w), previsto: mieW(w), reale: f.length ? f.reduce((s, x) => s + (x.fatturato ?? 0), 0) : null }; }),
  ];
  const dsCal = Object.keys(d?.cal.settimane ?? {}).sort();
  // tabelle lunghe: subito le ultime settimane chiuse e gli ultimi file, il resto con "Mostra tutte" (il grafico e l'Excel hanno sempre tutto)
  const btMostrate = tutte ? btSett : btSett.slice(-SETTIMANE_SUBITO);
  const fileMostrati = tutte ? files : files.slice(0, FILE_SUBITO);
  const url = (q: Record<string, string>) => `/fatture-amazon/forecast?${new URLSearchParams({ ...(p.n ? { n: String(n) } : {}), ...(p.oggi ? { oggi } : {}), ...(dsSel ? { ds: dsSel } : {}), ...q })}`;
  const avvisoNonMappate = d && d.nonMappate > 0 ? <p className="text-sm text-warn">{d.nonMappate} rotte non entrano nella stima: il sito non conosce il loro tipo. Aggiungi la regola{scheda === "tariffe" ? " qui sotto" : <> in <Link className="underline" href={url({ scheda: "tariffe" })}>Come si calcola</Link></>}.</p> : null;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader pagina="/fatture-amazon/forecast" title="Rotte previste" subtitle="Quanto fattureremo e quante rotte faremo, mese per mese. Scegli una station per vedere solo i suoi numeri." />

      {nonSalvati.length > 0 && (
        <div role="alert" className="rounded-card border-2 border-warn bg-warn-soft px-4 py-3 text-sm">
          <p className="font-semibold text-warn">{nonSalvati.length > 1 ? `${nonSalvati.length} file letti ma non salvati` : "Un file letto ma non salvato"}: il sito usa ancora quello di prima.</p>
          <ul className="mt-1.5 flex flex-col gap-1.5">
            {nonSalvati.map((f) => (
              <li key={f.hash} className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span><b className="break-all">{f.nome}</b>: trascinato da {f.da} il {quando(f.quando)}.</span>
                {/* un collegamento vero, non <Link>: la zona di caricamento riprende il file quando la pagina si apre */}
                <a className="btn-primary px-3 py-1 text-sm" href={indirizzoRiprendi(f.hash)}>Apri il file e salvalo</a>
              </li>
            ))}
          </ul>
          <p className="mt-1.5 text-xs text-ink-muted">Se non serviva, lascia stare: l&apos;avviso sparisce quando salvi un file più nuovo, o dopo tre settimane.</p>
        </div>
      )}

      <SchedeForecast attiva={scheda} url={url} />
      {(scheda === "previsione" || scheda === "confronto") && <FiltroDs base="/fatture-amazon/forecast" parametri={{ ...(p.n ? { n: String(n) } : {}), ...(p.oggi ? { oggi } : {}), ...(scheda !== "previsione" ? { scheda } : {}) }} attiva={dsSel} />}

      {scheda === "previsione" && d && <StimaDelMese stima={d.stima} affidabilita={d.affidabilita} erroriMese={d.erroriMese} scostamento={d.scostamento} solo={dsSel || null} />}
      {scheda === "previsione" && !p.oggi && <Suspense key={dsSel || "tutte"} fallback={<section id="rotte-mese" className="card p-4 text-sm text-ink-muted md:p-5">Sto contando le rotte mese per mese…</section>}><RotteDelMese ds={dsSel || null} /></Suspense>}

      {puoImport && scheda === "file" && <ForecastUpload regole={regole} />}
      {scheda === "previsione" && avvisoNonMappate}
      {peak && peak.nonPagati.mesi.length > 0 && (
        <section className="card p-4 text-sm md:p-5">
          <h2 className="mb-1 text-[19px] font-semibold">In più, i premi di Natale che Amazon deve ancora pagare{dsSel ? ", tutte le station" : ""}<Guida
            cosa="I premi delle settimane che Amazon non ha ancora pagato, mese per mese. Non sono dentro la stima qui sopra."
            da="La pagina Premi di Natale da Amazon."
            come="Ogni premio è diviso sui giorni della settimana in cui si sono fatte le rotte. Le settimane già pagate sono nel fatturato e qui non entrano."
            perche="Valgono molto e non stanno nella stima: così si vede quanto arriverà in più." /></h2>
          <p className="mb-2">{peak.nonPagati.mesi.map((m) => `${meseScritto(m.mese)}: ${eur(m.totale)} €`).join(" · ")}. È una stima: con qualche rotta in meno o in più cambia molto. <Link className="underline" href="/incentivi-peak#previsione">Premi di Natale da Amazon →</Link></p>
          <p className="text-xs text-ink-muted">Per settimana: {peak.nonPagati.iso.map((w) => `${settimanaScritta(w.settimana)} ${eur(w.totale)} €`).join(" · ")}</p>
        </section>
      )}

      {scheda === "file" && <section className="card overflow-x-auto p-4 md:p-5">
        <h2 className="mb-3 text-[19px] font-semibold">File caricati ({files.length})<Guida cosa={"I file di Amazon con le rotte previste, Next day e Same day, e la settimana di ognuno."} da={"i file caricati in questa pagina"} come={"«Righe non lette» = rotte di un tipo che il sito non conosce: non entrano nella stima."} perche={"Per controllare che l'ultimo file sia stato caricato e letto bene."} /></h2>
        {files.length === 0 ? <p className="text-sm text-ink-muted">Ancora nessun file: si caricano qui sopra.</p> : (
          <table className="table-base text-sm">
            <thead><tr><th>File</th><th>Tipo</th><th>Righe</th><th>Righe non lette</th><th>Caricato il</th></tr></thead>
            <tbody>{fileMostrati.map((f) => <tr key={f.id}><td>{f.nome} <span className="text-xs text-ink-muted">({vMap.get(f.id) ? sett(vMap.get(f.id)!.versione) : "settimana non nota"})</span>{ultimoPerLinea.get(f.linea) === f.id && <span className="ml-2 badge-ok">in uso</span>}</td><td>{LINEA[f.linea] ?? f.linea}</td><td>{f._count.righe}</td><td className={nmPerFile.get(f.id) ? "font-semibold text-warn" : ""}>{nmPerFile.get(f.id) ?? 0}</td><td>{f.caricatoIl.toLocaleString("it-IT", { timeZone: "Europe/Rome" })}</td></tr>)}</tbody>
          </table>
        )}
        {files.length > FILE_SUBITO && <p className="mt-3 text-sm text-ink-muted">{tutte ? <><Link className="text-brand underline" href={url({ scheda: "file" })}>Mostra solo gli ultimi {FILE_SUBITO}</Link></> : <>Qui gli ultimi {FILE_SUBITO}. <Link className="btn-secondary ml-1 px-3 py-1 text-sm" href={url({ scheda: "file", tutte: "1" })}>Mostra tutti i {files.length} file</Link></>}</p>}
        <p className="mt-2 text-sm text-ink-muted">Se un file ha righe non lette, aggiungi la regola in <Link className="text-brand underline" href={url({ scheda: "tariffe" })}>Come si calcola</Link>.</p>
      </section>}

      {scheda === "confronto" && punti.length > 0 && (
        <section className="card p-4 md:p-5">
          <h2 className="mb-3 text-[19px] font-semibold">Previsto e fatturato, {dsSel || "tutte le station insieme"}<Guida cosa={"Settimana per settimana quanto era previsto e quanto si è fatturato."} da={"le rotte previste da Amazon e le fatture Amazon"} come={"Previsto = rotte previste × tariffa media delle ultime settimane chiuse, più gli extra per rotta."} perche={"Per vedere se la stima segue il fatturato vero."} /></h2>
          <GraficoSettimane punti={punti} />
        </section>
      )}

      {scheda === "previsione" && <section className="card p-4 md:p-5">
        <h2 className="mb-1 text-[19px] font-semibold">Quanto entrerà nelle prossime settimane<Guida cosa={"Il fatturato previsto per ogni settimana non ancora chiusa, station per station."} da={"le rotte previste da Amazon e le tariffe delle fatture"} come={"Rotte previste × la loro tariffa nelle ultime settimane chiuse, più gli extra per rotta. Premi e voci una tantum non ci sono."} perche={"Per sapere quanto entrerà."} /></h2>
        {settimane.length === 0 ? <p className="text-sm text-ink-muted">Mancano le rotte previste per le prossime settimane: il file si carica qui sotto.</p> : (
          <>
            <p className="mb-3 text-sm text-ink-muted">{dsSel ? `Solo ${dsSel}.` : "Tutte le station insieme."}</p>
            <BarreClassifica formato="euro" largoNome={104} descrizione={`Fatturato previsto per settimana, ${dsSel || "tutte le station"}.`}
              righe={settimane.map((w) => ({ nome: `${sett(w)}, ${gg(w)}`, valore: mieW(w) }))} />
            <div className="mt-4"><Esplodi dentro titolo={dsSel ? "Settimana per settimana" : "Settimana per settimana e station per station"} riassunto={<>{settimane.length} settimane · {eur(settimane.reduce((a, w) => a + mieW(w), 0))} € in tutto</>}>
              <p className="mb-3 text-sm text-ink-muted"><span className="badge-neutral">Same day: media</span> Amazon non dà le Same day: vale la media delle ultime {n} settimane. <span className="badge-warn">tariffa stimata</span> vale la tariffa media delle altre station. <span className="badge-warn">solo Same day</span> mancano le Next: la cifra è parziale.</p>
              <div className="overflow-x-auto">
        
          <table className="table-base text-sm">
            <thead><tr><th>Settimana</th>{ds.map((s) => <th key={s} className="text-right">{s}</th>)}<th className="text-right">{dsSel ? "Tutte" : "Totale"}</th></tr></thead>
            <tbody>
              {settimane.map((w) => (
                <tr key={w}>
                  <td className="whitespace-nowrap font-semibold">{sett(w)} <span className="text-xs font-normal text-ink-muted">{gg(w)}–{gg(addGiorni(w, 6))}</span></td>
                  {ds.map((s) => { const c = cella(w, s); return (
                    <td key={s} className="text-right font-mono" title={c ? `Next ${c.rotteND} rotte · Same day ${c.rotteSD} · rotte ${eur(c.previstoND + c.previstoSD)} € + extra ${eur(c.previstoExtra)} €${c.fatturato !== null ? ` · fatturato ${eur(c.fatturato)} €` : ""}` : ""}>
                      {c ? eur(c.totale) : ""}{c?.sdDaMedia && <span className="ml-1 badge-neutral">Same day: media</span>}{c?.soloSD && <span className="ml-1 badge-warn">solo Same day</span>}{c?.tariffeStimate.length ? <span className="ml-1 badge-warn">tariffa stimata</span> : null}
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
        <h2 className="mb-1 text-[19px] font-semibold">Quanto ci abbiamo preso, settimana per settimana<Guida cosa={"Per le settimane già chiuse, quello che si era previsto e quello che si è fatturato."} da={"le rotte previste da Amazon e le fatture Amazon"} come={`Previsto con le tariffe delle ${n} settimane prima. Errore = (previsto − fatturato) ÷ fatturato. L'errore sulle rotte dice se si è sbagliato il numero di rotte o la tariffa.`} perche={"Per capire quanto ci si può fidare della stima."} /></h2>
        <p className="mb-3 text-sm text-ink-muted">Il giudizio sul mese intero è in <Link className="underline" href={`${url({ scheda: "previsione" })}#affidabilita`}>Quanto ci si può fidare di questa stima</Link>.</p>
        {btSett.length === 0 ? <p className="text-sm text-ink-muted">Ancora nessuna settimana chiusa con le sue rotte previste.</p> : (
          <table className="table-base text-sm">
            <thead><tr><th>Settimana</th><th>Station</th><th className="text-right">Previsto</th><th className="text-right">Fatturato</th><th className="text-right">Errore</th><th className="text-right">Rotte previste</th><th className="text-right">Rotte fatturate</th><th className="text-right">Errore rotte</th></tr></thead>
            <tbody>
              {btMostrate.flatMap((w) => [
                ...backtest.filter((x) => x.settimana === w && (!dsSel || x.ds === dsSel)).map((x) => (
                  <tr key={w + x.ds}><td>sett. {x.week}</td><td className="font-mono">{x.ds}</td><td className="text-right font-mono">{eur(x.previsto)}</td><td className="text-right font-mono">{eur(x.reale)}</td>
                    <td className={`text-right font-mono ${Math.abs(x.erroreTot) > 5 ? "font-semibold text-warn" : ""}`}>{pct(x.erroreTot)}</td><td className="text-right">{x.rottePreviste}</td><td className="text-right">{x.rotteFatturate}</td><td className="text-right font-mono">{pct(x.erroreRotte)}</td></tr>
                )),
                <tr key={w + "tot"} className="border-t-2 font-bold"><td>{sett(w)}</td><td>Totale</td><td className="text-right font-mono">{eur(bt(w).pr)}</td><td className="text-right font-mono">{eur(bt(w).re)}</td><td className="text-right font-mono">{pct(Math.round(bt(w).err * 10) / 10)}</td><td colSpan={3} /></tr>,
              ])}
            </tbody>
          </table>
        )}
        {btSett.length > SETTIMANE_SUBITO && <p className="mt-3 text-sm text-ink-muted">{tutte ? <><Link className="text-brand underline" href={url({ scheda: "confronto" })}>Mostra solo le ultime {SETTIMANE_SUBITO} settimane</Link></> : <>Qui le ultime {SETTIMANE_SUBITO} settimane. <Link className="btn-secondary ml-1 px-3 py-1 text-sm" href={url({ scheda: "confronto", tutte: "1" })}>Mostra tutte le {btSett.length} settimane</Link></>}</p>}
      </section>}

      {scheda === "tariffe" && d && <section className="card overflow-x-auto p-4 md:p-5">
        <h2 className="mb-1 text-[19px] font-semibold">Quanto vale una rotta nella stima<Guida cosa={"Le tariffe medie e gli extra che il sito usa per trasformare le rotte previste in euro."} da={"le fatture Amazon delle ultime settimane chiuse"} come={"Tariffa = importo in fattura di quel tipo di rotta ÷ numero di rotte. Extra per rotta = extra ÷ tutte le rotte della station."} perche={"Per controllare su quali numeri si basa la stima."} /></h2>
        <p className="mb-3 text-sm text-ink-muted">Settimane usate: {dsCal.length ? dsCal.map((s) => `${s} ${d.cal.settimane[s].map((w) => numeroSettimana(w)).join(", ")}`).join(" · ") : "ancora nessuna settimana chiusa in fattura"}.</p>
        <div className="grid gap-6 lg:grid-cols-2">
          <table className="table-base text-sm">
            <thead><tr><th>Station</th><th>Tipo di rotta</th><th className="text-right">Rotte</th><th className="text-right">Tariffa €</th></tr></thead>
            <tbody>{d.cal.tariffe.map((t) => <tr key={t.ds + t.classe}><td className="font-mono">{t.ds}</td><td title={t.classe}>{nomeClasse(t.classe)}</td><td className="text-right">{t.rotte}</td><td className="text-right font-mono">{t.tariffa.toLocaleString("it-IT", { minimumFractionDigits: 2, useGrouping: "always" })}</td></tr>)}</tbody>
          </table>
          <table className="table-base text-sm">
            <thead><tr><th>Station</th><th className="text-right">Extra per rotta €</th><th>di cui</th></tr></thead>
            <tbody>{Object.entries(d.cal.extraPerRotta).map(([s, v]) => <tr key={s}><td className="font-mono">{s}</td><td className="text-right font-mono font-semibold">{v.toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: "always" })}</td><td className="text-xs text-ink-muted">{d.cal.extra.filter((e) => e.ds === s).map((e) => `${nomeClasse(e.classe).toLowerCase()} ${e.euroPerRotta.toLocaleString("it-IT", { maximumFractionDigits: 2, useGrouping: "always" })}`).join(" · ")}</td></tr>)}</tbody>
          </table>
        </div>
        {d.cal.nonPreviste.length > 0 && <p className="mt-3 text-xs text-ink-muted">Fuori dalla stima: {d.cal.nonPreviste.map((x) => `${x.ds} ${nomeClasse(x.classe).toLowerCase()} ${eur(x.avere)} €`).join(" · ")}.</p>}
      </section>}

      {scheda === "tariffe" && avvisoNonMappate}

      {scheda === "tariffe" && <section className="card overflow-x-auto p-4 md:p-5">
        <h2 className="mb-1 text-[19px] font-semibold">I nomi di Amazon e le voci di fattura<Guida cosa={"A quale voce di fattura corrisponde ogni tipo di servizio scritto nel file di Amazon."} da={"regole scritte in questa pagina"} come={"Vale la regola più precisa: prima quella con la station, poi quella con il ciclo."} perche={"Senza la regola una rotta non entra nella stima."} /></h2>
        <p className="mb-3 text-sm text-ink-muted">* = tutti.</p>
        <table className="table-base text-sm">
          <thead><tr><th>Tipo di servizio di Amazon</th><th>Ciclo</th><th>Station</th><th>Voce di fattura</th>{puoImport && <th></th>}</tr></thead>
          <tbody>{regole.map((r) => <tr key={r.id}><td>{r.serviceType}</td><td className="font-mono text-xs">{r.cycle}</td><td className="font-mono">{r.station}</td><td className="font-mono text-xs">{r.classe}</td>{puoImport && <td><form action={eliminaRegolaMappa.bind(null, r.id)}><button className="btn-secondary px-2 py-1 text-xs">Togli la regola</button></form></td>}</tr>)}</tbody>
        </table>
        {puoImport && (
          <form action={salvaRegolaMappa} className="mt-3 flex flex-wrap items-end gap-2">
            <input name="serviceType" className="input h-10 w-64" placeholder="Tipo di servizio di Amazon" required />
            <input name="cycle" className="input h-10 w-44" placeholder="Ciclo (vuoto = tutti)" />
            <input name="station" className="input h-10 w-48" placeholder="Station (vuoto = tutte)" />
            <input name="classe" className="input h-10 w-64" title="Comincia con ND_ (Next day) o SD_ (Same day), tutto maiuscolo: per esempio ND_STANDARD" placeholder="Voce di fattura: ND_STANDARD" required pattern="(ND|SD)_[A-Z]+" />
            <button className="btn-primary h-10">Salva la regola</button> <Aiuto k="forecast.mappa" />
          </form>
        )}
      </section>}
      <Esplodi titolo="Cambia il calcolo o scarica l'Excel" riassunto={<>Tariffe delle ultime {n} settimane chiuse, viste al {oggi.split("-").reverse().join("/")}</>}>
        <p className="mb-3 text-sm text-ink-muted">Una settimana è chiusa quando è finita da almeno 14 giorni.</p>
        <form className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-xs font-semibold text-ink-muted">Quante settimane usare<input name="n" type="number" min={1} max={12} defaultValue={n} className="input h-10 w-28" /></label>
        <label className="flex flex-col gap-1 text-xs font-semibold text-ink-muted">Come se oggi fosse il<input name="oggi" type="date" defaultValue={oggi} className="input h-10 w-44" /></label>
        {scheda !== "previsione" && <input type="hidden" name="scheda" value={scheda} />}
        <button className="btn-secondary h-10">Rifai il conto</button>
        <span className="ml-auto"><ExportForecast n={n} oggi={oggi} nome={`forecast_${oggi}.xlsx`} /></span>
        </form>
      </Esplodi>
    </div>
  );
}
