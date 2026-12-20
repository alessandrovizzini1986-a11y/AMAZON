import Link from "next/link";
import { Guida } from "@/components/Guida";
import { ThSpiegato } from "@/components/ThSpiegato";
import { Esplodi } from "@/components/Esplodi";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { db } from "@/lib/db";
import { datiInizio } from "@/lib/inizio";
import { puoAprire } from "@/components/navModel";
import { dsAmazon } from "@/domain/fatture/fatturato";
import { numeroSettimana } from "@/domain/forecast/settimane";
import { inParole, type Confronto } from "@/domain/inizio";

export const dynamic = "force-dynamic";
// a freddo (dopo un caricamento) rifà i conti della panoramica e dello storico delle rotte: gli si dà tempo
export const maxDuration = 60;
export const metadata = { title: "In breve — FleetDSP" };

const num = (n: number | null | undefined) => (n === null || n === undefined ? "—" : Math.round(n).toLocaleString("it-IT"));
const pct = (p: number | null) => (p === null ? "" : `${p > 0 ? "+" : p < 0 ? "−" : ""}${Math.abs(p).toLocaleString("it-IT", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`);
const giorno = (d: string, come: Intl.DateTimeFormatOptions = { weekday: "long", day: "numeric", month: "long" }) => new Date(`${d}T12:00:00Z`).toLocaleDateString("it-IT", { ...come, timeZone: "UTC" });
const ggmmaa = (d: string) => d.split("-").reverse().join("/");
const piu = (d: string, n: number) => { const x = new Date(`${d}T12:00:00Z`); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };

/** Un confronto in una riga, in parole: «3.228 allora · 354 in più (+11,0%)». Il colore dice solo se sale o scende. */
function Allora({ c, buonoSe = "sale" }: { c: Confronto; buonoSe?: "sale" | "scende" }) {
  if (c.allora === null || c.differenza === null) return <span className="text-ink-faint">— il dato di allora non c&apos;è</span>;
  const tono = c.differenza === 0 ? "text-ink" : (c.differenza > 0) === (buonoSe === "sale") ? "text-ok" : "text-danger";
  return <span><span className="tabular-nums">{num(c.allora)}</span> allora: <b className={tono}>{inParole(c.differenza)}</b>{c.pct !== null && <span className="text-ink-muted"> ({pct(c.pct)})</span>}{c.coppie < c.attese && <span className="text-ink-faint"> · su {c.coppie} giorni-station di {c.attese}</span>}</span>;
}
/** Un numero di oggi contro lo stesso numero di allora (furgoni, persone): senza la foto di allora il dato manca. */
function Prima({ adesso, allora, quando }: { adesso: number | null; allora: number | null; quando: string }) {
  if (allora === null || adesso === null) return <span className="text-ink-faint">— {quando}</span>;
  return <span><span className="tabular-nums">{num(allora)}</span>: <b>{inParole(adesso - allora)}</b></span>;
}
const Riga = ({ etichetta, children }: { etichetta: string; children: React.ReactNode }) => (
  <li className="flex flex-col gap-0.5 border-t border-line py-2 first:border-t-0 sm:flex-row sm:items-baseline sm:gap-3">
    <span className="shrink-0 text-[13px] font-semibold text-ink-muted sm:w-44">{etichetta}</span><span className="min-w-0 text-sm">{children}</span>
  </li>
);
function Scheda({ id, domanda, guida, numero, unita, href, vai, risposta, children }: { id: string; domanda: string; guida: React.ReactNode; numero: string; unita: string; href: string; vai: string; risposta: React.ReactNode; children: React.ReactNode }) {
  return (
    <section id={id} className="card flex scroll-mt-28 flex-col p-5" aria-labelledby={`${id}-t`}>
      <h2 id={`${id}-t`} className="text-base font-bold text-ink">{domanda}<span className="ml-1 align-middle">{guida}</span></h2>
      <Link href={href} className="group mt-2 block" title={vai}>
        <span className="text-[44px] font-bold leading-none tabular-nums tracking-[-0.02em] text-ink group-hover:text-brand md:text-[52px]">{numero}</span>
        <span className="ml-2 text-sm font-semibold text-ink-muted">{unita}</span>
      </Link>
      <p className="mt-2 text-[15px] leading-snug">{risposta}</p>
      <ul className="mt-3 flex flex-col">{children}</ul>
      <Link href={href} className="mt-auto pt-3 text-sm font-semibold text-brand hover:underline">{vai} <span aria-hidden>→</span></Link>
    </section>
  );
}

/**
 * «In breve»: la prima pagina, per chi entra e non conosce il sito (titolare 20/12/2026). Tre domande, tre numeri, le
 * risposte in parole e il confronto con la settimana prima e con un anno prima. Tutto il resto è a un tocco, più giù.
 * Regole e conti in src/domain/inizio.ts e src/lib/inizio.ts: qui si scrive soltanto.
 */
export default async function InizioPage({ searchParams }: { searchParams: Promise<{ ds?: string }> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const vedeRotte = !!user.superAdmin || can(user, "forecast.view"), vedeFurgoni = can(user, "dashboard.station"), vedePersone = !!user.superAdmin;
  const d = await datiInizio();
  // chi ha una station vede la sua; gli altri scelgono
  const tutte = user.role === "ADMIN" || !!user.superAdmin;
  const mia = !tutte && user.stationId ? dsAmazon((await db.station.findUnique({ where: { id: user.stationId }, select: { code: true } }))?.code ?? "") : null;
  const scelta = mia ?? (sp.ds && d.ds.includes(sp.ds.toUpperCase()) ? sp.ds.toUpperCase() : null);
  const dove = scelta ? `a ${scelta}` : "";
  const s = d.settimana, week = numeroSettimana(s.domenica);
  const r = scelta ? d.rotte.perDs.find((x) => x.ds === scelta)! : d.rotte.totale;
  const tagli = scelta ? { adesso: d.rotte.perDs.find((x) => x.ds === scelta)!.tagli.adesso.tagliate, settimanaPrima: d.rotte.perDs.find((x) => x.ds === scelta)!.tagli.settimanaPrima.tagliate, annoPrima: d.rotte.perDs.find((x) => x.ds === scelta)!.tagli.annoPrima.tagliate }
    : { adesso: d.rotte.totale.tagli.adesso.tagliate, settimanaPrima: d.rotte.totale.tagli.settimanaPrima.tagliate, annoPrima: d.rotte.totale.tagli.annoPrima.tagliate };
  const f = scelta ? d.furgoni.perDs.find((x) => x.ds === scelta)! : d.furgoni.totale;
  const p = scelta ? d.persone.perDs.find((x) => x.ds === scelta)! : d.persone.totale;
  const furgoniCorti = d.furgoni.perDs.filter((x) => x.stato === "mancano"), personeCorte = d.persone.perDs.filter((x) => (x.mancano ?? 0) > 0);
  const conDs = (href: string) => href;
  // furgoni e persone di allora vengono dalla foto di ogni giorno: prima della prima foto il confronto non c'è ancora
  const quandoFoto = (g: string) => (d.fotoDal && g < d.fotoDal ? `arriva dal ${ggmmaa(piu(d.fotoDal, g === d.giornoSettimanaPrima ? 7 : 364))}` : "quel giorno manca");
  const fotoAttesa = !!d.fotoDal && d.giornoAnnoPrima < d.fotoDal && (vedeFurgoni || vedePersone);
  const porte = [
    { href: "/home", titolo: "Cosa devo fare oggi?", descr: "le decisioni e le scadenze che aspettano" },
    { href: "/portale-amazon", titolo: "Le rotte, giorno per giorno", descr: "rotte contro forecast, station per station" },
    { href: "/fatture-amazon/tagli", titolo: "Quando tagliano la mattina", descr: "giorni, settimane e mesi peggiori" },
    { href: "/vehicles", titolo: "I furgoni, uno per uno", descr: "elenco, scadenze, officina" },
    { href: "/panoramica/persone", titolo: "Le persone", descr: "chi c'è, chi manca, ferie e malattie" },
    { href: "/panoramica/soldi", titolo: "Quanto guadagniamo?", descr: "ricavi, costi e margine, mese per mese" },
    { href: "/controlli", titolo: "Cosa non torna?", descr: "tutti i controlli, con il semaforo" },
    { href: "/caricamenti", titolo: "Devo caricare un file", descr: "trascinalo: il sito dice dove va" },
    { href: "/panoramica", titolo: "Tutta l'azienda in una schermata", descr: "grafici e numeri, area per area" },
  ].filter((x) => puoAprire(user, x.href));

  return (
    <div>
      <header className="mb-5">
        <p className="text-xs font-semibold uppercase tracking-[0.08em] text-ink-muted">Oggi · In breve</p>
        <h1 className="mt-1 text-[32px] font-bold leading-tight tracking-[-0.02em] md:text-[40px]">Come va?</h1>
        <p className="mt-1 max-w-3xl text-[15px] text-ink-muted" id="settimana">
          {s.inCorso
            ? <>Settimana {week}, da {giorno(s.domenica)}{s.finoAl ? <> fino a ieri, {giorno(s.finoAl)}</> : null}. Oggi è {giorno(d.oggi)}.</>
            : <>Settimana {week}, appena chiusa: da {giorno(s.domenica)} a {giorno(s.sabato)}. Quella nuova è cominciata {d.oggi === piu(s.sabato, 1) ? "oggi" : "da poco"}: i suoi primi numeri arrivano con il prossimo giro del portale.</>}
        </p>
        {d.falliti.length > 0 && <p className="mt-2 rounded-control border border-warn bg-warn-soft px-3 py-2 text-sm">Non sono riuscito a leggere: {d.falliti.join(", ")}. I numeri che mancano sono scritti «—», non zero.</p>}
        {tutte && (
          <nav aria-label="Scegli la station" className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:flex-wrap md:px-0">
            {[null, ...d.ds].map((x) => (
              <Link key={x ?? "tutte"} href={x ? `/inizio?ds=${x}` : "/inizio"} aria-current={scelta === x ? "page" : undefined} scroll={false}
                className={`shrink-0 rounded-full border px-3.5 py-1.5 text-sm font-semibold ${scelta === x ? "border-brand bg-brand text-white" : "border-line bg-surface text-ink hover:border-brand"}`}>{x ?? "Tutte le station"}</Link>
            ))}
          </nav>
        )}
      </header>

      <div className="grid gap-4 lg:grid-cols-3">
        {vedeRotte && (
          <Scheda id="rotte" domanda="Stanno tagliando le rotte?" numero={num(r.rotte)} unita={`rotte fatte ${dove}`.trim()} href={conDs("/portale-amazon#forecast")} vai="Vedi le rotte giorno per giorno"
            guida={<Guida cosa={`le rotte fatte davvero nella settimana ${week}, nei giorni già chiusi, e quanto si scostano dal previsto, dalla settimana prima e da un anno fa`} da="fatture di Amazon dove ci sono; nei giorni non ancora fatturati le rotte pagate di Harmony o quelle del giro del portale. Le rotte tagliate: voce «AMZL Late Cancel» delle fatture, oppure il riepilogo di Harmony" come="si confrontano gli stessi giorni della settimana, station per station: un giorno entra nel confronto solo se ha il dato sia adesso sia allora. Un anno fa = 52 settimane prima" perche="è la prima cosa che si chiede: se Amazon sta dando meno rotte del previsto, e se va meglio o peggio di prima" />}
            risposta={r.forecast.allora === null ? <>Il forecast di Amazon per questi giorni non c&apos;è.</> : <>Amazon ne aveva previste <b className="tabular-nums">{num(r.forecast.allora)}</b>: ne abbiamo fatte <b className={r.forecast.differenza! < 0 ? "text-danger" : "text-ok"}>{inParole(r.forecast.differenza)}</b> <span className="text-ink-muted">({pct(r.forecast.pct)})</span>.</>}>
            <Riga etichetta="Tagliate la mattina">{tagli.adesso === null ? <span className="text-ink-faint">— non ancora scaricate</span> : <><b className="tabular-nums">{num(tagli.adesso)}</b> rotte annullate tardi da Amazon{tagli.settimanaPrima !== null && <span className="text-ink-muted"> · la settimana prima {num(tagli.settimanaPrima)}</span>}{tagli.annoPrima !== null && <span className="text-ink-muted"> · un anno fa {num(tagli.annoPrima)}</span>}</>}</Riga>
            <Riga etichetta="La settimana prima"><Allora c={r.settimanaPrima} /></Riga>
            <Riga etichetta="Un anno fa">{<Allora c={r.annoPrima} />}</Riga>
          </Scheda>
        )}

        {vedeFurgoni && (
          <Scheda id="furgoni" domanda="Abbiamo abbastanza furgoni?" numero={num(f.disponibili)} unita={`furgoni che possono uscire oggi ${dove}`.trim()} href="/vehicles" vai="Vedi i furgoni"
            guida={<Guida cosa="quanti furgoni possono uscire oggi e quanti ne servono nel giorno più pieno" da="l'elenco dei mezzi del sito (attivi, più i sostitutivi che coprono quelli in officina) e il forecast di Amazon" come="«ne servono» è la rotta massima: il giorno più pieno di questa settimana e delle due dopo, contando next day, MFN pickup e il giro same day più grande. È lo stesso numero del Cruscotto" perche="per sapere se si può restituire un furgone o se ne va cercato uno" />}
            risposta={f.stato === "non-so" ? <>Per sapere se bastano manca il forecast delle prossime settimane.</>
              : f.stato === "bastano" ? <>Nel giorno più pieno ne servono <b className="tabular-nums">{num(f.servono)}</b>: <b className="text-ok">bastano</b>, ne avanzano {num(f.differenza)}.{!scelta && furgoniCorti.length > 0 && <> Ma <b className="text-danger">{furgoniCorti.map((x) => `a ${x.ds} ne mancano ${num(-(x.differenza ?? 0))}`).join(", ")}</b>.</>}</>
              : <>Nel giorno più pieno ne servono <b className="tabular-nums">{num(f.servono)}</b>: <b className="text-danger">ne mancano {num(-(f.differenza ?? 0))}</b>.</>}>
            <Riga etichetta="Una settimana fa"><Prima adesso={f.disponibili} allora={f.settimanaPrima} quando={quandoFoto(d.giornoSettimanaPrima)} /></Riga>
            <Riga etichetta="Un anno fa"><Prima adesso={f.disponibili} allora={f.annoPrima} quando={quandoFoto(d.giornoAnnoPrima)} /></Riga>
            <Riga etichetta="Usciti un anno fa">{f.usatiAnnoPrima === null ? <span className="text-ink-faint">— le fatture di quella settimana non ci sono</span> : <><b className="tabular-nums">{num(f.usatiAnnoPrima)}</b> furgoni nel giorno più pieno della stessa settimana <span className="text-ink-muted">(dalle fatture)</span></>}</Riga>
          </Scheda>
        )}

        {vedePersone && (
          <Scheda id="persone" domanda="Abbiamo abbastanza persone?" numero={num(p.inForza)} unita={`persone in forza oggi ${dove}`.trim()} href="/personale-fabbisogno" vai="Vedi le persone per le rotte"
            guida={<Guida cosa="quante persone guidano per noi oggi e quante ne servono per le rotte previste" da="il file HR dei dipendenti e il file dell'agenzia dei somministrati (gli ultimi caricati); «ne servono» viene dalla pagina Persone per le rotte" come="servono = rotte previste × persone per rotta di oggi, nella settimana più stretta delle prossime sei. «Mancano» conta anche chi esce per fine contratto" perche="per decidere in tempo rinnovi, spostamenti e nuove somministrazioni" />}
            risposta={<><span className="text-ink-muted">{num(p.sic)} dipendenti e {num(p.std)} somministrati.</span>{" "}
              {p.servono === null || p.mancano === null ? <>Per sapere se bastano manca il forecast delle prossime settimane.</>
                : p.mancano > 0 ? <>Ne servono <b className="tabular-nums">{num(p.servono)}</b>: <b className="text-danger">ne mancano {num(p.mancano)}</b>{!scelta && personeCorte.length > 0 && <> ({personeCorte.map((x) => `${x.ds} ${num(x.mancano)}`).join(", ")})</>}.</>
                : <>Per le rotte previste ne servono <b className="tabular-nums">{num(p.servono)}</b>: <b className="text-ok">bastano</b>.</>}</>}>
            <Riga etichetta="Una settimana fa"><Prima adesso={p.inForza} allora={p.settimanaPrima} quando={quandoFoto(d.giornoSettimanaPrima)} /></Riga>
            <Riga etichetta="Un anno fa">{p.annoPrima !== null ? <Prima adesso={p.inForza} allora={p.annoPrima} quando="" />
              : p.inBustaAnnoPrima !== null ? <><b className="tabular-nums">{num(p.inBustaAnnoPrima)}</b> persone con una busta a {giorno(`${d.persone.meseBusteAnno}-15`, { month: "long", year: "numeric" })} <span className="text-ink-muted">(dall&apos;archivio buste)</span></>
              : <span className="text-ink-faint">— {quandoFoto(d.giornoAnnoPrima)}</span>}</Riga>
          </Scheda>
        )}
      </div>

      {fotoAttesa && <p className="mt-3 text-[13px] text-ink-muted" id="nota-foto">Furgoni e persone: il sito ne tiene il conto giorno per giorno dal {ggmmaa(d.fotoDal!)} (prima non si poteva ricostruire con certezza). I confronti con la settimana prima e con un anno fa compaiono da soli alle date scritte.</p>}

      {tutte && (vedeRotte || vedeFurgoni) && (
        <div className="mt-4">
          <Esplodi id="station" titolo="Station per station" riassunto={`le ${d.ds.length} station a confronto, con il totale`}>
            <div className="overflow-x-auto px-4 pb-4 md:px-5">
              <table className="table-data w-full text-sm" data-tabella-intera>
                <thead><tr>
                  <ThSpiegato cosa="la station: toccala per vedere la pagina solo per lei">Station</ThSpiegato>
                  {vedeRotte && <><ThSpiegato className="text-right" cosa={`rotte fatte nella settimana ${week}, nei giorni chiusi`} da="fatture, Harmony o giro del portale">Rotte</ThSpiegato>
                    <ThSpiegato className="text-right" cosa="rotte fatte meno rotte previste da Amazon, sugli stessi giorni" come="in % del forecast">Dal previsto</ThSpiegato>
                    <ThSpiegato className="text-right" cosa="rotte in più o in meno degli stessi giorni della settimana prima" come="in % della settimana prima">Dalla sett. prima</ThSpiegato>
                    <ThSpiegato className="text-right" cosa="rotte in più o in meno della stessa settimana di un anno fa (52 settimane prima)" come="in % di un anno fa">Da un anno fa</ThSpiegato>
                    <ThSpiegato className="text-right" cosa="rotte annullate tardi da Amazon nella settimana" da="fatture («AMZL Late Cancel») o riepilogo di Harmony">Tagliate</ThSpiegato></>}
                  {vedeFurgoni && <><ThSpiegato className="text-right" cosa="furgoni che possono uscire oggi" da="elenco dei mezzi">Furgoni</ThSpiegato>
                    <ThSpiegato className="text-right" cosa="furgoni che servono nel giorno più pieno delle prossime settimane (rotta massima)" da="forecast di Amazon">Ne servono</ThSpiegato></>}
                  {vedePersone && <><ThSpiegato className="text-right" cosa="persone in forza oggi, dipendenti e somministrati" da="file HR e file dell'agenzia">Persone</ThSpiegato>
                    <ThSpiegato className="text-right" cosa="persone che servono per le rotte previste, nella settimana più stretta" da="pagina Persone per le rotte">Ne servono</ThSpiegato></>}
                </tr></thead>
                <tbody>
                  {d.ds.map((x) => {
                    const rr = d.rotte.perDs.find((y) => y.ds === x)!, ff = d.furgoni.perDs.find((y) => y.ds === x)!, pp = d.persone.perDs.find((y) => y.ds === x)!;
                    const delta = (c: Confronto) => (c.differenza === null ? "—" : <>{c.differenza > 0 ? "+" : c.differenza < 0 ? "−" : ""}{num(Math.abs(c.differenza))} <span className="text-xs text-ink-muted" data-quota>{pct(c.pct)}</span></>);
                    return (
                      <tr key={x}>
                        <td><Link className="font-semibold text-brand hover:underline" href={`/inizio?ds=${x}`}>{x}</Link></td>
                        {vedeRotte && <><td className="text-right tabular-nums">{num(rr.rotte)}</td><td className="text-right tabular-nums">{delta(rr.forecast)}</td><td className="text-right tabular-nums">{delta(rr.settimanaPrima)}</td><td className="text-right tabular-nums">{delta(rr.annoPrima)}</td><td className="text-right tabular-nums">{num(rr.tagli.adesso.tagliate)}</td></>}
                        {vedeFurgoni && <><td className="text-right tabular-nums">{num(ff.disponibili)}</td><td className={`text-right tabular-nums ${ff.stato === "mancano" ? "font-semibold text-danger" : ""}`}>{num(ff.servono)}</td></>}
                        {vedePersone && <><td className="text-right tabular-nums">{num(pp.inForza)}</td><td className={`text-right tabular-nums ${(pp.mancano ?? 0) > 0 ? "font-semibold text-danger" : ""}`}>{num(pp.servono)}</td></>}
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot><tr className="font-semibold">
                  <td>Totale</td>
                  {vedeRotte && (() => { const t = d.rotte.totale; const delta = (c: Confronto) => (c.differenza === null ? "—" : <>{c.differenza > 0 ? "+" : c.differenza < 0 ? "−" : ""}{num(Math.abs(c.differenza))} <span className="text-xs text-ink-muted" data-quota>{pct(c.pct)}</span></>);
                    return <><td className="text-right tabular-nums">{num(t.rotte)}</td><td className="text-right tabular-nums">{delta(t.forecast)}</td><td className="text-right tabular-nums">{delta(t.settimanaPrima)}</td><td className="text-right tabular-nums">{delta(t.annoPrima)}</td><td className="text-right tabular-nums">{num(t.tagli.adesso.tagliate)}</td></>; })()}
                  {vedeFurgoni && <><td className="text-right tabular-nums">{num(d.furgoni.totale.disponibili)}</td><td className="text-right tabular-nums">{num(d.furgoni.totale.servono)}</td></>}
                  {vedePersone && <><td className="text-right tabular-nums">{num(d.persone.totale.inForza)}</td><td className="text-right tabular-nums">{num(d.persone.totale.servono)}</td></>}
                </tr></tfoot>
              </table>
              <p className="mt-2 text-xs text-ink-muted">Le percentuali piccole sono calcolate sul numero di allora (il forecast, la settimana prima, un anno fa). In rosso dove quello che c&apos;è non basta.</p>
            </div>
          </Esplodi>
        </div>
      )}

      {porte.length > 0 && (
        <section className="mt-8" aria-labelledby="porte-t" id="porte">
          <h2 id="porte-t" className="text-base font-bold">Vuoi vedere altro?</h2>
          <p className="mb-3 text-sm text-ink-muted">Tutto il resto del sito è qui dietro. Se non trovi una cosa, cercala con la lente in alto.</p>
          <ul className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-3">
            {porte.map((x) => (
              <li key={x.href}><Link href={x.href} className="card group flex h-full min-h-[56px] items-center justify-between gap-3 px-3 py-2.5 transition-colors hover:border-brand sm:px-4 sm:py-3">
                <span className="min-w-0"><span className="block text-sm font-semibold leading-snug text-brand group-hover:underline sm:text-base">{x.titolo}</span><span className="hidden text-[13px] leading-snug text-ink-muted sm:block">{x.descr}</span></span>
                <span aria-hidden className="hidden shrink-0 text-ink-faint group-hover:text-brand sm:inline">→</span>
              </Link></li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
