import { Guida } from "@/components/Guida";
import Link from "next/link";
import { Quota } from "@/components/Quota";
import { FiltroDs, dsScelta } from "@/components/FiltroDs";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { meseScelto } from "@/lib/meseServer";
import { etichettaMese, meseSpostato } from "@/lib/mesi";
import { PageHeader } from "@/components/ui";
import { AvvisiMese } from "@/components/AvvisiMese";
import { Esplodi } from "@/components/Esplodi";
import { puoAprire } from "@/components/navModel";
import { nonAttribuito } from "@/lib/consuntivo/nonAttribuito";
import { SelettoreMese } from "@/components/SelettoreMese";
import { SchedePagina } from "@/components/SchedePagina";
import { contoEconomico, type ContoMese } from "@/lib/conto/dati";
import { oggiRoma } from "@/lib/compliance/dati";
import { percheMargine } from "@/lib/conto/perche";
import { Spiega } from "@/components/Spiega";
import { VOCI_COSTO, margineProvvisorio, ultimoMeseIntero, type Fonte, type RigaConto } from "@/domain/conto/economico";
import { BadgeDato } from "@/components/BadgeDato";
import { periodoMese, type InfoDato } from "@/domain/statoDato";
import { riassuntoNonAttribuito, riassuntoPerche, righeNonAttribuite, stimaDaContabilita } from "./sintesi";

/** Badge del mese di una riga: definitivo, parziale (fatture fino al…), stima o manca, con il motivo passandoci sopra. */
function infoRiga(r: RigaConto, mese: string): InfoDato | null {
  const c = r.completezza;
  if (!c) return null;
  const nota = [c.mancanti.length ? `Mancano: ${c.mancanti.join(", ")}.` : "", c.stime.length ? `Stimati: ${c.stime.join(", ")}.` : ""].filter(Boolean).join(" ");
  return { stato: c.stato, periodo: periodoMese(mese, c.ricaviFinoAl, etichettaMese), fonte: r.ricavi.fonte, nota: nota || undefined };
}

export const dynamic = "force-dynamic";
export const metadata = { title: "Quanto ci resta — FleetDSP" };

const eur = (x: number | null) => (x === null ? "—" : x.toLocaleString("it-IT", { maximumFractionDigits: 0 }));
const euro2 = (x: number | null) => (x === null ? "—" : `${x.toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`);
const ETICHETTA: Record<string, string> = { personale: "Personale", mezzi: "Mezzi", carburante: "Carburante", pedaggi: "Pedaggi", parcheggi: "Parcheggi", altri: "Altri" };
/** Le intestazioni delle tabelle: per Amazon «pedaggi» è tutto il totale Telepass, Area C compresa (per GLS lo dice la «i»). */
const COLONNA: Record<string, string> = { ...ETICHETTA, pedaggi: "Pedaggi e Area C" };

/** `base`: ricavi della stessa riga, per mostrare sotto il peso del costo sul fatturato (docs/ux-guida/PROMPT_percentuali.md) */
function Cella({ f, href, base }: { f: Fonte; href?: string; base?: number | null }) {
  const testo = f.valore === null ? <span className="text-ink-muted" title={f.fonte}>—</span> : eur(f.valore);
  return <td className="text-right font-mono" title={f.fonte || undefined}>{href ? <Link className="underline decoration-dotted" href={href}>{testo}</Link> : testo}{base !== undefined && <Quota valore={f.valore} base={base} su="" className="block" />}</td>;
}
/** Pagina che compone il numero di una cella (ricavi o voce di costo) per station e mese. */
function fonteCella(voce: string, st: string, m: string): string | undefined {
  const [a, mm] = m.split("-").map(Number);
  const fine = new Date(Date.UTC(a, mm, 0)).toISOString().slice(0, 10);
  if (voce === "ricavi") return st === "GLS" ? `/costi/gls?mese=${m}` : st === "Amazon" ? `/fatture-amazon/registro?da=${m}-01&a=${fine}` : `/fatture-amazon/registro?ds=${encodeURIComponent(st)}&da=${m}-01&a=${fine}`;
  if (voce === "personale") return st === "GLS" ? `/costi/gls?mese=${m}` : `/costi/consuntivo?mese=${m}`;
  if (voce === "carburante") return st === "GLS" ? "/carburante-telepass/q8" : `/fatture-amazon/carburante?mese=${m}${st === "Amazon" ? "" : `&ds=${encodeURIComponent(st)}`}`;
  if (voce === "pedaggi") return "/carburante-telepass/telepass";
  if (voce === "parcheggi") return st === "GLS" ? undefined : "/costi/parametri#parcheggi"; // GLS: parcheggi a zero, senza fonte
  return undefined;
}
/** Margine della riga; se il mese è parziale o mancano voci è provvisorio: in grigio, con «≈», senza percentuale. */
function Margine({ r }: { r: RigaConto }) {
  if (margineProvvisorio(r)) {
    const c = r.completezza!;
    const perche = [c.ricaviFinoAl ? `ricavi solo fino al ${c.ricaviFinoAl.split("-").reverse().join("/")}` : "", c.mancanti.length ? `mancano ${c.mancanti.join(", ")}` : ""].filter(Boolean).join("; ");
    return (
      <>
        <td className="text-right font-mono italic text-ink-muted" title={`Margine provvisorio: ${perche}. Non leggerlo come un mese pieno.`}>{r.margine === null ? "—" : `≈ ${eur(r.margine)}`}<span className="block text-[11px] not-italic">provvisorio</span></td>
        <td className="text-right text-ink-muted" title="Percentuale non mostrata: il mese non è completo">—</td>
      </>
    );
  }
  return (
    <>
      <td className={`text-right font-mono font-semibold ${r.margine !== null && r.margine < 0 ? "text-danger" : ""}`}>{eur(r.margine)}</td>
      <td className={`text-right ${r.marginePct !== null && r.marginePct < 0 ? "text-danger" : ""}`}>{r.marginePct === null ? "—" : `${r.marginePct.toLocaleString("it-IT")} %`}</td>
    </>
  );
}
/** Tessera del margine: il margine porta alla tabella per DS (col mouse sopra, il margine di ogni riga), ricavi e personale alla pagina da cui vengono. */
function Kpi({ titolo, r, nota, mese, righe, carica }: { titolo: string; r: RigaConto; nota: string; mese: string; righe: RigaConto[]; /** chi guarda può caricare il file della contabilità */ carica: boolean }) {
  const lk = "underline decoration-dotted hover:text-brand";
  const ricavi = fonteCella("ricavi", r.chiave, mese), personale = fonteCella("personale", r.chiave, mese);
  const info = infoRiga(r, mese), provv = margineProvvisorio(r), c = r.completezza;
  return (
    <div className="group card relative flex flex-col gap-1 p-4 hover:border-brand">
      <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-ink-muted">{titolo}<Spiega k="conto.margine" />{info && <BadgeDato info={info} />}</div>
      {provv ? (
        <>
          <Link href={`/conto-economico?mese=${mese}#per-ds`} className="text-[18px] font-semibold italic text-ink-muted hover:underline" aria-label={`${titolo}: margine provvisorio ${r.margine === null ? "non calcolabile" : `${eur(r.margine)} €`}, mese non completo. Apri la tabella per DS`}>Margine provvisorio: {r.margine === null ? "—" : `≈ ${eur(r.margine)} €`}<span aria-hidden className="ml-1 text-sm font-normal">›</span></Link>
          <div className="rounded-control bg-warn-soft px-2 py-1 text-xs text-warn">Non è un mese pieno{c?.ricaviFinoAl ? `: ricavi solo fino al ${c.ricaviFinoAl.split("-").reverse().join("/")}` : ""}{c?.mancanti.length ? `${c.ricaviFinoAl ? ";" : ":"} mancano ${c.mancanti.slice(0, 6).join(", ")}${c.mancanti.length > 6 ? ` e altri ${c.mancanti.length - 6}` : ""}` : ""}. Non confrontarlo con i mesi chiusi.</div>
        </>
      ) : (
        <Link href={`/conto-economico?mese=${mese}#per-ds`} className="text-[26px] font-bold hover:underline" aria-label={`${titolo}: margine ${r.margine === null ? "non calcolabile" : `${eur(r.margine)} €`}. Apri la tabella per DS`}>{r.margine === null ? "—" : `${eur(r.margine)} €`}<span aria-hidden className="ml-1 text-sm font-normal text-ink-muted">›</span></Link>
      )}
      {c?.stime.length ? <div className="text-xs text-info">Stimati: {c.stime.join(", ")}.{carica && stimaDaContabilita(c.stime) && <> <Link className="underline" href="/fatture-amazon/rimborsi/consuntivo">Carica il consuntivo contabile (file FO)</Link></>}</div> : null}
      <div className="text-sm">margine {r.marginePct === null || provv ? "" : `(${r.marginePct.toLocaleString("it-IT")} %)`} · ricavi {ricavi ? <Link className={lk} href={ricavi}>{eur(r.ricavi.valore)}</Link> : eur(r.ricavi.valore)} € · costi <Link className={lk} href={`/conto-economico?mese=${mese}#per-ds`}>{eur(r.totaleCosti)}</Link> €</div>
      {r.costi.personale.valore === null && <div className="text-xs font-semibold text-warn">Manca il costo del personale: il margine non è attendibile.{personale && <> <Link className="underline" href={personale}>Vai al costo del personale</Link></>}</div>}
      <div className="text-xs text-ink-muted">{nota} Tocca il margine o i costi per la tabella per DS, i ricavi per le fatture da cui vengono.</div>
      {righe.length > 0 && righe.length <= 15 && (
        <div role="tooltip" className="pointer-events-none absolute left-0 top-full z-30 mt-1 hidden w-[min(340px,86vw)] rounded-control border border-line bg-surface-raised p-3 text-sm shadow-lg group-focus-within:block group-hover:block">
          <span className="mb-1 block text-xs text-ink-muted">Margine per DS</span>
          {righe.map((x) => <span key={x.chiave} className="flex justify-between gap-4"><span className="truncate">{x.chiave}</span><span className={`whitespace-nowrap font-mono ${x.margine !== null && x.margine < 0 ? "text-danger" : ""}`}>{x.margine === null ? "—" : `${eur(x.margine)} €`}</span></span>)}
        </div>
      )}
    </div>
  );
}

export default async function ContoEconomicoPage({ searchParams }: { searchParams: Promise<{ mese?: string; ds?: string }> }) {
  const user = await requireUser();
  if (!can(user, "costi.view")) redirect("/");
  const sp = await searchParams;
  // ?ds=: la tabella del mese mostra quella DS (con il totale Amazon per confronto) e l'andamento dell'anno è della DS
  const ds = dsScelta(sp.ds);
  // senza un mese scelto si apre l'ultimo in cui il margine si legge davvero, non sempre quello appena finito
  const scelto = await meseScelto(sp.mese, ""), appenaFinito = meseSpostato(oggiRoma().slice(0, 7), -1);
  const riga = (c: ContoMese) => (ds ? c.perStation.find((x) => x.chiave === ds) : c.amazon);
  const annoPrimo = (scelto || appenaFinito).slice(0, 4);
  let conti = await contoEconomico(`${annoPrimo}-01`, `${annoPrimo}-12`), mese = scelto;
  if (!mese) {
    mese = ultimoMeseIntero(conti.map((c) => ({ mese: c.mese, riga: riga(c) })), appenaFinito) ?? "";
    // a inizio anno l'ultimo mese intero può essere dell'anno prima
    if (!mese) {
      const prec = String(Number(annoPrimo) - 1), contiPrec = await contoEconomico(`${prec}-01`, `${prec}-12`).catch(() => []);
      mese = ultimoMeseIntero(contiPrec.map((c) => ({ mese: c.mese, riga: riga(c) })), appenaFinito) ?? "";
      if (mese) conti = contiPrec; else mese = appenaFinito;
    }
  }
  const anno = mese.slice(0, 4);
  const senzaDs = await nonAttribuito(Number(anno)).catch(() => null);
  const qui = conti.find((c) => c.mese === mese)!;
  const fuoriConto = righeNonAttribuite(senzaDs, conti);
  // perché si muove il margine di ogni DS rispetto al mese prima (a gennaio serve dicembre dell'anno prima)
  const prima = meseSpostato(mese, -1);
  const contiPerche = prima.slice(0, 4) === anno ? conti : [...(await contoEconomico(prima, prima).catch(() => [])), ...conti];
  const perche = (await percheMargine(contiPerche, mese, ETICHETTA).catch(() => [])).filter((x) => !ds || x.ds === ds);
  const mancanti = [...new Set(qui.perStation.flatMap((r) => [r.ricavi, ...VOCI_COSTO.map((v) => r.costi[v])]).filter((f) => f.valore === null && f.fonte).map((f) => f.fonte))];
  // il file della contabilità lo carica solo chi può: agli altri il collegamento non si mostra
  const carica = can(user, "import.run") && puoAprire(user, "/fatture-amazon/rimborsi/consuntivo");
  return (
    <div className="flex flex-col gap-5">
      <PageHeader pagina="/conto-economico" title="Quanto ci resta"
        subtitle="Il conto economico di Amazon e di GLS: i ricavi del mese meno i costi. È una vista di controllo: i numeri ufficiali restano quelli dei file F.O." />
      {!scelto && mese < appenaFinito && (
        <p className="text-sm">Ti mostro <b>{etichettaMese(mese).toLowerCase()}</b>, l&apos;ultimo mese in cui a {ds ?? "Amazon"} non manca nessuna voce. {etichettaMese(appenaFinito)} non è ancora completo: <Link href={`/conto-economico?mese=${appenaFinito}${ds ? `&ds=${ds}` : ""}`} className="font-semibold text-brand underline">vedilo lo stesso</Link>.</p>
      )}
      <div className="grid gap-3 md:grid-cols-2">
        <Kpi titolo={`Amazon · ${etichettaMese(mese)}`} r={qui.amazon} mese={mese} righe={qui.perStation.filter((x) => x.chiave !== "GLS")} carica={carica} nota="Ricavi = imponibile delle fatture Amazon caricate nel mese." />
        <Kpi titolo={`GLS · ${etichettaMese(mese)}`} r={qui.gls} mese={mese} righe={[]} carica={carica} nota={qui.gls.ricavi.fonte.startsWith("consuntivo") ? "Ricavi e costi dal consuntivo contabile GLS (CDC 5565), staff escluso." : "Ricavi = fattura open book stimata (costi del mese prima + accessori + 7 % + 6,5 %): per questo mese non c'è il consuntivo contabile GLS."} />
      </div>
      <div className="flex flex-wrap items-end gap-3 text-sm">
        <SelettoreMese value={mese} href={ds ? `/conto-economico?ds=${ds}` : "/conto-economico"} />
        <Link href="/conto-economico/rotta" className="btn-primary">Quanto costa una rotta</Link>
        <Link href="/costi/fine-mese" className="btn-secondary">Costi a fine mese (fogli F.O.)</Link>
        <Link href="/costi/gls" className="btn-secondary">Costo del personale GLS</Link>
      </div>
      <AvvisiMese mese={mese} domini={["fatturato", "presenze-sic", "presenze-std", "presenze-gls", "carburante", "pedaggi", "consuntivo", "adit"]} cosa="ricavi, costi e margine"
        altro={[
          ...(mancanti.length ? [mancanti.length === 1 ? "nel conto manca 1 dato" : `nel conto mancano ${mancanti.length} dati`] : []),
          ...(qui.personaleFuori.length ? [`costo del personale senza station, fuori dai totali: ${eur(qui.personaleFuori.reduce((t, x) => t + x.importo, 0))} €`] : []),
        ]}>
        {mancanti.length > 0 && (
          <div>
            <b>Dati mancanti per {etichettaMese(mese)}</b>
            <ul className="mt-1 list-disc pl-5">{mancanti.map((m) => <li key={m}>{m}</li>)}</ul>
          </div>
        )}
        {qui.personaleFuori.length > 0 && (
          <p>Costo del personale senza DS, fuori da tutte le righe e dal totale Amazon: {qui.personaleFuori.map((x, i) => (
            <span key={`${x.pop}|${x.fonte}|${x.ds}`}>{i > 0 && ", "}{x.pop} {x.ds || "senza DS"} {eur(x.importo)} € ({x.fonte === "consuntivo" ? <Link className="underline" href={`/costi/consuntivo?mese=${x.pop === "SIC" ? meseSpostato(mese, -1) : mese}`}>consuntivo</Link> : x.fonte})</span>
          ))}. Nel consuntivo sono persone della paga (SIC) o dell&apos;ADIT (STD) non abbinate a una DS: completa l&apos;anagrafica dei costi. Nella contabilità sono voci senza DS.</p>
        )}
      </AvvisiMese>
      <FiltroDs base="/conto-economico" parametri={{ mese }} attiva={ds} ancora="#per-ds" />
      <SchedePagina schede={[{ id: "mese", label: `${etichettaMese(mese)} per DS` }, { id: "anno", label: `Andamento ${anno}${ds ? ` · ${ds}` : ""}` }]} />
      <section id="per-ds" data-scheda="mese" className="card scroll-mt-28 overflow-x-auto p-4 md:p-5">
        <h2 className="mb-1 text-[19px] font-semibold">{etichettaMese(mese)} per DS (€, IVA esclusa)<Guida cosa={"Per ogni station e per GLS i ricavi, i costi per voce e il margine del mese."} da={"Ricavi: le fatture Amazon. GLS: nei mesi con il consuntivo contabile (file «FO PER VALERIO», CDC 5565) ricavi e costi vengono da lì, staff escluso, con pedaggi, ZTL e parcheggi spostati dagli automezzi nelle loro voci (decisione del titolare del 16/12/2026); negli altri mesi fattura open book stimata e costi salvati in Costo del personale GLS. Personale: il consuntivo contabile dove c'è, poi il consuntivo riconciliato in Costo del personale Amazon → Consuntivo (ADIT e payroll entrano solo dopo «Salva riconciliazione»: se sono caricati ma non salvati vale ancora la stima), altrimenti la stima salvata in Costo del personale Amazon; è la stessa regola del Cruscotto, SIC e STD scelti ciascuno per conto suo. Mezzi: per Amazon il consuntivo contabile (noleggi, servizi, danni e multe) nei mesi in cui c'è, altrimenti i canoni dei mezzi del sito, come nel Cruscotto; per GLS canoni e danni. Carburante (DS Amazon): la stessa regola di Rimborsi: il consuntivo contabile se c'è, altrimenti i rifornimenti Q8 fino all'ultimo giorno in fattura (per un mese chiuso è il mese intero), altrimenti l'elaborazione Q8 del mese; per GLS l'elaborazione Q8. Pedaggi e Area C: per Amazon tutto il totale Telepass del mese (pedaggi, Area C e le altre voci pagate con il Telepass) oppure il consuntivo contabile; per GLS i pedaggi e la ZTL della contabilità, dove c'è. Parcheggi: il consuntivo contabile oppure Costo del personale Amazon → Parametri."} come={"Margine = ricavi − somma dei costi. Il canone di ogni mezzo conta in proporzione ai giorni passati nella station."} perche={"Per vedere quale station guadagna e quale no, con quello che il sito ha già."} /></h2>
        <p className="mb-3 text-xs text-ink-muted">Accanto alla DS lo stato del mese: <b>parziale</b> = fatture solo fino al giorno indicato, <b>manca</b> = una voce non c&apos;è (passa sopra per sapere quale), <b>stima</b> = c&apos;è una voce stimata. Con un mese parziale o una voce mancante il margine è <b>provvisorio</b> (≈, in grigio, senza %): non si confronta con i mesi chiusi. Sotto ogni costo, in piccolo, il suo peso in % sui ricavi della stessa riga. Tocca un numero per aprire la pagina da cui viene; col mouse sopra vedi anche la fonte. — = dato mancante.</p>
        <table className="table-base text-sm">
          <thead><tr><th>DS</th><th className="text-right">Ricavi</th>{VOCI_COSTO.map((v) => <th key={v} className="text-right">{COLONNA[v]}</th>)}<th className="text-right">Costi</th><th className="text-right">Margine</th><th className="text-right">%</th></tr></thead>
          <tbody>
            {[...qui.perStation.filter((r) => r.chiave !== "GLS" && (!ds || r.chiave === ds)), qui.amazon, ...(ds ? [] : [qui.gls])].map((r) => (
              <tr key={r.chiave} className={r.chiave === "Amazon" || r.chiave === "GLS" ? "font-semibold" : ""}>
                <td>{r.chiave === "Amazon" ? "Totale Amazon" : r.chiave}{(() => { const i = infoRiga(r, mese); return i && i.stato !== "definitivo" ? <BadgeDato info={{ ...i, periodo: i.stato === "parziale" ? i.periodo : undefined }} className="ml-1" /> : null; })()}</td><Cella f={r.ricavi} href={fonteCella("ricavi", r.chiave, mese)} />{VOCI_COSTO.map((v) => <Cella key={v} f={r.costi[v]} base={r.ricavi.valore} href={r.chiave === "Amazon" ? undefined : fonteCella(v, r.chiave, mese)} />)}
                <td className="text-right font-mono">{eur(r.totaleCosti)}<Quota valore={r.totaleCosti} base={r.ricavi.valore} su="" className="block" /></td><Margine r={r} />
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      {perche.length > 0 && (
        <div data-scheda="mese">
        <Esplodi id="perche" titolo={`Perché si muove il margine: ${etichettaMese(mese)} contro ${etichettaMese(prima).toLowerCase()}`} riassunto={riassuntoPerche(perche)}>
          <p className="mb-2 text-xs text-ink-muted"><Guida cosa="Per ogni DS una frase sul perché il margine è salito o sceso rispetto al mese prima, con i due motivi più grandi che lo spingono da quella parte e, se pesa, quello che spinge al contrario." da="Gli stessi numeri della tabella sopra (Conto economico) e le rotte fatturate di Fatturato, per i due mesi." come="Differenza del margine = effetto rotte (rotte in più o in meno × margine per rotta del mese prima) + effetto ricavo per rotta (rotte di questo mese × differenza del ricavo per rotta) − per ogni voce di costo le rotte di questo mese × differenza del costo per rotta. I pezzi sommati danno esattamente la differenza; nella frase vanno i due più grandi nel verso del margine e, a parte, il più grande in senso contrario. Si scrive solo se tutti e due i mesi sono completi." perche="Per sapere subito se il margine si muove per il volume, per il prezzo o per un costo, senza rifare i conti." /> Frasi scritte dal sito solo con i dati: ogni pezzo è un conto che si rifà a mano. Apri la DS per vedere tutti i pezzi; «stima» = in uno dei due mesi qualche costo è stimato.</p>
          <ul className="flex flex-col gap-2 text-sm">
            {perche.map((x) => (
              <li key={x.ds}>
                {x.spiegazione ? (
                  <details>
                    <summary className="cursor-pointer">{x.spiegazione.frase}{x.stima && <span className="badge-neutral ml-1">stima</span>}</summary>
                    <table className="table-base mt-1 text-xs">
                      <thead><tr><th>Pezzo</th><th className="text-right">Effetto sul margine (€)</th></tr></thead>
                      <tbody>
                        {x.spiegazione.pezzi.map((p) => <tr key={p.chiave}><td>{p.testo}</td><td className="text-right font-mono">{eur(Math.round(p.effetto))}</td></tr>)}
                        <tr className="font-semibold"><td>Differenza del margine ({eur(Math.round(x.spiegazione.prima))} → {eur(Math.round(x.spiegazione.dopo))})</td><td className="text-right font-mono">{eur(Math.round(x.spiegazione.delta))}</td></tr>
                      </tbody>
                    </table>
                    <Link className="text-xs underline" href={`/conto-economico?mese=${mese}&ds=${x.ds}#per-ds`}>Apri i numeri di {x.ds}</Link>
                  </details>
                ) : <span className="text-ink-muted">{x.ds}: la frase non si scrive, {x.motivo}.</span>}
              </li>
            ))}
          </ul>
        </Esplodi>
        </div>
      )}
      {(fuoriConto.length > 0 || senzaDs === null) && (
        <div data-scheda="mese">
        <Esplodi id="non-attribuito" titolo={`Non attribuito: costi Amazon senza una station (${anno})`} riassunto={riassuntoNonAttribuito(fuoriConto, mese, senzaDs !== null)}>
          <p className="text-xs text-ink-muted"><Guida cosa="I costi Amazon che non hanno una station: non entrano in nessuna riga qui sopra né nel totale Amazon." da="Il consuntivo contabile caricato in Rimborsi (CDC 5569, righe senza DS); nei mesi in cui il personale non viene da lì, il consuntivo o la stima di Costo del personale Amazon, per le persone senza una station." come="Contabilità: somma di accantonato ed effettivo delle righe senza DS, mese per mese; Agicom non c'è, si divide già sulle 7 station. «Di cui personale» e «di cui furgoni» sono le cifre che il Cruscotto scrive in «Non attribuito»; il resto della riga sono altri costi." perche="Restano visibili, senza assegnarle d'ufficio a una DS (titolare 15/12/2026): sono soldi veri che il conto per DS non vede." /> Costi veri che non hanno una station: il sito li mostra e non li assegna.</p>
          {senzaDs === null && <p className="mt-2 text-sm text-danger">In questo momento la contabilità non si legge: l&apos;importo delle sue righe manca e può mancare qualche mese. Ricarica la pagina.</p>}
          {fuoriConto.length > 0 && <div className="overflow-x-auto">
          <table className="table-base mt-2 text-sm">
            <thead><tr><th>Mese</th><th>Da dove arriva</th><th className="text-right">Importo</th><th className="text-right">Di cui personale</th><th className="text-right">Di cui furgoni</th><th className="text-right">Righe</th><th>Cosa c&apos;è dentro</th></tr></thead>
            <tbody>{fuoriConto.map((x, i) => (
              <tr key={i} className={x.mese === mese ? "bg-warn-soft font-semibold" : ""}><td>{etichettaMese(x.mese)}</td>
                <td>{x.pop === null ? "contabilità" : x.fonte === "consuntivo" ? <Link className="underline" href={`/costi/consuntivo?mese=${x.pop === "SIC" ? meseSpostato(x.mese, -1) : x.mese}`}>consuntivo del personale</Link> : `${x.fonte} del personale`}</td>
                <td className="text-right font-mono">{euro2(x.importo)}</td><td className="text-right font-mono">{euro2(x.personale)}</td><td className="text-right font-mono">{euro2(x.furgoni)}</td><td className="text-right font-mono">{x.righe ?? "—"}</td>
                <td className="text-xs">{x.pop === null ? x.tipologie.join(", ") || "—" : `${x.pop === "SIC" ? "dipendenti" : "somministrati"} senza una station: completa l'anagrafica dei costi`}</td></tr>
            ))}
              <tr className="font-semibold"><td>Totale {anno}</td><td /><td className="text-right font-mono">{euro2(senzaDs === null ? null : fuoriConto.reduce((t, x) => t + (x.importo ?? 0), 0))}</td><td className="text-right font-mono">{euro2(fuoriConto.reduce((t, x) => t + x.personale, 0))}</td><td className="text-right font-mono">{euro2(fuoriConto.reduce((t, x) => t + (x.furgoni ?? 0), 0))}</td><td className="text-right font-mono">{senzaDs === null ? "—" : fuoriConto.reduce((t, x) => t + (x.righe ?? 0), 0)}</td><td /></tr>
            </tbody>
          </table>
          </div>}
        </Esplodi>
        </div>
      )}
      {ds ? (
        <section data-scheda="anno" className="card overflow-x-auto p-4 md:p-5">
          <h2 className="mb-1 text-[19px] font-semibold">Andamento {anno} di {ds} (€)<Guida cosa={`Mese per mese ricavi, costi per voce e margine di ${ds}.`} da={"Le stesse fonti della tabella del mese: fatture Amazon, costi del personale, canoni dei mezzi, fatture Q8, file Telepass e consuntivo contabile."} come={"Margine = ricavi − costi. Tocca un numero per la sua fonte; tocca il mese per aprirlo."} perche={"Per seguire una DS sola durante l'anno."} /></h2>
          <p className="mb-3 text-xs text-ink-muted">Sotto ogni costo, in piccolo, il suo peso in % sui ricavi dello stesso mese.</p>
          <table className="table-base text-sm">
            <thead><tr><th>Mese</th><th className="text-right">Ricavi</th>{VOCI_COSTO.map((v) => <th key={v} className="text-right">{COLONNA[v]}</th>)}<th className="text-right">Costi</th><th className="text-right">Margine</th><th className="text-right">%</th></tr></thead>
            <tbody>
              {conti.map((c) => ({ c, r: c.perStation.find((x) => x.chiave === ds) })).filter(({ r }) => r && (r.ricavi.valore !== null || r.totaleCosti > 0)).map(({ c, r }) => (
                <tr key={c.mese} className={c.mese === mese ? "bg-brand-light" : ""}>
                  <td><Link className="underline" href={`/conto-economico?mese=${c.mese}&ds=${ds}`}>{etichettaMese(c.mese)}</Link></td>
                  <Cella f={r!.ricavi} href={fonteCella("ricavi", ds, c.mese)} />{VOCI_COSTO.map((v) => <Cella key={v} f={r!.costi[v]} base={r!.ricavi.valore} href={fonteCella(v, ds, c.mese)} />)}
                  <td className="text-right font-mono">{eur(r!.totaleCosti)}<Quota valore={r!.totaleCosti} base={r!.ricavi.valore} su="" className="block" /></td><Margine r={r!} />
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ) : (
      <section data-scheda="anno" className="card overflow-x-auto p-4 md:p-5">
          <h2 className="mb-1 text-[19px] font-semibold">Andamento {anno} (€)<Guida cosa={"Mese per mese ricavi, costi e margine di Amazon e di GLS."} da={"Le stesse fonti della tabella del mese: fatture Amazon, costi del personale, canoni dei mezzi, fatture Q8, file Telepass e consuntivo contabile."} come={"Margine = ricavi − costi. Compaiono solo i mesi che hanno ricavi Amazon o costi GLS."} perche={"Per seguire come cambia il margine durante l'anno."} /></h2>
          <p className="mb-3 text-xs text-ink-muted">Sotto i costi, in piccolo, il loro peso in % sui ricavi dello stesso mese: Amazon sui ricavi Amazon, GLS sui ricavi GLS.</p>
          <table className="table-base text-sm">
            <thead><tr><th>Mese</th><th className="text-right">Amazon ricavi</th><th className="text-right">Amazon costi</th><th className="text-right">Amazon margine</th><th className="text-right">%</th><th className="text-right">GLS ricavi</th><th className="text-right">GLS costi</th><th className="text-right">GLS margine</th><th className="text-right">%</th></tr></thead>
            <tbody>
              {conti.filter((c) => c.amazon.ricavi.valore !== null || c.gls.totaleCosti > 0).map((c) => (
                <tr key={c.mese} className={c.mese === mese ? "bg-brand-light" : ""}>
                  <td><Link className="underline" href={`/conto-economico?mese=${c.mese}`}>{etichettaMese(c.mese)}</Link></td>
                  <Cella f={c.amazon.ricavi} /><td className="text-right font-mono">{eur(c.amazon.totaleCosti)}<Quota valore={c.amazon.totaleCosti} base={c.amazon.ricavi.valore} su="" className="block" /></td><Margine r={c.amazon} />
                  <Cella f={c.gls.ricavi} /><td className="text-right font-mono">{eur(c.gls.totaleCosti)}<Quota valore={c.gls.totaleCosti} base={c.gls.ricavi.valore} su="" className="block" /></td><Margine r={c.gls} />
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-2 text-xs text-ink-muted">Personale Amazon, con la stessa regola del Cruscotto: prima il consuntivo contabile, poi il consuntivo riconciliato in Costo del personale Amazon (ADIT, payroll), poi la stima salvata. Il costo SIC del mese è la busta pagata il 27 di quel mese. I mezzi Amazon sono il consuntivo contabile (noleggi, servizi, danni e multe) dove il mese c&apos;è; negli altri mesi i canoni del sito, ogni furgone per i giorni a noleggio nella station (gli stessi della tabella per noleggiatore), senza danni, officine e multe.</p>
        </section>
      )}
    </div>
  );
}
