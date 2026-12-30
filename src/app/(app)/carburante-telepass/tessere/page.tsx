import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { assertTessere } from "@/domain/carburante/accesso";
import { PageHeader } from "@/components/ui";
import { percorsoMenu } from "@/components/navModel";
import { Esplodi } from "@/components/Esplodi";
import { Guida } from "@/components/Guida";
import { SegnaCaso } from "@/components/SegnaCaso";
import { ThSpiegato } from "@/components/ThSpiegato";
import { casiAperti, statoPerChiave, type StatoCaso } from "@/domain/casi";
import { REGOLE_GIRI as G, REGOLE_TESSERE as R, SEGNALI, filtraCasi, kmPerLitro, segnaliDi, panInParole, segnaliInParole, stationDeiCasi, tipoScelto, titoloCaso, type CasoTessera, type FurgoneAssetato } from "@/domain/carburante/tessere";
import { GIRI_DAL } from "@/domain/carburante/giornale";
import { datiTessere } from "@/lib/carburante/tessere";
import { statiCasi } from "@/lib/casi";
import { meseScritto } from "@/lib/mesi";
import { fraseFiltro, fraseGiri, fraseTessere } from "./sintesi";
import { CaricaGiri } from "./CaricaGiri";

const dettaglio = (q: { targa?: string; carta?: string; mese: string }) => `/carburante-telepass/tessere/dettaglio?${new URLSearchParams(Object.entries(q).filter(([, v]) => !!v) as [string, string][])}`;

export const dynamic = "force-dynamic";
export const metadata = { title: "Tessere del gasolio da controllare — FleetDSP" };

const DA = "il file di Q8 del mese";
const num = (x: number, d = 2) => x.toLocaleString("it-IT", { minimumFractionDigits: d, maximumFractionDigits: d, useGrouping: "always" });
const NOME = { FERMA: "station ferma", BLOCCATA: "carta bloccata", FUORI: "tessera non uscita, ma ha fatto gasolio", CONSUMO: "furgone che beve troppo", SERBATOIO: "più di un serbatoio", NOTTE: "di notte", NUOVO: "distributore nuovo" } as const;
const PILLOLA = { FERMA: "Station ferma", BLOCCATA: "Carta bloccata", FUORI: "Tessera non uscita", CONSUMO: "Furgone che beve troppo", SERBATOIO: "Più di un serbatoio", NOTTE: "Di notte", NUOVO: "Distributore nuovo" } as const;
const GIRI = "i fogli dei giri delle station, caricati in fondo a questa pagina";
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

function Tessera({ c, stato, decide, prima }: { c: CasoTessera; stato?: StatoCaso; decide: boolean; /** la prima in elenco: la indica il giro guidato */ prima?: boolean }) {
  return (
    <div className="card p-4 md:p-5">
      <div data-tour={prima ? "gas-scheda" : undefined} className="mb-2 flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-[17px] font-semibold">{c.carta} · {c.station} · {meseScritto(c.mese)}</h2>
          <p className="text-sm font-semibold tabular-nums">{panInParole(c) || "PAN non scritto nel file di Q8"}</p>
          <p className="text-sm text-ink-muted">{segnaliInParole(c)}.{c.solito ? ` Prima faceva gasolio quasi sempre a ${c.solito}.` : ""}</p>
          {!c.station.startsWith("GLS") && c.mese >= GIRI_DAL.slice(0, 7) && <Link data-tour={prima ? "gas-dettaglio" : undefined} className="text-sm font-semibold text-brand underline" href={dettaglio({ carta: c.carta, mese: c.mese })}>Tutti i rifornimenti del mese e il giornale di bordo →</Link>}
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
            <td>{segnaliDi(x).map((s) => NOME[s]).join(", ")}{x.fuori && x.ultimaUscita ? ` (ultima uscita il ${x.ultimaUscita.slice(8)}/${x.ultimaUscita.slice(5, 7)})` : ""}</td>
            <td className="text-right tabular-nums">{x.km === null ? "—" : num(x.km, 0)}</td>
            <td className="text-right tabular-nums">{num(x.litri)}</td>
            <td className="text-right tabular-nums">{num(x.importo)}</td>
          </tr>))}</tbody>
        <tfoot><tr className="font-semibold"><td>Totale</td><td>{c.righe.length === 1 ? "un rifornimento" : `${c.righe.length} rifornimenti`}</td><td /><td /><td className="text-right tabular-nums">{num(c.litri)}</td><td className="text-right tabular-nums">{num(c.importo)}</td></tr></tfoot>
      </table></div>
    </div>
  );
}

function Furgoni({ righe }: { righe: FurgoneAssetato[] }) {
  return (
    <div className="overflow-x-auto"><table className="table-base text-sm" data-tabella-intera>
      <thead><tr>
        <ThSpiegato cosa="La station del furgone e il mese." da={GIRI}>Station e mese</ThSpiegato>
        <ThSpiegato cosa="La targa del furgone." da={GIRI}>Furgone</ThSpiegato>
        <ThSpiegato cosa="Le tessere che quel mese erano su questo furgone, con il PAN." da={GIRI} come="Un rifornimento va al furgone che quel giorno aveva i km scritti alla pompa. Se i km non ci sono o non tornano, va al furgone a cui la tessera era assegnata.">Tessere</ThSpiegato>
        <ThSpiegato className="text-right" cosa="In quanti giorni del mese il furgone è uscito." da={GIRI}>Giorni</ThSpiegato>
        <ThSpiegato className="text-right" cosa="I km del mese: quelli dei giri più quelli fatti tra un giro e l'altro, che mancano dal foglio." da={GIRI} come={`Un giro con più di ${G.kmGiroMax} km, o più di ${G.kmGiornoMax} km al giorno tra due giri, è un errore di battitura e non si conta.`}>Km</ThSpiegato>
        <ThSpiegato className="text-right" cosa="I litri messi nel mese dalle sue tessere." da={DA}>Litri</ThSpiegato>
        <ThSpiegato className="text-right" cosa="Quanti di quei litri sono di sicuro suoi." da={DA} come="Sono i rifornimenti in cui i km scritti alla pompa stanno tra la partenza e l'arrivo di quel furgone.">Litri provati dai km</ThSpiegato>
        <ThSpiegato className="text-right" cosa="Quanti km ha fatto con un litro." da={`${DA} e ${GIRI}`} come="Km dei giri diviso litri. Un furgone carico in città ne fa di solito tra 7 e 10.">Km con un litro</ThSpiegato>
      </tr></thead>
      <tbody>{righe.map((f) => (
        <tr key={f.targa + f.mese}>
          <td className="whitespace-nowrap">{f.station} · {meseScritto(f.mese)}</td><td className="font-semibold"><Link className="text-brand underline" href={dettaglio({ targa: f.targa, mese: f.mese })}>{f.targa}</Link></td>
          <td>{f.tessere.map((t) => `${t.carta}${t.pan ? ` (PAN ${t.pan})` : ""}`).join(", ")}</td>
          <td className="text-right tabular-nums">{f.giorni}</td><td className="text-right tabular-nums">{num(f.km, 0)}</td><td className="text-right tabular-nums">{num(f.litri, 0)}</td><td className="text-right tabular-nums">{num(f.provati, 0)}</td>
          <td className="text-right font-semibold tabular-nums">{num(kmPerLitro(f) ?? 0, 1)}</td>
        </tr>))}</tbody>
      <tfoot><tr className="font-semibold"><td>Totale</td><td>{righe.length === 1 ? "un furgone" : `${righe.length} furgoni`}</td><td /><td /><td className="text-right tabular-nums">{num(righe.reduce((a, f) => a + f.km, 0), 0)}</td><td className="text-right tabular-nums">{num(righe.reduce((a, f) => a + f.litri, 0), 0)}</td><td className="text-right tabular-nums">{num(righe.reduce((a, f) => a + f.provati, 0), 0)}</td><td /></tr></tfoot>
    </table></div>
  );
}

/** Tessere Q8 usate in modo strano: a station ferma, di notte, di sera a un distributore mai visto (titolare 29/12/2026). */
export default async function TesserePage({ searchParams }: { searchParams: Promise<{ station?: string; tipo?: string }> }) {
  const sp = await searchParams;
  const user = await requireUser();
  assertTessere(user);
  const [d, salvati] = await Promise.all([datiTessere(), statiCasi()]);
  const stati = statoPerChiave(salvati, "TESSERA"), decide = !!user.superAdmin;
  const eAperto = (c: CasoTessera) => casiAperti([{ controllo: "TESSERA", chiave: c.chiave, titolo: "", href: "" }], salvati).length > 0;
  const aperti = d?.recenti.filter((c) => !c.debole && eAperto(c)) ?? [];
  // il filtro: station e tipo di problema, tra quelli che i casi hanno davvero
  const tutti = [...(d?.recenti ?? []), ...(d?.prima ?? [])], stations = stationDeiCasi(tutti);
  const f = { station: stations.find((x) => x === sp.station) ?? "", tipo: tipoScelto(sp.tipo) }, filtrato = !!(f.station || f.tipo);
  const visti = filtraCasi(aperti, f), gestiti = filtraCasi(d?.recenti.filter((c) => !eAperto(c)) ?? [], f), prima = filtraCasi(d?.prima.filter((c) => !c.debole) ?? [], f);
  const deboli = filtraCasi(d?.recenti.filter((c) => c.debole && eAperto(c)) ?? [], f), furgoni = (d?.furgoni ?? []).filter((x) => !f.station || x.station === f.station);
  const elenco = (xs: CasoTessera[], prime = false) => <div className="flex flex-col gap-3">{xs.map((c, i) => <Tessera prima={prime && i === 0} key={c.chiave} c={c} stato={stati[c.chiave]} decide={decide} />)}</div>;
  return (
    <div className="flex flex-col gap-5">
      <PageHeader pagina="/carburante-telepass/tessere" title="Tessere del gasolio da controllare" subtitle="Le tessere Q8 usate a station ferma, di notte o in giorni in cui non erano uscite." />
      <div className="-mt-2 flex flex-wrap gap-2 print:hidden">
        <Link href={`${BASE}?tour=gasolio`} className="btn-secondary h-10">Rivedi il giro</Link>
        {can(user, "segnala.invia") && <Link data-tour="gas-segnala" href={`/segnala?da=${encodeURIComponent(BASE)}`} className="btn-secondary h-10">Segnala un errore o un&apos;idea</Link>}
      </div>
      <p className="rounded-control border border-warn bg-surface px-3 py-2 text-sm"><b>Versione beta, da verificare.</b> Può segnalare tessere usate bene, o non vederne di usate male. Se trovi un errore, scrivilo.</p>
      <div data-tour="gas-risposta" className="flex flex-col gap-1.5">
        <p className="text-[19px] font-bold leading-snug md:text-[22px]">{fraseTessere(d, aperti)}</p>
        {d && <div className="text-sm">Il file di Q8 nel sito arriva al {d.finoAl.split("-").reverse().join("/")}: dopo quel giorno non so niente.<Guida cosa="Le tessere con almeno un segnale strano negli ultimi due mesi del file di Q8." da={`${DA}, caricato in ${percorsoMenu("/carburante-telepass/q8")}`} come="Le regole sono in fondo, in «Come le trovo». Un caso è una tessera in un mese." perche="Una tessera persa o prestata si vede solo da come viene usata: nessun altro controllo guarda l'ora." />{can(user, "telepass.run") && <> <Link className="font-semibold text-brand underline" href="/carburante-telepass/q8">Carica un file più nuovo →</Link></>}</div>}
        {d && <p className="text-sm">{fraseGiri(d.giri)}</p>}
        <p className="text-sm text-ink-muted">È un segnale, non una prova: prima di parlarne chiedi alla station chi aveva la tessera.</p>
      </div>
      {tutti.length > 0 && (
        <div data-tour="gas-filtri" className="flex flex-col">
          <Filtro etichetta="Station" nome="station" voci={stations.map((x) => ({ v: x, t: x }))} attiva={f.station} altri={{ tipo: f.tipo }} />
          <Filtro etichetta="Problema" nome="tipo" voci={SEGNALI.map((x) => ({ v: x, t: PILLOLA[x] }))} attiva={f.tipo} altri={{ station: f.station }} />
          {filtrato && <p className="mt-1 text-sm">{fraseFiltro(visti.length, aperti.length, [f.station, f.tipo && PILLOLA[f.tipo].toLowerCase()].filter(Boolean).join(", "))} <Link className="font-semibold text-brand underline" href={BASE}>Togli il filtro</Link></p>}
        </div>
      )}
      {visti.length > 0 && elenco(visti, true)}
      {gestiti.length > 0 && <Esplodi id="gestite" titolo="Già guardate" riassunto={`${gestiti.length === 1 ? "una tessera" : `${gestiti.length} tessere`} da ${meseScritto(d!.daQuando)}`}>{elenco(gestiti)}</Esplodi>}
      {prima.length > 0 && <Esplodi id="prima" titolo="I mesi prima" riassunto={`${prima.length === 1 ? "un caso" : `${prima.length} casi`} negli altri dieci mesi: non contano nei controlli`}>{elenco(prima)}</Esplodi>}
      {deboli.length > 0 && <Esplodi id="deboli" titolo="Segnali deboli" riassunto={`${deboli.length === 1 ? "una tessera" : `${deboli.length} tessere`} con un segnale solo e visto poche volte: da guardare solo se hai tempo`}>{elenco(deboli)}</Esplodi>}
      {furgoni.length > 0 && (
        <div data-tour="gas-furgoni"><Esplodi id="furgoni" titolo="Furgoni che bevono troppo" riassunto={`${furgoni.length === 1 ? "un furgone" : `${furgoni.length} furgoni`} sotto i ${G.kmLitro} km con un litro, da ${meseScritto(d!.daQuando)}`}>
          <p className="mb-2 text-sm">Tocca la targa per vedere i rifornimenti uno per uno e il giornale di bordo. I km vengono dai fogli dei giri, i litri da Q8.<Guida cosa={`I furgoni che in un mese hanno fatto meno di ${G.kmLitro} km con un litro.`} da={`${DA} e ${GIRI}`} come={`Km dei giri del mese diviso i litri messi dalle tessere di quel furgone. Solo furgoni usciti almeno ${G.giorniFurgone} giorni, con almeno ${G.litriFurgone} litri.`} perche="Se una tessera fa gasolio anche per altri mezzi, il suo furgone sembra bere il doppio." /> Se i km di partenza e arrivo sono scritti male, il conto esce basso anche senza motivo: guarda prima quelli.</p>
          <Furgoni righe={furgoni} />
        </Esplodi></div>
      )}
      <div data-tour="gas-come"><Esplodi id="come" titolo="Come le trovo" riassunto="sette regole: tre dal file di Q8, quattro con i fogli dei giri e le carte">
        <ul className="list-disc space-y-1.5 pl-5 text-sm">
          <li><strong>Station ferma</strong>: un rifornimento in un giorno in cui la station non ha lavorato. Per Amazon: nessun pacco consegnato sul portale. Per GLS: nessuna rotta nel mandato e nessun giro nel log. Se quei dati mancano non lo so dire, e non lo segnalo.</li>
          <li><strong>Di notte</strong>: un rifornimento tra le {Number(R.notteDa)} e le {Number(R.notteA)}.</li>
          <li><strong>Tessera non uscita</strong>: ha fatto gasolio in un giorno in cui non è nel foglio dei giri, il furgone su cui era l&apos;ultima volta nemmeno, e non usciva da almeno {G.fermoGiorni} giorni. Se i km scritti alla pompa sono quelli di un altro furgone uscito quel giorno non lo segnalo: la tessera era lì sopra. Nemmeno se sono in fila tra il giro prima e quello dopo del suo furgone: è uscito, ma nel foglio manca.</li>
          <li><strong>Perché capita</strong>: nei fogli dei giri la tessera non la scrive l&apos;autista, la mette una formula che parte dalla targa. Se un autista prende un&apos;altra tessera, o il furgone cambia e l&apos;elenco no, il foglio continua a dire quella di prima. Gli errori di battitura li correggo quando carichi il foglio.</li>
          <li>Quante volte serve: una tessera non uscita vale da sola da {G.giorniForte} giorni nel mese; da {G.giorniDebole} sta tra i segnali deboli, a meno che la tessera abbia anche un altro segnale; un giorno solo non conta.</li>
          <li><strong>Carta bloccata</strong>: un rifornimento dopo il giorno in cui la carta risulta bloccata.</li>
          <li><strong>Più di un serbatoio</strong>: oltre {G.litriSerbatoio} litri in un rifornimento solo. Vale per Amazon: GLS ha anche i camion.</li>
          <li><strong>Furgone che beve troppo</strong>: il furgone della tessera quel mese ha fatto meno di {G.kmLitro} km con un litro. Si aggiunge solo a una tessera che ha già un altro segnale; gli altri furgoni sono nell&apos;elenco più sotto.</li>
          <li>L&apos;avviso sul telefono arriva per le regole di prima (station ferma, notte, distributore nuovo) e per le tessere con due segnali diversi. Un segnale solo dei fogli dei giri, anche ripetuto, si vede qui e non avvisa.</li>
          <li>Per GLS non so dire se una tessera è uscita: nel log dei giri di GLS la tessera non è scritta.</li>
          <li><strong>PAN</strong>: è il numero stampato sulla carta, uno per carta. La punzonatura (AMZ…) può passare a una carta nuova, il PAN no: per bloccare una tessera con Q8 serve quello. Se una punzonatura nel mese ha due PAN, li vedi tutti e due.</li>
          <li><strong>Distributore nuovo</strong>: dalle {Number(R.seraDa)} alle {Number(R.notteA)}, in un posto dove quella tessera non era mai andata. Vale solo per tessere con almeno {R.storiaMin} rifornimenti prima.</li>
          <li>È un controllo sul lavoro delle persone: prima di usarlo per una contestazione va verificato con il consulente del lavoro che informativa e accordi sui controlli a distanza lo permettano (art. 4 dello Statuto dei lavoratori).</li>
          <li>Se segni una tessera come gestita e poi arriva un altro rifornimento strano, torna tra quelle da guardare.</li>
          <li>L&apos;avviso arriva quando si carica il file di Q8. Se il file si carica una volta al mese, l&apos;avviso arriva una volta al mese.</li>
        </ul>
      </Esplodi></div>
      <section id="giri" data-tour="gas-giri" className="scroll-mt-28 flex flex-col gap-2">
        <h2 className="text-[17px] font-semibold">Fogli dei giri delle station</h2>
        <CaricaGiri />
      </section>
    </div>
  );
}
