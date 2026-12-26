import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { PageHeader, EmptyState } from "@/components/ui";
import { Guida } from "@/components/Guida";
import { BadgeDato } from "@/components/BadgeDato";
import { vistaStazioni } from "@/lib/costoPacco/dati";
import { sensibilita } from "@/lib/costo-pacco/calcolo";
import { DS_FATTURATO } from "@/domain/fatture/fatturato";
import { ThSpiegato } from "@/components/ThSpiegato";
import { Quota, fmtQuota, quota } from "@/components/Quota";
import { riepilogoMese } from "@/domain/costoPacco/voci";
import { EsportaExcel } from "@/components/EsportaExcel";
import { Esplodi } from "@/components/Esplodi";
import { AnnoPrima } from "@/components/AnnoPrima";
import { annoScelto, apriAnno } from "@/domain/annoDaAprire";
import { oggiRoma } from "@/lib/compliance/dati";
import { giorniDalGiro, pacchiFermi, quantoFa } from "@/domain/costoPacco/giroFermo";
import { BarreClassifica } from "@/components/panoramica/Grafici";
import { GraficoCpp } from "./Grafico";
import { VISTE, vistaValida, eur, cpp, int, etichettaPeriodo, dataIt } from "./comune";

export const dynamic = "force-dynamic";
export const metadata = { title: "Costo di un pacco Amazon — FleetDSP" };

const ETICHETTA_CAT: Record<string, string> = { personale: "Personale", mezzi: "Furgoni", carburante: "Carburante", pedaggi: "Pedaggi", parcheggi: "Parcheggi", altri: "Altri" };

type Somme = { costo: number; ricavo: number; spediti: number; consegnati: number; rotte: number };
const div = (a: number, b: number) => (b ? a / b : null);
const pctConsegnati = (r: { spediti: number; consegnati: number }) => (r.spediti ? `${((r.consegnati / r.spediti) * 100).toLocaleString("it-IT", { maximumFractionDigits: 1, useGrouping: "always" })} %` : "—");
const maiuscola = (s: string) => `${s[0]?.toUpperCase() ?? ""}${s.slice(1)}`;

/** Titoli di colonna con la «i», uguali nelle tre tabelle della pagina (mese, da inizio anno, tutti i periodi). */
const TH = {
  ds: <ThSpiegato cosa="La station. «Totale» = tutte le station Amazon insieme." come="DLZ3 è contata in DLZ2, DVN5 e DVN6 in DVN1, come nelle fatture." da="Il portale Amazon.">Station</ThSpiegato>,
  spediti: <ThSpiegato className="text-right" cosa="I pacchi affidati ai nostri autisti." come="Somma dei giorni del periodo." da="Il portale Amazon.">Affidati</ThSpiegato>,
  consegnati: <ThSpiegato className="text-right" cosa="Quanti dei pacchi affidati sono stati consegnati." come="Consegnati ÷ affidati." da="Il portale Amazon.">Consegnati</ThSpiegato>,
  rotte: <ThSpiegato className="text-right" cosa="Rotte pagate da Amazon nel periodo." come="Si contano come in Fatturato: del same day, ogni giorno, il giro del mattino più il maggiore dei due del pomeriggio." da="Le fatture Amazon.">Rotte</ThSpiegato>,
  costi: <ThSpiegato className="text-right" cosa="Tutti i costi Amazon del periodo, senza IVA: personale, furgoni, carburante, pedaggi, parcheggi, altri." come="Sono i costi di «Quanto ci resta», divisi sui giorni secondo i pacchi affidati." da="La contabilità dove c'è, altrimenti le stime.">Costi €</ThSpiegato>,
  cpp: <ThSpiegato className="text-right" cosa="Quanto ci costa ogni pacco affidato." come="Costi ÷ pacchi affidati." da="«Quanto ci resta» e portale Amazon.">Costo per affidato</ThSpiegato>,
  cppConsegnato: <ThSpiegato className="text-right" cosa="Quanto ci costa ogni pacco consegnato davvero." come="Costi ÷ pacchi consegnati: è un po' più alto del costo per affidato." da="«Quanto ci resta» e portale Amazon.">Costo per consegnato</ThSpiegato>,
  fatturato: <ThSpiegato className="text-right" cosa="Quanto ci paga Amazon per ogni pacco affidato." come="Fatturato dei giorni del periodo ÷ pacchi affidati. «—» finché le fatture non coprono il periodo." da="Fatture Amazon e portale Amazon.">Fatturato per affidato</ThSpiegato>,
  fatturatoConsegnato: <ThSpiegato className="text-right" cosa="Quanto ci paga Amazon per ogni pacco consegnato davvero." come="Fatturato dei giorni del periodo ÷ pacchi consegnati. «—» finché le fatture non coprono il periodo." da="Fatture Amazon e portale Amazon.">Fatturato per consegnato</ThSpiegato>,
  margine: <ThSpiegato className="text-right" cosa="Quanto resta su ogni pacco affidato. In rosso se si perde." come="Fatturato per affidato − costo per affidato. In piccolo, quanto pesa sul fatturato." da="Fatture, «Quanto ci resta» e portale Amazon.">Resta per pacco</ThSpiegato>,
};

/** Un numero grande della testa: tutto il riquadro porta alla sezione che lo spiega (un collegamento a una sezione chiusa la apre). */
function Numero({ etichetta, valore, sotto, href, tono = "", className = "" }: { etichetta: string; valore: string; sotto?: React.ReactNode; href: string; tono?: string; className?: string }) {
  return (
    <a href={href} className={`rounded-control border border-line bg-surface p-3 hover:bg-surface-sunken ${className}`}>
      <span className="block text-xs font-semibold leading-snug text-ink-muted">{etichetta}</span>
      <span className={`block text-[26px] font-semibold leading-tight tracking-tight tabular-nums ${tono}`}>{valore}</span>
      {sotto && <span className="block text-xs text-ink-muted">{sotto}</span>}
    </a>
  );
}

/** Station per station con il totale: gli stessi cinque numeri della testa, per un mese o da inizio anno. */
function TabellaStation({ righe, totale, conRicavi, scelta, href }: {
  righe: (Somme & { stazione: string; voci?: string })[]; totale: Somme;
  /** false = le fatture non arrivano ancora alla fine del periodo: rotte, fatturato e margine restano «—» */
  conRicavi: boolean; scelta: string; href: (ds: string) => string;
}) {
  const celle = (r: Somme & { voci?: string }) => {
    const m = conRicavi ? div(r.ricavo - r.costo, r.spediti) : null;
    return (
      <>
        <td className="text-right font-mono">{int(r.spediti)}</td>
        <td className="text-right font-mono">{pctConsegnati(r)}</td>
        <td className="text-right font-mono">{conRicavi ? int(r.rotte) : "—"}</td>
        <td className="text-right font-mono" title={r.voci}>{eur(r.costo)}{conRicavi && <Quota valore={r.costo} base={r.ricavo} su="del fatturato" className="block" />}</td>
        <td className="text-right font-mono">{cpp(div(r.costo, r.spediti))}</td>
        <td className="text-right font-mono">{cpp(div(r.costo, r.consegnati))}</td>
        <td className="text-right font-mono">{cpp(conRicavi ? div(r.ricavo, r.spediti) : null)}</td>
        <td className="text-right font-mono">{cpp(conRicavi ? div(r.ricavo, r.consegnati) : null)}</td>
        <td className={`text-right font-mono ${m != null && m < 0 ? "text-danger" : ""}`}>{cpp(m)}{m != null && <Quota valore={r.ricavo - r.costo} base={r.ricavo} su="del fatturato" className="block" />}</td>
      </>
    );
  };
  return (
    <div className="overflow-x-auto">
      <table className="table-base text-sm">
        <thead><tr>{TH.ds}{TH.spediti}{TH.consegnati}{TH.rotte}{TH.costi}{TH.cpp}{TH.cppConsegnato}{TH.fatturato}{TH.fatturatoConsegnato}{TH.margine}</tr></thead>
        <tbody>{righe.map((r) => <tr key={r.stazione} className={r.stazione === scelta ? "font-semibold" : ""}><td><Link className="underline" href={href(r.stazione)}>{r.stazione}</Link></td>{celle(r)}</tr>)}</tbody>
        <tfoot><tr className="font-semibold"><td>Totale</td>{celle(totale)}</tr></tfoot>
      </table>
    </div>
  );
}

export default async function CostoPaccoPage({ searchParams }: { searchParams: Promise<{ vista?: string; anno?: string; ds?: string; mese?: string }> }) {
  const user = await requireUser();
  if (!can(user, "costi.view")) redirect("/");
  const sp = await searchParams;
  const tipo = vistaValida(sp.vista);
  const ds = DS_FATTURATO.includes(sp.ds ?? "") ? sp.ds! : "";
  const oggi = oggiRoma();
  // senza un anno nell'indirizzo: quello di oggi, o quello prima finché l'anno nuovo non ha un mese completo
  const { anno, dati: { v, vm }, vuoto } = await apriAnno({
    scelto: annoScelto(sp.anno, sp.mese), oggi,
    leggi: async (a) => { const [v, vm] = await Promise.all([vistaStazioni(tipo, `${a}-01-01`, `${a}-12-31`), tipo === "mese" ? null : vistaStazioni("mese", `${a}-01-01`, `${a}-12-31`)]); return { v, vm }; },
    buono: ({ v, vm }) => riepilogoMese((vm ?? v)?.righe ?? []) !== null,
  });

  const testa = <PageHeader pagina="/costo-pacco" title="Costo di un pacco Amazon" subtitle="Quanto ci costa consegnare un pacco Amazon, quanto ci paga Amazon e quanto resta." />;
  if (!v) return <div className="flex flex-col gap-5">{testa}<EmptyState message="Mancano i pacchi di Amazon: arrivano con il giro del portale." /></div>;

  const buone = v.righe.filter((r) => r.completo && r.costiCompleti && r.rotteComplete);
  const totali = buone.filter((r) => r.stazione === "TOTALE");
  const rm = riepilogoMese((vm ?? v).righe, /^\d{4}-\d{2}$/.test(sp.mese ?? "") ? sp.mese : null);
  const nomeM = (m: string) => new Date(`${m}-15T12:00:00Z`).toLocaleDateString("it-IT", { timeZone: "Europe/Rome", month: "long", year: "numeric" });
  const qs = (o: Record<string, string> = {}) => `/costo-pacco?${new URLSearchParams(Object.entries({ vista: tipo, anno, ...(ds ? { ds } : {}), ...(rm ? { mese: rm.mese } : {}), ...o }).filter(([, x]) => x))}`;
  const righe = v.righe.filter((r) => (ds ? r.stazione === ds : true));
  const anno$ = totali.reduce((a, r) => ({ costo: a.costo + r.costo, spediti: a.spediti + r.spediti, consegnati: a.consegnati + r.consegnati }), { costo: 0, spediti: 0, consegnati: 0 });
  const sens = anno$.spediti > 0 ? sensibilita(anno$.costo, anno$.spediti) : null;
  const pct = (x: number) => `${x >= 0 ? "+" : ""}${(x * 100).toLocaleString("it-IT", { maximumFractionDigits: 1, useGrouping: "always" })} %`;
  const completeTutte = v.righe.filter((r) => r.completo && r.costiCompleti);
  const periodi = [...new Set(completeTutte.map((r) => r.periodo))].sort();
  const serie = (ds ? [ds] : ["TOTALE", ...DS_FATTURATO]).map((d) => ({ ds: d, punti: periodi.map((p) => { const r = completeTutte.find((x) => x.periodo === p && x.stazione === d); return { periodo: p, etichetta: etichettaPeriodo(p, tipo, r?.da ?? "", r?.a ?? "").replace(/ \(.*\)$/, ""), costo: r?.cppSpediti ?? null, ricavo: r?.ricavoPerPacco ?? null }; }) })).filter((x) => x.punti.some((p) => p.costo != null));
  const excel = [{ foglio: "Costo per pacco", colonne: [{ name: "Periodo" }, { name: "Dal", date: true }, { name: "Al", date: true }, { name: "DS" }, { name: "Spediti" }, { name: "Consegnati" }, { name: "Rotte fatturate" }, { name: "Pacchi a rotta", numFmt: "0.0" }, { name: "Costi €", numFmt: "#,##0.00" }, ...["personale", "mezzi", "carburante", "pedaggi", "parcheggi", "altri"].map((c) => ({ name: `di cui ${ETICHETTA_CAT[c]} €`, numFmt: "#,##0.00" })), { name: "Ricavi €", numFmt: "#,##0.00" }, { name: "Costo per pacco €", numFmt: "0.000" }, { name: "Costo per consegnato €", numFmt: "0.000" }, { name: "Fatturato per pacco spedito €", numFmt: "0.000" }, { name: "Fatturato per pacco consegnato €", numFmt: "0.000" }, { name: "Margine per pacco €", numFmt: "0.000" }, { name: "Margine % del fatturato", numFmt: "0.0" }, { name: "Costi % del fatturato", numFmt: "0.0" }, { name: "Stato" }],
    righe: righe.map((r) => [r.periodo, r.da, r.a, r.stazione === "TOTALE" ? "Totale" : r.stazione, r.spediti, r.consegnati, r.rotte, r.pacchiPerRotta, r.costo, ...["personale", "mezzi", "carburante", "pedaggi", "parcheggi", "altri"].map((c) => r.costoPerCategoria[c] ?? 0), r.ricavo, r.cppSpediti, r.cppConsegnati, r.ricavoPerPacco, r.ricavoPerPacco != null && r.consegnati ? r.ricavo / r.consegnati : null, r.marginePerPacco, r.ricavoPerPacco != null ? quota(r.ricavo - r.costo, r.ricavo) : null, r.ricavoPerPacco != null ? quota(r.costo, r.ricavo) : null, !r.completo ? "periodo incompleto" : !r.costiCompleti ? "costi incompleti" : !r.rotteComplete ? "fatture da arrivare" : "completo"]) }];
  const bottoneExcel = <EsportaExcel nome={`costo-per-pacco-${anno}-${tipo}${ds ? `-${ds}` : ""}.xlsx`} fogli={excel} />;
  const giorniVecchi = giorniDalGiro(v.ultimo?.creatoIl, oggiRoma());
  const nomeVista = VISTE.find((x) => x.id === tipo)?.label ?? tipo;

  // ── la testa: i cinque numeri del mese scelto (di tutte le station, o della station scelta) e le barre per station ──
  const rigaDs = rm && ds ? rm.perDs.find((r) => r.stazione === ds) ?? null : null;
  const riga = rm ? rigaDs ?? rm.riga : null;
  const ytd = rm ? (rigaDs ? rm.ytdPerDs.find((r) => r.stazione === ds) ?? rm.ytd : rm.ytd) : null;
  const perimetro = rigaDs ? ds : "tutte le station";
  const conRicavi = !!riga?.rotteComplete;
  const pieno = !!riga && riga.completo && riga.costiCompleti && riga.rotteComplete;
  const margine = riga && conRicavi ? div(riga.ricavo - riga.costo, riga.spediti) : null;
  const periodoYtd = rm && rm.inclusi.length ? `${nomeM(rm.inclusi[0]).split(" ")[0]}–${nomeM(rm.inclusi.at(-1)!)}` : null;
  // il grafico: margine per pacco di ogni station; finché le fatture del mese non sono arrivate tutte, solo il costo per pacco
  const conMargine = !!rm?.riga.rotteComplete;
  const valoreBarra = (r: Somme) => (conMargine ? div(r.ricavo - r.costo, r.spediti) : div(r.costo, r.spediti));
  const costiDs = (rm?.perDs ?? []).map((r) => ({ ds: r.stazione, x: div(r.costo, r.spediti) })).filter((c): c is { ds: string; x: number } => c.x !== null).sort((a, b) => a.x - b.x);
  // totale dei periodi completi della tabella lunga: stessa regola del «da inizio anno» (somma di costi, ricavi e pacchi, poi si divide)
  const daSommare = buone.filter((r) => r.stazione === (ds || "TOTALE"));
  const somma = daSommare.reduce<Somme>((a, r) => ({ costo: a.costo + r.costo, ricavo: a.ricavo + r.ricavo, spediti: a.spediti + r.spediti, consegnati: a.consegnati + r.consegnati, rotte: a.rotte + r.rotte }), { costo: 0, ricavo: 0, spediti: 0, consegnati: 0, rotte: 0 });
  const serieTesta = serie.find((s) => s.ds === (ds || "TOTALE"))?.punti.filter((p) => p.costo != null) ?? [];
  const pill = (attivo: boolean, tratteggio = false) => `inline-flex min-h-10 shrink-0 items-center whitespace-nowrap rounded-full border px-3.5 py-1 text-sm font-semibold ${attivo ? "border-brand bg-brand-light text-brand" : tratteggio ? "border-dashed border-[#d5dbe3] bg-surface-raised text-ink-muted hover:border-brand" : "border-[#d5dbe3] bg-surface-raised text-ink hover:border-brand hover:text-brand"}`;

  return (
    <div className="flex flex-col gap-5">
      {testa}
      <AnnoPrima vuoto={vuoto} anno={anno} href={qs({ anno: vuoto ?? "", mese: "" })} />

      {pacchiFermi(v.copertura.a, oggiRoma()) && (
        <details className="rounded-control bg-warn-soft px-4 py-2.5 text-sm text-warn">
          <summary className="cursor-pointer">I pacchi arrivano fino al {v.copertura.a.split("-").reverse().join("/")}{giorniVecchi !== null ? ` e l'ultimo giro del portale è di ${quantoFa(giorniVecchi)}` : " e non risulta nessun giro del portale"}: {user.fuoriMenu?.includes("/portale-amazon") ? "serve il giro del portale, chiedilo a chi lo segue" : "fai il giro del portale"}.</summary>
          <p className="mt-1.5">{user.fuoriMenu?.includes("/portale-amazon") ? "Il giro si fa in Rotte fatte." : <>Il giro si fa in <Link className="underline" href="/portale-amazon#giro">Rotte fatte</Link>.</>} Se passano più di 60 giorni tra due giri si perdono delle rotte.</p>
        </details>
      )}
      {v.mesiSenzaPersonale.length > 0 && (
        <details className="rounded-control bg-warn-soft px-4 py-2.5 text-sm text-warn">
          <summary className="cursor-pointer">Manca una parte del costo del personale: {v.mesiSenzaPersonale.map(nomeM).join(", ")}.</summary>
          <p className="mt-1.5">In quei mesi il costo per pacco è troppo basso: restano fuori dai confronti e dall&apos;anno.</p>
        </details>
      )}

      {rm && riga ? (
        <section className="card p-4 md:p-5" aria-label={`Costo per pacco di ${nomeM(rm.mese)}`}>
          <h2 className="mb-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[19px] font-semibold">
            <span>{maiuscola(nomeM(rm.mese))} · {perimetro}<Guida cosa="Quanto ci costa un pacco, quanto ce lo paga Amazon e quanto resta. Sotto, le station a confronto." da="Pacchi: il portale Amazon. Costi: «Quanto ci resta». Fatturato e rotte: le fatture Amazon." come="Costi e fatturato si dividono per i pacchi affidati o per quelli consegnati. La pagina si apre sull'ultimo mese completo. L'anno somma solo i mesi completi, poi divide." perche="Per vedere subito se il pacco rende, e dove costa di più." /></span>
            <BadgeDato info={{ stato: pieno ? "definitivo" : "parziale", periodo: nomeM(rm.mese), fonte: "portale Amazon, fatture e «Quanto ci resta»", nota: "Nei mesi senza la contabilità i costi del personale e dei furgoni sono una stima." }} />
          </h2>
          {!pieno && <p className="mb-2 text-xs text-warn">Mese non completo: {[!riga.completo ? "mancano i pacchi di alcuni giorni" : null, !riga.costiCompleti ? "manca una parte del costo del personale, quindi il costo per pacco è troppo basso" : null, !riga.rotteComplete ? "quanto paga Amazon e quanto resta si vedono quando arrivano tutte le fatture" : null].filter(Boolean).join("; ")}.</p>}
          {ds && !rigaDs && <p className="mb-2 text-xs text-ink-muted">{ds} non ha pacchi in questo mese: i numeri sono di tutte le station.</p>}
          <div className="grid grid-cols-2 gap-2 lg:grid-cols-5">
            <Numero href="#mese" etichetta="Costo per pacco affidato" valore={cpp(div(riga.costo, riga.spediti))} sotto={conRicavi ? fmtQuota(quota(riga.costo, riga.ricavo)) : undefined} />
            <Numero href="#mese" etichetta="Costo per pacco consegnato" valore={cpp(div(riga.costo, riga.consegnati))} />
            <Numero href="#mese" etichetta="Fatturato per pacco affidato" valore={cpp(conRicavi ? div(riga.ricavo, riga.spediti) : null)} sotto={conRicavi ? undefined : "mancano ancora delle fatture"} />
            <Numero href="#mese" etichetta="Fatturato per pacco consegnato" valore={cpp(conRicavi ? div(riga.ricavo, riga.consegnati) : null)} sotto={conRicavi ? undefined : "mancano ancora delle fatture"} />
            <Numero href="#mese" className="max-lg:col-span-2" etichetta="Resta per pacco affidato" valore={cpp(margine)} tono={margine == null ? "" : margine < 0 ? "text-danger" : "text-ok"}
              sotto={conRicavi ? <><b>{fmtQuota(quota(riga.ricavo - riga.costo, riga.ricavo))}</b> · per consegnato <b>{cpp(div(riga.ricavo - riga.costo, riga.consegnati))}</b></> : "mancano ancora delle fatture"} />
          </div>
          <p className="mt-2 text-sm text-ink-muted">{int(riga.spediti)} pacchi affidati, {pctConsegnati(riga)} consegnati{conRicavi && `, ${int(riga.rotte)} rotte fatturate`}</p>
          <a href="#anno" className="mt-1 block rounded-control py-1 text-sm hover:bg-surface-sunken">
            {ytd && periodoYtd ? <>Da inizio anno ({periodoYtd}) un pacco costa <b>{cpp(ytd.cpp)}</b>, Amazon paga <b>{cpp(ytd.ricavoPerPacco)}</b>, resta <b>{cpp(ytd.marginePerPacco)}</b>{quota(ytd.ricavo - ytd.costo, ytd.ricavo) != null ? <> ({fmtQuota(quota(ytd.ricavo - ytd.costo, ytd.ricavo))})</> : null}</> : <>Nel {anno} non c&apos;è un mese completo.</>}
            <span aria-hidden className="ml-1 text-ink-muted">›</span>
          </a>
          {rm.inArrivo && rm.inArrivo.mese !== rm.mese && <p className="mt-1 text-xs text-ink-muted">{maiuscola(nomeM(rm.inArrivo.mese))}, tutte le station: un pacco costa {cpp(rm.inArrivo.cpp)}. Mancano ancora delle fatture. <Link className="underline" href={qs({ mese: rm.inArrivo.mese })}>Apri il mese</Link></p>}

          {rm.perDs.length > 0 && (
            <figure className="mt-4">
              <figcaption className="mb-2 text-sm font-semibold">{conMargine ? "Quanto resta per pacco" : "Quanto costa un pacco"}, station per station{conMargine ? null : <span className="font-normal text-ink-muted"> (quanto resta si vede quando arrivano tutte le fatture)</span>}</figcaption>
              <BarreClassifica formato="euro3" descrizione={`${conMargine ? "Quanto resta" : "Costo"} per pacco di ${nomeM(rm.mese)}, una barra per station.`}
                riferimento={valoreBarra(rm.riga) != null ? { valore: valoreBarra(rm.riga)!, nome: "Tutte le station" } : undefined}
                righe={rm.perDs.map((r) => ({ nome: r.stazione, valore: valoreBarra(r), href: qs({ ds: r.stazione }), spento: !!rigaDs && r.stazione !== ds, dopo: conMargine && div(r.costo, r.spediti) != null ? `costo ${cpp(div(r.costo, r.spediti))}` : undefined, nota: `${r.stazione}: costo per pacco ${cpp(div(r.costo, r.spediti))}${conMargine ? `, fatturato per pacco ${cpp(div(r.ricavo, r.spediti))}` : ""}. Tocca per vedere i numeri della station.` }))} />
              {rigaDs && <p className="mt-1.5 text-xs text-ink-muted"><Link className="underline" href={qs({ ds: "" })}>Vedi tutte le station</Link></p>}
            </figure>
          )}

          <nav aria-label="Scegli il mese" className="mt-4 flex items-center gap-1.5 overflow-x-auto py-1 [scrollbar-width:none] print:hidden max-sm:flex-nowrap sm:flex-wrap [&::-webkit-scrollbar]:hidden">
            <span className="mr-1 shrink-0 text-xs font-semibold uppercase tracking-wide text-ink-muted">Mese</span>
            {rm.mesi.map((x) => <Link key={x.mese} href={qs({ mese: x.mese })} aria-current={x.mese === rm.mese ? "true" : undefined} className={pill(x.mese === rm.mese, !x.completo)} title={x.completo ? "mese completo" : "mancano ancora pacchi, costi o fatture"}>{nomeM(x.mese).slice(0, 3)}</Link>)}
          </nav>
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line pt-3 text-xs text-ink-muted">
            {bottoneExcel}
            <span>Senza IVA. Tratteggiati i mesi non completi. <a className="underline" href="#comandi">Cambia anno o station</a></span>
          </div>
        </section>
      ) : (
        <section className="card p-4 text-sm md:p-5">
          <p>Nel {anno} non c&apos;è {anno < oggi.slice(0, 4) ? "" : "ancora "}un mese con tutti i pacchi, i costi e le fatture. <Link className="underline" href={qs({ anno: String(Number(anno) - 1) })}>Vedi il {Number(anno) - 1}</Link></p>
          <div className="mt-3">{bottoneExcel}</div>
        </section>
      )}

      {rm && (
        <Esplodi id="mese" titolo={`${maiuscola(nomeM(rm.mese))}: station per station`} riassunto={costiDs.length > 1 ? <>Un pacco costa da <b>{cpp(costiDs[0].x)}</b> ({costiDs[0].ds}) a <b>{cpp(costiDs.at(-1)!.x)}</b> ({costiDs.at(-1)!.ds})</> : <>{int(rm.riga.spediti)} pacchi affidati</>}>
          <p className="mb-2 text-sm text-ink-muted">Tocca una station per vedere in testa i suoi numeri.<Guida cosa="Gli stessi numeri di sopra, station per station." da="Pacchi: il portale Amazon. Costi: «Quanto ci resta». Fatturato e rotte: le fatture Amazon." come="Ogni riga divide i costi e il fatturato della station per i suoi pacchi. Il totale somma tutto e poi divide." perche="Per capire quale station tira su o giù il numero del mese." /> {!rm.riga.rotteComplete && <span className="text-warn">Mancano ancora delle fatture: rotte, fatturato e quanto resta non si vedono.</span>}</p>
          <TabellaStation righe={rm.perDs.map((r) => ({ ...r, voci: Object.entries(r.costoPerCategoria).map(([k, x]) => `${ETICHETTA_CAT[k] ?? k}: ${eur(x)} € (${fmtQuota(quota(x, r.costo), "del costo")})`).join("\n") }))} totale={rm.riga} conRicavi={rm.riga.rotteComplete} scelta={ds} href={(d) => qs({ ds: d })} />
          <p className="mt-2 text-xs text-ink-muted">Con il mouse sul costo vedi di cosa è fatto.{user.superAdmin ? <> <Link className="underline" href={`/costo-pacco/driver?mese=${rm.mese}${ds ? `&ds=${ds}` : ""}`}>Vedi il mese autista per autista</Link></> : null}</p>
        </Esplodi>
      )}

      {rm && (
        <Esplodi id="anno" titolo={`Da inizio anno${periodoYtd ? `: ${periodoYtd}` : ""}`} riassunto={periodoYtd ? <>Un pacco costa <b>{cpp(rm.ytd.cpp)}</b>, Amazon paga <b>{cpp(rm.ytd.ricavoPerPacco)}</b>, resta <b>{cpp(rm.ytd.marginePerPacco)}</b></> : "Non c'è ancora un mese completo."}>
          <p className="mb-2 text-sm text-ink-muted">Da gennaio al mese scelto, solo i mesi completi.<Guida cosa="Da gennaio al mese scelto: quanto costa un pacco, quanto lo paga Amazon e quanto resta, station per station." da="Pacchi: il portale Amazon. Costi: «Quanto ci resta». Fatturato e rotte: le fatture Amazon." come="Somma costi, fatturato e pacchi dei mesi completi, poi divide." perche="Per vedere il mese e l'anno insieme e capire se il pacco sta costando di più o di meno." /> {periodoYtd && <BadgeDato info={{ stato: "definitivo", periodo: periodoYtd, fonte: "solo i mesi completi" }} />}{rm.esclusi.length > 0 && <span className="ml-2 text-xs">Restano fuori, perché non completi: {rm.esclusi.map((m) => nomeM(m).split(" ")[0]).join(", ")}.</span>}</p>
          {periodoYtd ? <TabellaStation righe={rm.ytdPerDs} totale={rm.ytd} conRicavi scelta={ds} href={(d) => qs({ ds: d })} /> : <p className="text-sm text-ink-muted">Nel {anno} non c&apos;è ancora un mese con tutti i pacchi, i costi e le fatture.</p>}
          <p className="mt-2 text-xs text-ink-muted">Mese per mese: <a className="underline" href="#tabella">tutti i periodi, station per station</a>.</p>
        </Esplodi>
      )}

      {serie.length > 0 && (
        <Esplodi id="andamento" titolo={`Un pacco costa di più o di meno? L'andamento del ${anno}`} riassunto={serieTesta.length > 1 ? <>{ds || "Tutte le station"}: da <b>{cpp(serieTesta[0].costo)}</b> ({serieTesta[0].etichetta}) a <b>{cpp(serieTesta.at(-1)!.costo)}</b> ({serieTesta.at(-1)!.etichetta})</> : "Un riquadro per station"}>
          <p className="mb-3 text-sm text-ink-muted">Un riquadro per station e uno per tutte insieme. Lo spazio tra le due linee è quello che resta.<Guida cosa="Quanto costa un pacco e quanto lo paga Amazon, nel tempo." da="Pacchi: il portale Amazon. Costi: «Quanto ci resta». Fatturato: le fatture Amazon." come="Solo i periodi completi. Tutti i riquadri hanno la stessa scala, così si confrontano." perche="Per vedere se il pacco costa sempre di più, e in quale station." /></p>
          <GraficoCpp serie={serie} />
        </Esplodi>
      )}

      <Esplodi id="tabella" titolo={`${tipo === "mese" ? "Mese per mese" : "Settimana per settimana"}, station per station`} riassunto={<>{new Set(righe.map((r) => r.periodo)).size} {tipo === "mese" ? "mesi" : "settimane"} del {anno}{ds && ` di ${ds}`}{daSommare.length ? <>: un pacco costa <b>{cpp(div(somma.costo, somma.spediti))}</b> nei periodi completi</> : null}</>}>
        <p className="mb-1 text-sm text-ink-muted">In rosso dove un pacco costa oltre il 15% più che in tutte le station insieme. In grigio i periodi non completi, fuori dai confronti. Senza IVA.<Guida cosa="Per ogni periodo e station: pacchi, rotte, quanto costa un pacco, quanto lo paga Amazon e quanto resta." da="Pacchi: il portale Amazon. Costi: «Quanto ci resta». Fatturato e rotte: le fatture Amazon." come="DLZ3 è contata in DLZ2, DVN5 e DVN6 in DVN1, come nelle fatture. Un mese con i pacchi di una parte dei giorni prende i costi in proporzione. L'ultima riga somma solo i periodi completi e poi divide. Con il mouse sul costo vedi di cosa è fatto." perche="Per vedere dove e quando il pacco costa di più." /></p>
        <div className="overflow-x-auto">
          <table className="table-base text-sm">
            <thead><tr>
              <ThSpiegato cosa="Mese o settimana. La settimana ISO va da lunedì a domenica, quella Amazon da domenica a sabato: guarda le date." da="Calendario.">Periodo</ThSpiegato>
              {TH.ds}{TH.spediti}{TH.consegnati}{TH.rotte}
              <ThSpiegato className="text-right" cosa="Pacchi affidati per ogni rotta pagata." come="Affidati ÷ rotte fatturate. «—» se il periodo non è ancora tutto fatturato. Dove ci sono molte rotte brevi (DLO2, DLO4, DVN1) i pacchi a rotta sono meno." da="Portale Amazon (pacchi) e fatture Amazon (rotte).">Pacchi a rotta</ThSpiegato>
              {TH.costi}{TH.cpp}{TH.cppConsegnato}{TH.fatturato}{TH.fatturatoConsegnato}{TH.margine}
              <ThSpiegato cosa="Se il periodo si può usare nei confronti." come="«Mancano dei giorni»: non ci sono i pacchi di tutti i giorni. «Mancano dei costi»: manca una parte del costo del personale. «Mancano delle fatture»: rotte, fatturato e quanto resta non si vedono ancora." da="Portale Amazon, «Quanto ci resta» e fatture.">È completo?</ThSpiegato>
            </tr></thead>
            <tbody>
              {righe.map((r) => {
                const ok = r.completo && r.costiCompleti;
                const mediaPer = buone.find((x) => x.periodo === r.periodo && x.stazione === "TOTALE")?.cppSpediti ?? null;
                const alto = ok && r.stazione !== "TOTALE" && mediaPer != null && r.cppSpediti != null && r.cppSpediti > mediaPer * 1.15;
                return (
                  <tr key={`${r.periodo}|${r.stazione}`} className={`${r.stazione === "TOTALE" ? "font-semibold" : ""} ${ok ? "" : "text-ink-muted"}`}>
                    <td className="whitespace-nowrap">{etichettaPeriodo(r.periodo, tipo, r.da, r.a)}</td>
                    <td>{r.stazione === "TOTALE" ? "Totale" : r.stazione === "NON_ALLOCATO" ? "Senza pacchi" : r.stazione}</td>
                    <td className="text-right font-mono">{int(r.spediti)}</td>
                    <td className="text-right font-mono">{pctConsegnati(r)}</td>
                    <td className="text-right font-mono">{int(r.rotte)}</td>
                    <td className="text-right font-mono">{eur(r.pacchiPerRotta, 1)}</td>
                    <td className="text-right font-mono" title={Object.entries(r.costoPerCategoria).map(([k, x]) => `${ETICHETTA_CAT[k] ?? k}: ${eur(x)} € (${fmtQuota(quota(x, r.costo), "del costo")})`).join("\n")}>{eur(r.costo)}{r.ricavoPerPacco != null && <Quota valore={r.costo} base={r.ricavo} su="del fatturato" className="block" />}</td>
                    <td className={`text-right font-mono ${alto ? "font-semibold text-danger" : ""}`}>{cpp(r.cppSpediti)}</td>
                    <td className="text-right font-mono">{cpp(r.cppConsegnati)}</td>
                    <td className="text-right font-mono">{cpp(r.ricavoPerPacco)}</td>
                    <td className="text-right font-mono">{cpp(r.ricavoPerPacco != null && r.consegnati ? r.ricavo / r.consegnati : null)}</td>
                    <td className={`text-right font-mono ${r.marginePerPacco != null && r.marginePerPacco < 0 ? "text-danger" : ""}`}>{cpp(r.marginePerPacco)}{r.marginePerPacco != null && <Quota valore={r.ricavo - r.costo} base={r.ricavo} su="del fatturato" className="block" />}</td>
                    <td className="whitespace-nowrap text-xs">{!r.completo ? "mancano dei giorni" : !r.costiCompleti ? "mancano dei costi" : !r.rotteComplete ? "mancano delle fatture" : "completo"}</td>
                  </tr>
                );
              })}
            </tbody>
            {daSommare.length > 0 && (
              <tfoot><tr className="font-semibold">
                <td>Totale</td>
                <td>{ds || "Totale"}</td>
                <td className="text-right font-mono">{int(somma.spediti)}</td>
                <td className="text-right font-mono">{pctConsegnati(somma)}</td>
                <td className="text-right font-mono">{int(somma.rotte)}</td>
                <td className="text-right font-mono">{eur(div(somma.spediti, somma.rotte), 1)}</td>
                <td className="text-right font-mono">{eur(somma.costo)}<Quota valore={somma.costo} base={somma.ricavo} su="del fatturato" className="block" /></td>
                <td className="text-right font-mono">{cpp(div(somma.costo, somma.spediti))}</td>
                <td className="text-right font-mono">{cpp(div(somma.costo, somma.consegnati))}</td>
                <td className="text-right font-mono">{cpp(div(somma.ricavo, somma.spediti))}</td>
                <td className="text-right font-mono">{cpp(div(somma.ricavo, somma.consegnati))}</td>
                <td className={`text-right font-mono ${somma.ricavo - somma.costo < 0 ? "text-danger" : ""}`}>{cpp(div(somma.ricavo - somma.costo, somma.spediti))}<Quota valore={somma.ricavo - somma.costo} base={somma.ricavo} su="del fatturato" className="block" /></td>
                <td className="whitespace-nowrap text-xs">{daSommare.length} {daSommare.length === 1 ? "periodo completo" : "periodi completi"}</td>
              </tr></tfoot>
            )}
          </table>
        </div>
      </Esplodi>

      {sens && (
        <Esplodi id="stress" titolo="Quanto ci si può fidare di questo numero?" riassunto={<>Se i pacchi fossero il 10% in meno, un pacco costerebbe {pct(sens.pacchiMeno)}</>}>
          <p className="mb-3 text-sm">Nei periodi completi del {anno}: {int(anno$.spediti)} pacchi affidati, {eur(anno$.costo)} € di costi, {cpp(anno$.costo / anno$.spediti)} a pacco.<Guida cosa="Di quanto cambierebbe il costo di un pacco se i costi o i pacchi fossero sbagliati del 10%." da="I periodi completi, tutte le station insieme." come="Si rifà la divisione, costi ÷ pacchi, con il dato cambiato." perche="Per sapere quale dato controllare per primo quando un numero non torna." /></p>
          <div className="overflow-x-auto">
            <table className="table-base text-sm" data-tabella-intera>
              <thead><tr><ThSpiegato cosa="Il dato che cambia." da="I periodi completi.">Se…</ThSpiegato><ThSpiegato className="text-right" cosa="Di quanto cambia il costo per pacco se il dato scende del 10%." da="I periodi completi.">−10%</ThSpiegato><ThSpiegato className="text-right" cosa="Di quanto cambia il costo per pacco se il dato sale del 10%." da="I periodi completi.">+10%</ThSpiegato></tr></thead>
              <tbody>
                <tr><td>i costi cambiano</td><td className="text-right font-mono">{pct(sens.costiMeno)}</td><td className="text-right font-mono">{pct(sens.costiPiu)}</td></tr>
                <tr><td>i pacchi cambiano</td><td className="text-right font-mono">{pct(sens.pacchiMeno)}</td><td className="text-right font-mono">{pct(sens.pacchiPiu)}</td></tr>
                <tr><td>si divide per i consegnati invece che per gli affidati</td><td colSpan={2} className="text-right font-mono">{pct(anno$.spediti / anno$.consegnati - 1)}</td></tr>
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-xs text-ink-muted">Amazon corregge ancora gli ultimi 7 giorni, e nei mesi senza la contabilità il costo del personale è una stima. I pacchi vanno dal {dataIt(v.copertura.da)}/{v.copertura.da.slice(0, 4)} al {dataIt(v.copertura.a)}/{v.copertura.a.slice(0, 4)}. <Link className="underline" href="/costo-pacco/qualita">Manca qualcosa?</Link></p>
        </Esplodi>
      )}

      <Esplodi id="comandi" titolo="Cambia anno o station, o guarda le settimane" riassunto={<>{anno}, {nomeVista.toLowerCase()}, {ds || "tutte le station"}</>}>
        <form className="flex flex-wrap items-end gap-3 text-sm" action="/costo-pacco">
          <label className="flex flex-col gap-1">Mesi o settimane<select name="vista" defaultValue={tipo} className="input">{VISTE.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</select></label>
          <label className="flex flex-col gap-1">Anno<input name="anno" defaultValue={anno} className="input w-24" inputMode="numeric" /></label>
          <label className="flex flex-col gap-1">Station<select name="ds" defaultValue={ds} className="input"><option value="">Tutte</option>{DS_FATTURATO.map((d) => <option key={d}>{d}</option>)}</select></label>
          <button className="btn-secondary">Mostra</button>
        </form>
      </Esplodi>
    </div>
  );
}
