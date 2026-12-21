import Link from "next/link";
import { Guida } from "@/components/Guida";
import { ThSpiegato } from "@/components/ThSpiegato";
import { Esplodi } from "@/components/Esplodi";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { db } from "@/lib/db";
import { datiInizio } from "@/lib/inizio";
import { RiconsegneInEvidenza } from "@/components/RiconsegneInEvidenza";
import { puoAprire } from "@/components/navModel";
import { dsAmazon } from "@/domain/fatture/fatturato";
import type { Confronto } from "@/domain/inizio";

export const dynamic = "force-dynamic";
// a freddo (dopo un caricamento) rifà i conti della panoramica e dello storico delle rotte: gli si dà tempo
export const maxDuration = 60;
export const metadata = { title: "In breve — FleetDSP" };

const num = (n: number | null | undefined) => (n === null || n === undefined ? "—" : Math.round(n).toLocaleString("it-IT"));
const pct = (p: number | null) => (p === null ? "" : `${p > 0 ? "+" : p < 0 ? "−" : ""}${Math.abs(p).toLocaleString("it-IT", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`);
const data = (d: string, come: Intl.DateTimeFormatOptions) => new Date(`${d}T12:00:00Z`).toLocaleDateString("it-IT", { ...come, timeZone: "UTC" });
const ggMese = (d: string) => data(d, { day: "numeric", month: "long" });
const meseAnno = (m: string) => data(`${m}-15`, { month: "long", year: "numeric" });
/** «dal 13 al 19 dicembre», «dal 28 dicembre al 3 gennaio». */
const dalAl = (da: string, a: string) => (da.slice(0, 7) === a.slice(0, 7) ? `dal ${data(da, { day: "numeric" })} al ${ggMese(a)}` : `dal ${ggMese(da)} al ${ggMese(a)}`);

/** «30 in più» in verde, «25 in meno» in rosso (o al contrario, se meno è meglio); «lo stesso numero» se è uguale. */
function Differenza({ n, buonoSe = "piu", inizio = false }: { n: number; buonoSe?: "piu" | "meno"; /** a inizio frase */ inizio?: boolean }) {
  if (n === 0) return <b>{inizio ? "Lo" : "lo"} stesso numero</b>;
  const bene = (n > 0) === (buonoSe === "piu");
  return <b className={bene ? "text-ok" : "text-danger"}>{num(Math.abs(n))} in {n > 0 ? "più" : "meno"}</b>;
}
const Frase = ({ children }: { children: React.ReactNode }) => <li className="border-t border-line py-2 text-[15px] leading-snug first:border-t-0">{children}</li>;
const Nota = ({ children }: { children: React.ReactNode }) => <span className="text-[13px] text-ink-muted"> {children}</span>;

/** Le rotte di adesso contro quelle di allora, come si dice a voce: «30 in più della settimana prima (ne avevamo fatte 382).» */
function RotteAllora({ c, di }: { c: Confronto; di: string }) {
  if (c.allora === null || c.differenza === null) return null;
  return <Frase><Differenza n={c.differenza} inizio /> {di}<Nota>(ne avevamo fatte {num(c.allora)}).</Nota>{c.coppie < c.attese && <Nota>Il confronto è su {c.coppie} giorni dei {c.attese}: per gli altri mi manca il dato di allora.</Nota>}</Frase>;
}

function Scheda({ id, domanda, guida, numero, unita, href, vai, risposta, children }: { id: string; domanda: string; guida: React.ReactNode; numero: string; unita: string; href: string; vai: string; risposta: React.ReactNode; children: React.ReactNode }) {
  return (
    <section id={id} className="card flex scroll-mt-28 flex-col p-5" aria-labelledby={`${id}-t`}>
      <h2 id={`${id}-t`} className="text-base font-bold text-ink">{domanda}<span className="ml-1 align-middle">{guida}</span></h2>
      <Link href={href} className="group mt-2 block" title={vai}>
        <span className="text-[44px] font-bold leading-none tabular-nums tracking-[-0.02em] text-ink group-hover:text-brand md:text-[52px]">{numero}</span>
        <span className="ml-2 text-sm font-semibold text-ink-muted">{unita}</span>
      </Link>
      <p className="mt-3 text-[17px] leading-snug" data-risposta>{risposta}</p>
      <ul className="mt-3 flex flex-col">{children}</ul>
      <Link href={href} className="mt-auto pt-3 text-sm font-semibold text-brand hover:underline">{vai} <span aria-hidden>→</span></Link>
    </section>
  );
}

/**
 * «In breve»: la prima pagina, per chi entra e non conosce il sito (titolare 20/12/2026). Tre domande, tre numeri e le
 * risposte scritte come le direbbe una persona operativa («tutto deve essere scritto da una persona, non da un contabile
 * o da un robot»): frasi intere, un «Sì» o un «No» davanti, niente etichette da tabella, niente date in cui «arriverà»
 * un dato. Quello che il sito non sa lo dice in una frase, una volta. Conti in src/domain/inizio.ts e src/lib/inizio.ts.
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
  const dove = scelta ? ` a ${scelta}` : "";
  const s = d.settimana, periodo = dalAl(s.domenica, s.finoAl ?? s.sabato);
  const rDs = scelta ? d.rotte.perDs.find((x) => x.ds === scelta)! : null;
  const r = rDs ?? d.rotte.totale;
  const tagli = rDs ? { adesso: rDs.tagli.adesso.tagliate, prima: rDs.tagli.settimanaPrima.tagliate, anno: rDs.tagli.annoPrima.tagliate }
    : { adesso: d.rotte.totale.tagli.adesso.tagliate, prima: d.rotte.totale.tagli.settimanaPrima.tagliate, anno: d.rotte.totale.tagli.annoPrima.tagliate };
  const f = scelta ? d.furgoni.perDs.find((x) => x.ds === scelta)! : d.furgoni.totale;
  const p = scelta ? d.persone.perDs.find((x) => x.ds === scelta)! : d.persone.totale;
  const furgoniCorti = d.furgoni.perDs.filter((x) => x.stato === "mancano"), personeCorte = d.persone.perDs.filter((x) => (x.mancano ?? 0) > 0);
  const fotoDal = d.fotoDal ? data(d.fotoDal, { day: "numeric", month: "long", year: "numeric" }) : null;
  const allora = meseAnno(d.persone.meseAnnoPrima);
  const porte = [
    { href: "/home", titolo: "Cosa devo fare oggi?", descr: "le decisioni e le scadenze che aspettano" },
    { href: "/portale-amazon", titolo: "Le rotte, giorno per giorno", descr: "quante ne abbiamo fatte e quante ne aveva previste Amazon" },
    { href: "/fatture-amazon/tagli", titolo: "Quando tagliano la mattina", descr: "i giorni, le settimane e i mesi peggiori" },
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
        <h1 className="text-[32px] font-bold leading-tight tracking-[-0.02em] md:text-[40px]">Come va?</h1>
        <p className="mt-1 max-w-3xl text-[15px] text-ink-muted" id="settimana">
          {s.inCorso ? <>Le rotte sono quelle di questa settimana fino a ieri, {periodo}: i confronti sono con gli stessi giorni della settimana prima e di un anno fa.</> : <>Le rotte sono quelle dell&apos;ultima settimana completa, {periodo}. Quella nuova è appena cominciata.</>}
          {" "}Furgoni e persone sono quelli di oggi.
        </p>
        {d.falliti.length > 0 && <p className="mt-2 rounded-control border border-warn bg-warn-soft px-3 py-2 text-sm">Non sono riuscito a leggere: {d.falliti.join(", ")}. Dove vedi «—» il numero manca, non è zero.</p>}
        {tutte && (
          <nav aria-label="Scegli la station" className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:flex-wrap md:px-0">
            {[null, ...d.ds].map((x) => (
              <Link key={x ?? "tutte"} href={x ? `/inizio?ds=${x}` : "/inizio"} aria-current={scelta === x ? "page" : undefined} scroll={false}
                className={`shrink-0 rounded-full border px-3.5 py-1.5 text-sm font-semibold ${scelta === x ? "border-brand bg-brand text-white" : "border-line bg-surface text-ink hover:border-brand"}`}>{x ?? "Tutte le station"}</Link>
            ))}
          </nav>
        )}
      </header>
      {can(user, "vehicle.manage") && <div className="mb-4"><RiconsegneInEvidenza station={scelta} riquadro /></div>}

      <div className="grid gap-4 lg:grid-cols-3">
        {vedeRotte && (
          <Scheda id="rotte" domanda="Stanno tagliando le rotte?" numero={num(r.rotte)} unita={`rotte fatte${dove}, ${periodo}`} href="/portale-amazon#forecast" vai="Vedi le rotte giorno per giorno"
            guida={<Guida cosa="quante rotte abbiamo fatto nella settimana, e se sono più o meno di quelle che Amazon aveva previsto, di quelle della settimana prima e di quelle di un anno fa" da="le fatture di Amazon; per i giorni non ancora fatturati, le rotte pagate che Amazon mostra nel portale. Le rotte annullate la mattina sono quelle che Amazon paga a parte come annullate in ritardo" come="si confrontano gli stessi giorni della settimana, station per station. Un anno fa vuol dire la stessa settimana, 52 settimane prima" perche="è la prima cosa che si chiede: Amazon ci sta dando meno lavoro del previsto? e va meglio o peggio di prima?" />}
            risposta={r.forecast.allora === null || r.forecast.differenza === null ? <>Non so dirlo: per questi giorni non ho le rotte previste da Amazon.</>
              : r.forecast.differenza < 0 ? <><b>Sì.</b> Amazon ne aveva previste <span className="tabular-nums">{num(r.forecast.allora)}</span>: ne abbiamo fatte <Differenza n={r.forecast.differenza} />.</>
              : r.forecast.differenza > 0 ? <><b>No.</b> Amazon ne aveva previste <span className="tabular-nums">{num(r.forecast.allora)}</span>: ne abbiamo fatte <Differenza n={r.forecast.differenza} />.</>
              : <><b>No.</b> Ne abbiamo fatte tante quante ne aveva previste Amazon.</>}>
            <Frase>{tagli.adesso === null ? <>Quante ne ha annullate Amazon la mattina non lo so ancora: arriva con il prossimo giro del portale.</>
              : tagli.adesso === 0 ? <>La mattina Amazon non ne ha annullata nessuna.</>
              : <>La mattina Amazon ne ha annullate <b className="tabular-nums">{num(tagli.adesso)}</b>.</>}
              {tagli.adesso !== null && (tagli.prima !== null || tagli.anno !== null) && <Nota>({[tagli.prima !== null ? `la settimana prima ${num(tagli.prima)}` : null, tagli.anno !== null ? `un anno fa ${num(tagli.anno)}` : null].filter(Boolean).join(", ")}{s.inCorso ? ", negli stessi giorni" : ""})</Nota>}</Frase>
            {/* settimana non finita: si confronta fino allo stesso giorno, e lo si dice */}
            <RotteAllora c={r.settimanaPrima} di={s.inCorso ? "della settimana prima, negli stessi giorni" : "della settimana prima"} />
            {r.annoPrima.allora === null ? <Frase>Di un anno fa non ho le rotte{dove}.</Frase> : <RotteAllora c={r.annoPrima} di={s.inCorso ? "di un anno fa, negli stessi giorni" : "di un anno fa, nella stessa settimana"} />}
          </Scheda>
        )}

        {vedeFurgoni && (
          <Scheda id="furgoni" domanda="Abbiamo abbastanza furgoni?" numero={num(f.disponibili)} unita={`furgoni pronti a uscire oggi${dove}`} href="/vehicles" vai="Vedi i furgoni"
            guida={<Guida cosa="quanti furgoni possono uscire oggi, e quanti ne servono nel giorno più pieno" da="l'elenco dei mezzi del sito: quelli attivi, più i sostitutivi che coprono quelli fermi in officina. Quanti ne servono viene dalle rotte previste da Amazon" come="il giorno più pieno è quello con più rotte insieme, in questa settimana e nelle due dopo. È lo stesso numero del Cruscotto" perche="per sapere se si può restituire un furgone o se ne va cercato uno" />}
            risposta={f.stato === "non-so" ? <>Non so dirlo: mi mancano le rotte previste per le prossime settimane.</>
              : f.stato === "bastano" ? <><b>Sì.</b> Nel giorno più pieno ne servono <span className="tabular-nums">{num(f.servono)}</span>: {f.differenza === 0 ? "sono giusti giusti" : <>ne avanzano {num(f.differenza)}</>}.{!scelta && furgoniCorti.length > 0 && <> Però <b className="text-danger">{furgoniCorti.map((x) => `a ${x.ds} ne mancano ${num(-(x.differenza ?? 0))}`).join(", ")}</b>.</>}</>
              : <><b>No.</b> Nel giorno più pieno ne servono <span className="tabular-nums">{num(f.servono)}</span>: <b className="text-danger">ne mancano {num(-(f.differenza ?? 0))}</b>.</>}>
            {f.settimanaPrima !== null && f.disponibili !== null && <Frase><Differenza n={f.disponibili - f.settimanaPrima} inizio /> di una settimana fa<Nota>(ne avevamo {num(f.settimanaPrima)}).</Nota></Frase>}
            {f.annoPrima !== null && f.disponibili !== null ? <Frase><Differenza n={f.disponibili - f.annoPrima} inizio /> di un anno fa<Nota>(ne avevamo {num(f.annoPrima)}).</Nota></Frase>
              : <Frase>{f.usatiAnnoPrima !== null ? <>Un anno fa, in questa settimana, nel giorno più pieno ne sono usciti <b className="tabular-nums">{num(f.usatiAnnoPrima)}</b>.</> : <>Di un anno fa non ho i dati dei furgoni.</>}
                {f.usatiAnnoPrima !== null && fotoDal && <Nota>Quanti ne avevamo in tutto non lo so: il sito li conta ogni giorno solo dal {fotoDal}.</Nota>}</Frase>}
          </Scheda>
        )}

        {vedePersone && (
          <Scheda id="persone" domanda="Abbiamo abbastanza persone?" numero={num(p.inForza)} unita={`persone oggi${dove}`} href="/personale-fabbisogno" vai="Vedi chi serve, settimana per settimana"
            guida={<Guida cosa="quante persone guidano per noi oggi, e quante ne servono per le rotte previste" da="il file dei dipendenti e il file dell'agenzia per i somministrati, gli ultimi caricati. Quante ne servono viene dalla pagina Persone per le rotte" come="servono tante persone quante rotte sono previste, con lo stesso rapporto di oggi tra persone e rotte; si guarda la settimana più stretta delle prossime sei, e chi ha il contratto che finisce non si conta" perche="per decidere in tempo rinnovi, spostamenti e nuove persone" />}
            risposta={<>{p.servono === null || p.mancano === null ? <>Non so dirlo: mi mancano le rotte previste per le prossime settimane.</>
                : p.mancano > 0 ? <><b>No.</b> Per le rotte previste ne servono <span className="tabular-nums">{num(p.servono)}</span>: <b className="text-danger">ne mancano {num(p.mancano)}</b>{!scelta && personeCorte.length > 0 && <> ({personeCorte.map((x) => `${x.ds} ${num(x.mancano)}`).join(", ")})</>}.</>
                : <><b>Sì.</b> Per le rotte previste ne servono <span className="tabular-nums">{num(p.servono)}</span>.</>}</>}>
            <Frase>Sono <span className="tabular-nums">{num(p.sic)}</span> dipendenti e <span className="tabular-nums">{num(p.std)}</span> somministrati.</Frase>
            {p.settimanaPrima !== null && p.inForza !== null && <Frase><Differenza n={p.inForza - p.settimanaPrima} inizio /> di una settimana fa<Nota>(eravamo in {num(p.settimanaPrima)}).</Nota></Frase>}
            {p.annoPrima !== null && p.inForza !== null ? <Frase><Differenza n={p.inForza - p.annoPrima} inizio /> di un anno fa<Nota>(eravamo in {num(p.annoPrima)}).</Nota></Frase>
              : p.sicAnnoPrima !== null && p.stdAnnoPrima !== null && p.inForza !== null ? <Frase><Differenza n={p.inForza - p.sicAnnoPrima - p.stdAnnoPrima} inizio /> di un anno fa<Nota>(a {allora} eravamo in {num(p.sicAnnoPrima + p.stdAnnoPrima)}: {num(p.sicAnnoPrima)} dipendenti e {num(p.stdAnnoPrima)} somministrati).</Nota></Frase>
              : p.sicAnnoPrima !== null && p.sic !== null ? <Frase>I dipendenti sono <Differenza n={p.sic - p.sicAnnoPrima} /> di un anno fa<Nota>(a {allora} erano {num(p.sicAnnoPrima)}). I somministrati di allora non li ho: nel sito partono da gennaio 2026.</Nota></Frase>
              : <Frase>Di un anno fa non ho i dati delle persone.</Frase>}
          </Scheda>
        )}
      </div>

      {tutte && (vedeRotte || vedeFurgoni) && (
        <div className="mt-4">
          <Esplodi id="station" titolo="Station per station" riassunto={`le ${d.ds.length} station una accanto all'altra, con il totale`}>
            <div className="overflow-x-auto px-4 pb-4 md:px-5">
              <table className="table-data w-full text-sm" data-tabella-intera>
                <thead><tr>
                  <ThSpiegato cosa="la station: toccala per vedere questa pagina solo per lei">Station</ThSpiegato>
                  {vedeRotte && <><ThSpiegato className="text-right" cosa={`rotte fatte ${periodo}`} da="fatture di Amazon o portale">Rotte fatte</ThSpiegato>
                    <ThSpiegato className="text-right" cosa="quante in più o in meno di quelle previste da Amazon, negli stessi giorni" come="la percentuale è sul previsto">Rispetto al previsto</ThSpiegato>
                    <ThSpiegato className="text-right" cosa="quante in più o in meno degli stessi giorni della settimana prima" come="la percentuale è sulla settimana prima">Rispetto alla settimana prima</ThSpiegato>
                    <ThSpiegato className="text-right" cosa="quante in più o in meno della stessa settimana di un anno fa" come="la percentuale è su un anno fa">Rispetto a un anno fa</ThSpiegato>
                    <ThSpiegato className="text-right" cosa="rotte che Amazon ha annullato la mattina" da="fatture di Amazon o portale">Annullate la mattina</ThSpiegato></>}
                  {vedeFurgoni && <><ThSpiegato className="text-right" cosa="furgoni che possono uscire oggi" da="elenco dei mezzi">Furgoni pronti</ThSpiegato>
                    <ThSpiegato className="text-right" cosa="furgoni che servono nel giorno più pieno delle prossime settimane" da="rotte previste da Amazon">Ne servono</ThSpiegato></>}
                  {vedePersone && <><ThSpiegato className="text-right" cosa="persone che guidano per noi oggi, dipendenti e somministrati" da="file dei dipendenti e file dell'agenzia">Persone</ThSpiegato>
                    <ThSpiegato className="text-right" cosa="persone che servono per le rotte previste, nella settimana più stretta" da="pagina Persone per le rotte">Ne servono</ThSpiegato></>}
                </tr></thead>
                <tbody>
                  {d.ds.map((x) => {
                    const rr = d.rotte.perDs.find((y) => y.ds === x)!, ff = d.furgoni.perDs.find((y) => y.ds === x)!, pp = d.persone.perDs.find((y) => y.ds === x)!;
                    return (
                      <tr key={x}>
                        <td><Link className="font-semibold text-brand hover:underline" href={`/inizio?ds=${x}`}>{x}</Link></td>
                        {vedeRotte && <><td className="text-right tabular-nums">{num(rr.rotte)}</td><Delta c={rr.forecast} /><Delta c={rr.settimanaPrima} /><Delta c={rr.annoPrima} /><td className="text-right tabular-nums">{num(rr.tagli.adesso.tagliate)}</td></>}
                        {vedeFurgoni && <><td className="text-right tabular-nums">{num(ff.disponibili)}</td><td className={`text-right tabular-nums ${ff.stato === "mancano" ? "font-semibold text-danger" : ""}`}>{num(ff.servono)}</td></>}
                        {vedePersone && <><td className="text-right tabular-nums">{num(pp.inForza)}</td><td className={`text-right tabular-nums ${(pp.mancano ?? 0) > 0 ? "font-semibold text-danger" : ""}`}>{num(pp.servono)}</td></>}
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot><tr className="font-semibold">
                  <td>Totale</td>
                  {vedeRotte && <><td className="text-right tabular-nums">{num(d.rotte.totale.rotte)}</td><Delta c={d.rotte.totale.forecast} /><Delta c={d.rotte.totale.settimanaPrima} /><Delta c={d.rotte.totale.annoPrima} /><td className="text-right tabular-nums">{num(d.rotte.totale.tagli.adesso.tagliate)}</td></>}
                  {vedeFurgoni && <><td className="text-right tabular-nums">{num(d.furgoni.totale.disponibili)}</td><td className="text-right tabular-nums">{num(d.furgoni.totale.servono)}</td></>}
                  {vedePersone && <><td className="text-right tabular-nums">{num(d.persone.totale.inForza)}</td><td className="text-right tabular-nums">{num(d.persone.totale.servono)}</td></>}
                </tr></tfoot>
              </table>
              <p className="mt-2 text-xs text-ink-muted">«+30» vuol dire 30 in più, «−25» 25 in meno. In rosso «ne servono» dove quelli che abbiamo non bastano.</p>
            </div>
          </Esplodi>
        </div>
      )}

      {porte.length > 0 && (
        <section className="mt-8" aria-labelledby="porte-t" id="porte">
          <h2 id="porte-t" className="text-base font-bold">Vuoi vedere altro?</h2>
          <p className="mb-3 text-sm text-ink-muted">Il resto del sito è qui. Se non trovi una cosa, cercala con la lente in alto.</p>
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

/** Una cella della tabella «Station per station»: «+30» o «−25», con la percentuale in piccolo; «—» se il dato di allora manca. */
function Delta({ c }: { c: Confronto }) {
  if (c.differenza === null) return <td className="text-right text-ink-faint">—</td>;
  return <td className="text-right tabular-nums">{c.differenza > 0 ? "+" : c.differenza < 0 ? "−" : ""}{num(Math.abs(c.differenza))} <span className="text-xs text-ink-muted" data-quota>{pct(c.pct)}</span></td>;
}
