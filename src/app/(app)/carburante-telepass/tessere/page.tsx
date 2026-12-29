import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { assertCan } from "@/lib/rbac";
import { PageHeader } from "@/components/ui";
import { percorsoMenu } from "@/components/navModel";
import { Esplodi } from "@/components/Esplodi";
import { Guida } from "@/components/Guida";
import { SegnaCaso } from "@/components/SegnaCaso";
import { ThSpiegato } from "@/components/ThSpiegato";
import { casiAperti, statoPerChiave, type StatoCaso } from "@/domain/casi";
import { REGOLE_TESSERE as R, SEGNALI, filtraCasi, segnaliDi, panInParole, segnaliInParole, stationDeiCasi, tipoScelto, titoloCaso, type CasoTessera } from "@/domain/carburante/tessere";
import { datiTessere } from "@/lib/carburante/tessere";
import { statiCasi } from "@/lib/casi";
import { meseScritto } from "@/lib/mesi";
import { fraseFiltro, fraseTessere } from "./sintesi";

export const dynamic = "force-dynamic";
export const metadata = { title: "Tessere del gasolio da controllare — FleetDSP" };

const DA = "il file di Q8 del mese";
const num = (x: number, d = 2) => x.toLocaleString("it-IT", { minimumFractionDigits: d, maximumFractionDigits: d, useGrouping: "always" });
const NOME = { FERMA: "station ferma", NOTTE: "di notte", NUOVO: "distributore nuovo" } as const;
const PILLOLA = { FERMA: "Station ferma", NOTTE: "Di notte", NUOVO: "Distributore nuovo" } as const;
const BASE = "/carburante-telepass/tessere";

/** Una riga di pillole che mette un parametro nell'indirizzo e tiene l'altro. Stesso disegno di `FiltroDs`. */
function Filtro({ etichetta, nome, voci, attiva, altri }: { etichetta: string; nome: string; voci: { v: string; t: string }[]; attiva: string; altri: Record<string, string> }) {
  const href = (v: string) => { const q = new URLSearchParams(Object.entries({ ...altri, [nome]: v }).filter(([, x]) => !!x)).toString(); return `${BASE}${q ? `?${q}` : ""}`; };
  const pill = (on: boolean) => `inline-flex h-9 items-center rounded-full border px-3 text-sm font-semibold ${on ? "border-brand bg-brand-light text-brand" : "border-[#d5dbe3] bg-surface-raised text-ink hover:border-brand hover:text-brand"}`;
  return (
    <div className="flex items-center gap-1.5 overflow-x-auto py-1 [scrollbar-width:none] print:hidden max-sm:flex-nowrap sm:flex-wrap [&::-webkit-scrollbar]:hidden [&>a]:shrink-0" role="group" aria-label={`Filtra per ${etichetta}`}>
      <span className="mr-1 w-20 shrink-0 text-xs font-semibold uppercase tracking-wide text-ink-muted">{etichetta}</span>
      <Link href={href("")} className={pill(!attiva)} aria-current={!attiva ? "true" : undefined}>Tutti</Link>
      {voci.map((x) => <Link key={x.v} href={href(x.v)} className={pill(attiva === x.v)} aria-current={attiva === x.v ? "true" : undefined}>{x.t}</Link>)}
    </div>
  );
}

function Tessera({ c, stato, decide }: { c: CasoTessera; stato?: StatoCaso; decide: boolean }) {
  return (
    <div className="card p-4 md:p-5">
      <div className="mb-2 flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-[17px] font-semibold">{c.carta} · {c.station} · {meseScritto(c.mese)}</h2>
          <p className="text-sm font-semibold tabular-nums">{panInParole(c) || "PAN non scritto nel file di Q8"}</p>
          <p className="text-sm text-ink-muted">{segnaliInParole(c)}.{c.solito ? ` Prima faceva gasolio quasi sempre a ${c.solito}.` : ""}</p>
        </div>
        {decide ? <SegnaCaso controllo="TESSERA" chiave={c.chiave} titolo={titoloCaso(c).slice(0, 200)} stato={stato ? { stato: stato.stato, nota: stato.nota, gestitoDa: stato.gestitoDa } : undefined} domanda="Cosa hai scoperto? (per esempio: tessera bloccata, era un recupero serale, chiesto alla station)" /> : stato?.stato === "GESTITO" ? <span className="text-xs text-emerald-700">✓ gestito</span> : null}
      </div>
      <div className="overflow-x-auto"><table className="table-base text-sm">
        <thead><tr>
          <ThSpiegato cosa="Quando è stata usata la tessera." da={DA}>Giorno e ora</ThSpiegato>
          <ThSpiegato cosa="Dove sta il distributore." da={DA}>Distributore</ThSpiegato>
          <ThSpiegato cosa="Perché questo rifornimento è qui." da={DA} come="Le regole sono in fondo, in «Come le trovo».">Segnale</ThSpiegato>
          <ThSpiegato className="text-right" cosa="I chilometri scritti alla pompa da chi ha fatto gasolio." da={DA}>Km scritti</ThSpiegato>
          <ThSpiegato className="text-right" cosa="Litri messi." da={DA}>Litri</ThSpiegato>
          <ThSpiegato className="text-right" cosa="Quanto è stato pagato, IVA compresa." da={DA}>Euro</ThSpiegato>
        </tr></thead>
        <tbody>{c.righe.map((x) => (
          <tr key={x.giorno + x.ora}>
            <td className="whitespace-nowrap">{x.giorno.slice(8)}/{x.giorno.slice(5, 7)} alle <b>{x.ora.slice(0, 5)}</b></td>
            <td>{[x.citta, x.indirizzo].filter(Boolean).join(", ") || "—"}</td>
            <td>{segnaliDi(x).map((s) => NOME[s]).join(", ")}</td>
            <td className="text-right tabular-nums">{x.km === null ? "—" : num(x.km, 0)}</td>
            <td className="text-right tabular-nums">{num(x.litri)}</td>
            <td className="text-right tabular-nums">{num(x.importo)}</td>
          </tr>))}</tbody>
        <tfoot><tr className="font-semibold"><td>Totale</td><td>{c.righe.length === 1 ? "un rifornimento" : `${c.righe.length} rifornimenti`}</td><td /><td /><td className="text-right tabular-nums">{num(c.litri)}</td><td className="text-right tabular-nums">{num(c.importo)}</td></tr></tfoot>
      </table></div>
    </div>
  );
}

/** Tessere Q8 usate in modo strano: a station ferma, di notte, di sera a un distributore mai visto (titolare 29/12/2026). */
export default async function TesserePage({ searchParams }: { searchParams: Promise<{ station?: string; tipo?: string }> }) {
  const sp = await searchParams;
  const user = await requireUser();
  assertCan(user, "telepass.run");
  const [d, salvati] = await Promise.all([datiTessere(), statiCasi()]);
  const stati = statoPerChiave(salvati, "TESSERA"), decide = !!user.superAdmin;
  const eAperto = (c: CasoTessera) => casiAperti([{ controllo: "TESSERA", chiave: c.chiave, titolo: "", href: "" }], salvati).length > 0;
  const aperti = d?.recenti.filter(eAperto) ?? [];
  // il filtro: station e tipo di problema, tra quelli che i casi hanno davvero
  const tutti = [...(d?.recenti ?? []), ...(d?.prima ?? [])], stations = stationDeiCasi(tutti);
  const f = { station: stations.find((x) => x === sp.station) ?? "", tipo: tipoScelto(sp.tipo) }, filtrato = !!(f.station || f.tipo);
  const visti = filtraCasi(aperti, f), gestiti = filtraCasi(d?.recenti.filter((c) => !eAperto(c)) ?? [], f), prima = filtraCasi(d?.prima ?? [], f);
  const elenco = (xs: CasoTessera[]) => <div className="flex flex-col gap-3">{xs.map((c) => <Tessera key={c.chiave} c={c} stato={stati[c.chiave]} decide={decide} />)}</div>;
  return (
    <div className="flex flex-col gap-5">
      <PageHeader pagina="/carburante-telepass/tessere" title="Tessere del gasolio da controllare" subtitle="Le tessere Q8 usate a station ferma, di notte o di sera in posti mai visti." />
      <div className="flex flex-col gap-1.5">
        <p className="text-[19px] font-bold leading-snug md:text-[22px]">{fraseTessere(d, aperti)}</p>
        {d && <div className="text-sm">Il file di Q8 nel sito arriva al {d.finoAl.split("-").reverse().join("/")}: dopo quel giorno non so niente.<Guida cosa="Le tessere con almeno un segnale strano negli ultimi due mesi del file di Q8." da={`${DA}, caricato in ${percorsoMenu("/carburante-telepass/q8")}`} come="Le regole sono in fondo, in «Come le trovo». Un caso è una tessera in un mese." perche="Una tessera persa o prestata si vede solo da come viene usata: nessun altro controllo guarda l'ora." /> <Link className="font-semibold text-brand underline" href="/carburante-telepass/q8">Carica un file più nuovo →</Link></div>}
        <p className="text-sm text-ink-muted">È un segnale, non una prova: prima di parlarne chiedi alla station chi aveva la tessera.</p>
      </div>
      {tutti.length > 0 && (
        <div className="flex flex-col">
          <Filtro etichetta="Station" nome="station" voci={stations.map((x) => ({ v: x, t: x }))} attiva={f.station} altri={{ tipo: f.tipo }} />
          <Filtro etichetta="Problema" nome="tipo" voci={SEGNALI.map((x) => ({ v: x, t: PILLOLA[x] }))} attiva={f.tipo} altri={{ station: f.station }} />
          {filtrato && <p className="mt-1 text-sm">{fraseFiltro(visti.length, aperti.length, [f.station, f.tipo && PILLOLA[f.tipo].toLowerCase()].filter(Boolean).join(", "))} <Link className="font-semibold text-brand underline" href={BASE}>Togli il filtro</Link></p>}
        </div>
      )}
      {visti.length > 0 && elenco(visti)}
      {gestiti.length > 0 && <Esplodi id="gestite" titolo="Già guardate" riassunto={`${gestiti.length === 1 ? "una tessera" : `${gestiti.length} tessere`} da ${meseScritto(d!.daQuando)}`}>{elenco(gestiti)}</Esplodi>}
      {prima.length > 0 && <Esplodi id="prima" titolo="I mesi prima" riassunto={`${prima.length === 1 ? "un caso" : `${prima.length} casi`} negli altri dieci mesi: non contano nei controlli`}>{elenco(prima)}</Esplodi>}
      <Esplodi id="come" titolo="Come le trovo" riassunto="tre regole, uguali per Amazon e per GLS">
        <ul className="list-disc space-y-1.5 pl-5 text-sm">
          <li><strong>Station ferma</strong>: un rifornimento in un giorno in cui la station non ha lavorato. Per Amazon: nessun pacco consegnato sul portale. Per GLS: nessuna rotta nel mandato e nessun giro nel log. Se quei dati mancano non lo so dire, e non lo segnalo.</li>
          <li><strong>Di notte</strong>: un rifornimento tra le {Number(R.notteDa)} e le {Number(R.notteA)}.</li>
          <li><strong>PAN</strong>: è il numero stampato sulla carta, uno per carta. La punzonatura (AMZ…) può passare a una carta nuova, il PAN no: per bloccare una tessera con Q8 serve quello. Se una punzonatura nel mese ha due PAN, li vedi tutti e due.</li>
          <li><strong>Distributore nuovo</strong>: dalle {Number(R.seraDa)} alle {Number(R.notteA)}, in un posto dove quella tessera non era mai andata. Vale solo per tessere con almeno {R.storiaMin} rifornimenti prima.</li>
          <li>Se segni una tessera come gestita e poi arriva un altro rifornimento strano, torna tra quelle da guardare.</li>
          <li>L&apos;avviso arriva quando si carica il file di Q8. Se il file si carica una volta al mese, l&apos;avviso arriva una volta al mese.</li>
        </ul>
      </Esplodi>
    </div>
  );
}
