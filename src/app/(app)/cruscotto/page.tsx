import { etichettaMese, periodoMesi } from "@/lib/mesi";
import { Guida } from "@/components/Guida";
import Link from "next/link";
import { Quota, fmtQuota, quota } from "@/components/Quota";
import { DS_FATTURATO } from "@/domain/fatture/fatturato";
import { requireSuperAdmin } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import { percorsoMenu } from "@/components/navModel";
import { NonLetti, NumeroGrande, Variazione } from "@/components/panoramica/Pezzi";
import { registroCompletezza } from "@/lib/completezza";
import { fraseMese, type IdDominio } from "@/domain/completezza";
import { MeseIncompleto } from "@/components/MeseIncompleto";
import { meseSpostato as meseSpostatoM } from "@/lib/mesi";
import { oggiRoma } from "@/lib/compliance/dati";
import { pacchiFermi } from "@/domain/costoPacco/giroFermo";
import { RigheSuggerimento, Suggerimento } from "@/components/Suggerimento";
import { datiCruscotto } from "@/lib/cruscotto";
import { LETTURE, percheManca, type RigaCruscotto } from "@/domain/cruscotto";
import { AttivaNotifiche } from "@/components/AttivaNotifiche";
import { riassuntoCruscotto } from "@/lib/costoPacco/dati";
import { AnnoPrima } from "@/components/AnnoPrima";
import { furgoniACasaRecenti } from "@/lib/telematica/notti";
import { rolExfInScadenza } from "@/lib/personale/rolExf";
import { SPIEGA_DISPONIBILI } from "@/domain/flotta/stati";
import { db } from "@/lib/db";
import { dsAmazon } from "@/domain/fatture/fatturato";
import { rotteForecastSettimana } from "@/lib/portale-sync/server";
import { BadgeDato } from "@/components/BadgeDato";
import { AvvisoDatiMancanti } from "@/components/AvvisoDatiMancanti";
import { PERSONE_PER_MESE } from "@/domain/personale/recapBuste";
import type { InfoDato } from "@/domain/statoDato";
import { Esplodi } from "@/components/Esplodi";
import { fraseMesiFuori, fraseMesiInAttesa, fraseNonAttribuito, mesiCheMancano, quandoMassima, riassuntoCapacita, riassuntoCosti, riassuntoFatturato, riassuntoPacco, riassuntoRottaMassima, riassuntoRotte, rigaDati, senzaNottiGiaMostrate, sottoForecast, type Riassunto } from "./sintesi";

/** A freddo legge anche il Conto economico: lo stesso tempo di «Come va» e delle panoramiche. */
export const maxDuration = 60;
export const dynamic = "force-dynamic";
export const metadata = { title: "Cruscotto — FleetDSP" };

const MESI = ["", "gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];
const nomeMese = (m: string | null) => (m ? MESI[Number(m.slice(5, 7))] : "—");
const num = (x: number | null, d = 0) => (x === null ? "—" : x.toLocaleString("it-IT", { minimumFractionDigits: d, maximumFractionDigits: d, useGrouping: "always" } as Intl.NumberFormatOptions));
const eur = (x: number | null, d = 0) => (x === null ? "—" : `${num(x, d)} €`);
const ggmm = (s: string | null) => (s ? `${s.slice(8, 10)}/${s.slice(5, 7)}` : "—");
const pct = (a: number | null, b: number | null) => (a === null || !b ? null : Math.round(((a - b) / b) * 1000) / 10);
const segno = (x: number | null, d = 1) => (x === null ? "—" : `${x > 0 ? "+" : ""}${num(x, d)}`);

function Scarto({ v, invertito = false }: { v: number | null; invertito?: boolean }) {
  if (v === null) return <span className="text-ink-muted">—</span>;
  const male = invertito ? v > 0 : v < 0;
  return <span className={Math.abs(v) < 0.05 ? "" : male ? "font-semibold text-danger" : "text-ok"}>{segno(v)}%</span>;
}

/** Numero di una cella che porta al suo dettaglio (regola «ogni numero si apre», docs/ux-guida/PROMPT_dettaglio_numeri.md). */
/** stessa pagina, filtrata sulla DS della riga (le righe Totale e le DS fuori elenco restano senza filtro) */
const conDs = (base: string, ds: string) => (DS_FATTURATO.includes(ds) ? `${base}${base.includes("?") ? "&" : "?"}ds=${ds}` : base);

function Apri({ href, children, titolo }: { href: string; children: React.ReactNode; titolo?: string }) {
  // un punto di questa pagina è un collegamento normale: solo così la sezione chiusa in cui sta si apre da sola
  if (href.startsWith("#")) return <a href={href} title={titolo} className="hover:text-brand hover:underline">{children}</a>;
  return <Link href={href} title={titolo} className="hover:text-brand hover:underline">{children}</Link>;
}

/** La riga di una sezione chiusa: prima quello che non va, poi i numeri. */
const inRiga = (r: Riassunto) => <>{r.avviso && <span className={`font-semibold ${r.tono === "danger" ? "text-danger" : "text-warn"}`}>{r.avviso}</span>}{r.avviso && r.testo ? " " : ""}{r.testo}</>;

function Tessera({ titolo, valore, sotto, tono, href, children, mese, peso, badge }: { titolo: string; valore: string; sotto?: React.ReactNode; tono?: "danger" | "ok"; href: string; children?: React.ReactNode; /** confronto con l'ultimo mese completo */ mese?: React.ReactNode; /** peso in % sul fatturato (docs/ux-guida/PROMPT_percentuali.md) */ peso?: string; /** periodo, fonte e stato del numero (review 15/12/2026) */ badge?: InfoDato }) {
  return (
    <div className="card relative flex flex-col gap-1 p-4">
      <div className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{titolo}{children && <Suggerimento>{children}</Suggerimento>}</div>
      {badge && <div><BadgeDato info={badge} /></div>}
      <Link href={href} className={`text-2xl font-bold tabular-nums tracking-tight hover:underline md:text-[28px] ${tono === "danger" ? "text-danger" : tono === "ok" ? "text-ok" : "text-ink"}`}>{valore}</Link>
      {peso && <div className="text-xs font-semibold text-ink-muted">{peso}</div>}
      {sotto && <div className="text-xs text-ink-muted">{sotto}</div>}
      {mese && <div className="text-xs">{mese}</div>}
    </div>
  );
}

const righeFlotta = (r: RigaCruscotto): [string, string][] => [["In servizio", num(r.flotta.attivi)], ["Sostitutivi", num(r.flotta.sostitutivi)], ["In officina", num(r.flotta.officina)]];
const righeLordo = (r: RigaCruscotto): [string, string][] => [["Carburante pagato (no IVA)", eur(r.q8Ytd)], ["Rotte fatturate negli stessi giorni", num(r.rotteCarb)], ["Per rotta", eur(r.carbLordo, 2)], ["Giorni contati", `fino al ${ggmm(r.carbFinoAl)}`]];
const righeNetto = (r: RigaCruscotto): [string, string][] => [["Carburante pagato (no IVA)", eur(r.q8Ytd)], ["Rimborso di Amazon in fattura", eur(r.rimborsoYtd)], ["Resta a tuo carico", eur(r.q8Ytd === null || r.rimborsoYtd === null ? null : Math.round((r.q8Ytd - r.rimborsoYtd) * 100) / 100)], ["Rotte fatturate negli stessi giorni", num(r.rotteCarb)], ["Per rotta", eur(r.carbNetto, 2)], ["Giorni contati", `fino al ${ggmm(r.carbFinoAl)} (fattura e rifornimenti)`]];
const righeMezzi = (r: RigaCruscotto): [string, string][] => [["Costo dei furgoni", eur(r.mezzi)], ["Rotte fatturate negli stessi giorni", num(r.rotteMezzi)], ["Per rotta", eur(r.mezziRotta, 2)]];
const righePers = (r: RigaCruscotto): [string, string][] => [["Costo SIC", eur(r.persSic)], ["Costo STD", eur(r.persStd)], ["Totale", eur(r.persSic === null || r.persStd === null ? null : r.persSic + r.persStd)], ["Rotte fatturate negli stessi mesi", num(r.rottePers)], ["Per rotta", eur(r.persTotRotta, 2)]];

export default async function CruscottoPage() {
  const user = await requireSuperAdmin();
  const c = await datiCruscotto();
  // furgoni a casa: fuori dalla cache del Cruscotto, così l'avviso delle 20 si vede subito
  const furgoniCasa = user.superAdmin ? await furgoniACasaRecenti().catch(() => null) : null;
  // ROL ed ex festività da far godere entro il 31 marzo (da dicembre a marzo): stessi conti di Buste paga e Costi
  const rolExf = await rolExfInScadenza().catch(() => null);
  // rotte che Amazon ci sta dando questa settimana contro il forecast (giro del portale): fuori dalla cache, così il giro delle 14 si vede subito
  const rvf = await rotteForecastSettimana().catch(() => null);
  const rvfTot = rvf?.totale.giorni.length ? rvf.totale : null;
  // le station senza nemmeno un giorno letto: il totale è solo delle altre, e va detto accanto al numero
  const rvfSenza = rvf ? DS_FATTURATO.filter((d) => !rvf.stazioni.some((x) => x.stazione === d && x.giorni.length > 0)) : [];
  const novita = senzaNottiGiaMostrate(c.novita, furgoniCasa?.notti ?? []);
  const um = c.ultimoMese;
  // periodo e stato di ogni numero grande: niente confronti tra periodi diversi senza saperlo (review 15/12/2026)
  const fineMeseGm = (m: string) => { const [a, b] = m.split("-").map(Number); return ggmm(new Date(Date.UTC(a, b, 0)).toISOString().slice(0, 10)); };
  const ytd = (fino: string | null) => `01/01–${ggmm(fino)}`;
  const statoFonti = (f: string[]): InfoDato["stato"] => (f.some((x) => /stima/i.test(x)) ? "stima" : "definitivo");
  // dal numero all'elenco dei furgoni: /vehicles filtra per id della station (DLZ3 accorpata in DLZ2 resta nella sua station)
  const stazioni = await db.station.findMany({ where: { active: true }, select: { id: true, code: true } }).catch(() => [] as { id: string; code: string }[]);
  const idStation = (ds: string) => (stazioni.find((s) => s.code === ds) ?? stazioni.find((s) => dsAmazon(s.code) === ds))?.id;
  const hrefFlotta = (ds: string) => { const id = ds === "Totale" ? undefined : idStation(ds); return id ? `/vehicles?station=${id}` : "/vehicles"; };
  const tot = (ds: string) => ds === "Totale";
  // chi è in forza, sul file dell'organico di questo numero: l'elenco che si apre ha le stesse persone (come in Buste paga → Organico e somministrati)
  const hrefSic = (ds: string) => `/personale-buste/anagrafica?${new URLSearchParams({ ...(tot(ds) ? {} : { station: ds }), filtro: "forza", ...(c.versioneOrganico ? { versione: c.versioneOrganico } : {}) })}`;
  const cpp = await riassuntoCruscotto(oggiRoma()).catch(() => null);
  const e3 = (x: number | null | undefined) => (x == null ? "—" : `${x.toLocaleString("it-IT", { minimumFractionDigits: 3, maximumFractionDigits: 3 })} €`);
  // ultimo mese completo contro la media dell'anno: per i costi, più alto è peggio
  const mesePrima = (mese: number | null, annoV: number | null, allaPari = true) => {
    if (!um || mese === null || annoV === null) return null;
    // fonti diverse (stima il mese, contabilità l'anno): si mostra il numero senza dire se sale o scende
    if (!allaPari) return <span className="text-ink-muted">{nomeMese(um.mese)}, da stima: {eur(mese, 2)}</span>;
    const d = mese - annoV, su = d > 0.005, giu = d < -0.005;
    return <span className={su ? "text-danger" : giu ? "text-ok" : "text-ink-muted"}>{nomeMese(um.mese)}: {eur(mese, 2)} {su ? "▲" : giu ? "▼" : "="} {su || giu ? `${eur(Math.abs(d), 2)} ${su ? "sopra" : "sotto"} l\u2019anno` : "come l\u2019anno"}</span>;
  };
  const portaleFermo = !!cpp && pacchiFermi(cpp.fineDati, oggiRoma());
  const t = c.totale;
  const righe = [...c.righe, t];
  const oggi = new Date().toLocaleDateString("it-IT", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/Rome" });
  const meseOggi = oggiRoma().slice(0, 7);
  const dCorr = pct(t.fattCorr, t.fattPrecStessiGiorni), dFc = pct(t.rotteCorr, t.rotteForecast);
  const corrFino = c.taglioCorrMin === c.taglioCorrMax ? `fino al ${ggmm(c.taglioCorrMax)}` : `tra il ${ggmm(c.taglioCorrMin)} e il ${ggmm(c.taglioCorrMax)} secondo la station`;
  const mesiPers = periodoMesi(c.mesiPersonale);
  const notaCarb = c.mesiCarbContabili.length ? `Carburante dal consuntivo contabile in ${c.mesiCarbContabili.map((m) => etichettaMese(m)).join(", ")}, negli altri mesi dai rifornimenti Q8 (scontati, senza IVA): la stessa regola di Rimborsi e Conto economico.` : "Carburante dai rifornimenti Q8 (scontati, senza IVA); quando arriva il consuntivo contabile di un mese vale quello, come in Rimborsi e Conto economico.";
  const notaYtd = `Dal 1° gennaio ${c.anno} al ${ggmm(c.finoAl)}, ultimo giorno fatturato: carburante e fatture negli stessi giorni. ${notaCarb}`;
  // gli stessi mesi e le stesse righe di «Quanto costa una rotta» (titolare 24/12/2026)
  const regolaMesi = "Sono i mesi di «Quanto costa una rotta»: fatture di tutto il mese e nessuna voce di costo che manca, gli stessi per tutte le station";
  const notaPers = c.mesiPersonale.length ? `Mesi contati: ${mesiPers} ${c.anno} (${c.fontiPersonale.join(", ")}). ${regolaMesi}. "Contabilità" = consuntivo caricato: per i SIC busta, accantonamenti, trasferte, PDR e buoni pasto, senza lo staff; per gli STD le fatture dell'agenzia. Dove manca vale il consuntivo riconciliato o la stima salvata in Costo del personale Amazon, SIC e STD ciascuno per conto suo (stessa regola del Conto economico). È il costo di tutto il personale diviso le rotte fatturate: ${percorsoMenu("/personale-rotta")} (/personale-rotta) invece divide il payroll dei soli driver per le giornate lavorate, quindi i due numeri non coincidono.` : "";
  const mesiMezzi = periodoMesi(c.mesiMezzi);
  const mesiCont = periodoMesi(c.mesiMezzi.filter((m) => !c.mesiMezziStimati.includes(m))), mesiCanoni = periodoMesi(c.mesiMezziStimati);
  const fonteMezzi = [mesiCont && `contabilità ${mesiCont}`, mesiCanoni && `canoni della flotta ${mesiCanoni}`].filter(Boolean).join(", ");
  const notaMezzi = c.mesiMezzi.length ? `Mesi contati: ${mesiMezzi} ${c.anno} (${fonteMezzi}). ${regolaMesi}. La contabilità ha noleggi, lavaggi e altri servizi, danni e multe; dove non è ancora arrivata valgono i canoni dei furgoni per i giorni a noleggio (o la fattura del noleggiatore), senza danni e multe: è una stima.` : "";
  const disponibili = (r: RigaCruscotto) => r.flotta.totale;
  // «non caricato» e «non letto» sono due cose: la prima si risolve caricando il file, la seconda ricaricando la pagina
  const nonLetto = (nome: string) => c.falliti.includes(nome), NON_LETTO = "in questo momento non si legge";
  const senzaCarb = percheManca(c.falliti, "carburanteRotta", "mancano i rifornimenti o le fatture degli stessi giorni", NON_LETTO);
  const sett = c.settimaneForecast.length ? `settimane ${c.settimaneForecast.join(", ")}` : "";
  // dal numero alla fonte: il fatturato del mese apre la vista "Rotte e € per rotta" di quel mese
  const hrefFatt = (m: string | null) => (m ? `/fatture-amazon/fatturato?anno=${m.slice(0, 4)}&mese=${Number(m.slice(5, 7))}&vista=indicatori` : "/fatture-amazon/fatturato");
  // fatturato di una station in un mese: la vista Mese × DS apre le righe di quella cella
  const hrefFattDs = (m: string | null, ds: string) => (m ? `/fatture-amazon/fatturato?anno=${m.slice(0, 4)}&mese=${Number(m.slice(5, 7))}${tot(ds) ? "" : `&ds=${ds}`}` : "/fatture-amazon/fatturato");
  // personale e furgoni: se il numero viene dal consuntivo contabile si apre quello, altrimenti la stima di Costi
  const persDaContabilita = c.fontiPersonale.some((f) => f.includes("contabilità"));
  const hrefPers = persDaContabilita ? "/fatture-amazon/rimborsi/consuntivo" : "/costi";
  const hrefMezzi = c.mezziDaContabilita ? "/fatture-amazon/rimborsi/consuntivo" : "/conto-economico";
  // se furgoni e personale vengono entrambi dal consuntivo contabile, un collegamento solo (la "i" usa l'indirizzo come chiave)
  const fontiCosti = hrefMezzi === hrefPers ? [{ href: hrefMezzi, nome: "Furgoni e personale" }, { href: "/fatture-amazon/carburante", nome: "Gasolio: spesa e rimborso" }] : [{ href: hrefMezzi, nome: "Furgoni" }, { href: "/fatture-amazon/carburante", nome: "Gasolio: spesa e rimborso" }, { href: hrefPers, nome: "Personale" }];

  // quanto fidarsi dei numeri: dal registro di completezza (in cache), per la riga degli avvisi
  const mesiAvviso = [meseSpostatoM(meseOggi, -1), meseOggi];
  const dominiAvviso: IdDominio[] = ["fatturato", "portale", "presenze-sic", "presenze-std", "carburante", "consuntivo"];
  const registro = await registroCompletezza().catch(() => null);
  const frasiDati = registro ? mesiAvviso.flatMap((m) => fraseMese(registro.righe, m, dominiAvviso)) : [];
  const dati = rigaDati(frasiDati, registro ? registro.nonLetti : null);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader pagina="/cruscotto" poi={`Cruscotto · ${oggi}`} title="Le station una accanto all'altra, e cosa è cambiato"
        subtitle="Furgoni, persone, fatturato e costi. Importi IVA esclusa." />
      <p className="-mt-10 text-xs text-ink-muted">Conti fatti alle {new Date(c.calcolatoAlle).toLocaleTimeString("it-IT", { timeZone: "Europe/Rome", hour: "2-digit", minute: "2-digit" })}: si rifanno quando cambiano i dati, al più tardi dopo un&apos;ora. La “i” accanto a un numero dice da dove viene.</p>
      <NonLetti nomi={c.falliti} />
      {/* prima i numeri, poi gli avvisi (titolare 17/12/2026): quattro numeri che portano alla loro sezione qui sotto */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <NumeroGrande etichetta={c.meseCorr ? `Fatturato di ${nomeMese(c.meseCorr)}, finora` : "Fatturato del mese"} valore={t.fattCorr === null ? null : eur(t.fattCorr)}
          info={t.fattCorr === null ? { stato: "mancante", nota: nonLetto(LETTURE.fatture) ? "Le fatture in questo momento non si leggono." : "Nessuna fattura del mese in corso." } : { stato: "parziale", periodo: corrFino, fonte: "fatture Amazon" }}
          variazione={<Variazione pct={dCorr} rispetto={`su ${nomeMese(c.mesePrec)}, stessi giorni`} />} href="#fat" vai="Vedi fatturato e rotte"
          guida={<Guida cosa="L'imponibile delle fatture Amazon del mese in corso, fino all'ultimo giorno fatturato." da="Fatturato" come="Somma delle righe di fattura del mese; il confronto è con gli stessi giorni del mese prima." perche="Dice a che punto è il mese. Station per station è nella tabella più sotto." />} />
        <NumeroGrande etichetta="Rotte della settimana contro il forecast" valore={rvfTot && rvfTot.tutte.forecast > 0 ? `${segno(rvfTot.tutte.differenzaPct)}%` : null}
          info={rvfTot && rvfTot.tutte.forecast > 0 ? { stato: "parziale", periodo: `${ggmm(rvfTot.giorni[0])}–${ggmm(rvfTot.giorni.at(-1) ?? null)}`, fonte: "giro del portale, Harmony e forecast" } : { stato: "mancante", nota: "Nessun giorno chiuso con le rotte scaricate." }}
          sotto={rvfTot && rvfTot.tutte.forecast > 0 ? <span className={sottoForecast(rvfTot.tutte.differenzaPct) ? "font-semibold text-warn" : ""}>{num(rvfTot.tutte.rotte)} rotte contro {num(rvfTot.tutte.forecast)} previste, stessi giorni, tutti i tipi insieme{rvfSenza.length > 0 && `. Mancano ${rvfSenza.join(", ")}: non è tutta Amazon`}</span> : undefined} href={rvfTot && rvfTot.tutte.forecast > 0 ? "#rvf" : "/portale-amazon#forecast"} vai="Vedi rotte contro forecast"
          guida={<Guida cosa="Le rotte della settimana Amazon in corso contro quelle del forecast, negli stessi giorni." da="Rotte fatte" come="Solo i giorni chiusi con le rotte scaricate; dove c'è Harmony valgono le rotte pagate." perche="È il primo segnale di una settimana sotto o sopra le attese." />} />
        <NumeroGrande etichetta="Furgoni liberi nel giorno più pieno" valore={t.furgoniLiberi === null ? null : num(t.furgoniLiberi)}
          info={t.furgoniLiberi === null ? { stato: "mancante", nota: nonLetto(LETTURE.furgoni) ? "L'elenco dei mezzi in questo momento non si legge." : nonLetto(LETTURE.forecast) ? "Il forecast in questo momento non si legge." : t.rottaMax?.parziale ? "Nel forecast mancano le next dei prossimi giorni." : "Serve il forecast delle prossime settimane." } : { stato: "stima", periodo: "da oggi, prossime settimane", fonte: "forecast ed elenco dei furgoni" }}
          sotto={<>{num(t.flotta.totale)} furgoni possono uscire oggi{t.rottaMax && !t.rottaMax.parziale ? <>, da oggi ne servono al massimo {num(t.rottaMax.valore)}</> : null}</>} href="#cap" vai="Vedi la capacità"
          guida={<Guida cosa="Quanti furgoni restano liberi, sommando le station, nel giorno più pieno di ognuna, da oggi e per le prossime settimane." da="Forecast ed elenco dei furgoni" come={`Furgoni che possono uscire meno quelli che servono, station per station, poi sommati: ogni station deve avere i suoi furgoni nel suo giorno più pieno. I giorni già passati non contano. ${SPIEGA_DISPONIBILI}`} perche="Dice se servono altri furgoni, o se se ne possono restituire." />} />
        <NumeroGrande etichetta="Personale per rotta" valore={t.persTotRotta === null ? null : eur(t.persTotRotta, 2)}
          info={t.persTotRotta === null ? { stato: "mancante", nota: nonLetto(LETTURE.conto) || nonLetto(LETTURE.fatture) ? "In questo momento non si legge." : "Serve almeno un mese con tutte le fatture e tutte le voci di costo." } : { stato: statoFonti(c.fontiPersonale), periodo: mesiPers, fonte: c.fontiPersonale.join(", ") }}
          sotto={t.persTotRotta !== null && t.fattRottaPers ? <>{num((t.persTotRotta / t.fattRottaPers) * 100, 1)}% del fatturato per rotta degli stessi mesi</> : undefined} href="#cos" vai="Vedi i costi per rotta"
          guida={<Guida cosa="Quanto costa il personale (SIC e STD) per ogni rotta fatturata, nei mesi pieni dell'anno." da="Conto economico e fatture Amazon" come="Costo del personale dei mesi contati ÷ rotte fatturate degli stessi mesi. I mesi sono quelli di «Quanto costa una rotta»: fatture complete e nessuna voce di costo che manca; la percentuale è sul fatturato per rotta degli stessi mesi." perche="Il personale è la voce più grande: qui si vede quanto pesa." />} />
      </div>
      {/* gli avvisi sui dati in una riga sola, che si apre: dicono quanto fidarsi dei numeri, non sono la prima cosa da leggere */}
      <details className={`rounded-card border px-4 py-3 text-sm ${dati.tono === "danger" ? "border-danger/40 bg-danger-soft" : dati.tono === "warn" ? "border-warn/40 bg-warn-soft" : "border-line bg-surface-raised"}`}>
        <summary className="cursor-pointer font-semibold">{dati.testo}<span className="font-normal text-ink-muted"> · apri per vedere cosa manca e come leggere i numeri</span></summary>
        <div className="mt-3 flex flex-col gap-3">
          <AvvisoDatiMancanti registro={registro} />
          <MeseIncompleto mesi={mesiAvviso} domini={dominiAvviso} cosa="i numeri del Cruscotto per quel mese" />
          <p className="text-xs text-ink-muted">Ogni numero grande ha il suo periodo e il suo stato: <span className="badge-ok">definitivo</span> <span className="badge-warn">parziale</span> (mese in corso, solo i giorni già fatturati) <span className="badge-info">stima</span> <span className="badge-danger">manca</span>. Non confrontare un numero parziale con uno di un mese intero. Persone e mezzi si contano in modo diverso nelle varie pagine: <Link className="text-brand underline" href="/controlli/totali">Totali a confronto</Link>.</p>
        </div>
      </details>
      <div className="flex flex-wrap gap-2 text-sm print:hidden">
        <Link href="/home" className="btn-secondary">Da fare</Link>
        <Link href="/conto-economico" className="btn-secondary">Quanto ci resta</Link>
        <Link href="/fatture-amazon/carburante" className="btn-secondary">Gasolio: spesa e rimborso</Link>
        <Link href="/personale-buste/archivio?vista=recap" className="btn-secondary">{PERSONE_PER_MESE}</Link>
      </div>

      {furgoniCasa && (
        <section aria-labelledby="casa" className={`card p-4 md:p-5 ${furgoniCasa.notti.length ? "border-danger bg-danger-soft" : ""}`}>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="casa" className="text-[19px] font-semibold">{furgoniCasa.notti.length ? `🚨 Furgoni a casa di un lavoratore · ${furgoniCasa.etichetta}` : "Furgoni a casa di un lavoratore"}<Guida cosa="I furgoni che la telematica ha trovato fermi a casa di un lavoratore la sera, ancora da verificare." da="Lo scarico della telematica delle 20 (giornata in corso) e quello della notte, con gli indirizzi di casa delle buste (DER2 e GLS)." come="Ultima sosta della sera vicino alla via di casa di un lavoratore. Alle 20 è un sospetto (il furgone può ancora tornare in sede); il giro della notte lo conferma o lo toglie." perche="Il furgone non deve restare la notte a casa del lavoratore senza autorizzazione." /></h2>
            <AttivaNotifiche />
          </div>
          {furgoniCasa.notti.length ? (
            <ul className="mt-2 flex flex-col gap-1 text-sm">{furgoniCasa.notti.map((n) => <li key={n.id}><Link className="font-semibold text-brand underline" href={`/telematica/furgoni-casa?giorno=${n.giorno}`}>{n.targa}</Link> ({n.station}) in {n.luogo}, casa di {n.persona}{n.dalle ? ` dalle ${n.dalle}` : ""}{n.autista ? ` · guidava ${n.autista}` : ""}</li>)}</ul>
          ) : <p className="mt-1 text-sm text-ink-muted">Nessun furgone da verificare {furgoniCasa.etichetta}{furgoniCasa.etichetta === "ieri sera" ? " (il controllo di stasera non è ancora passato)" : ""}. Il controllo gira ogni sera alle 20 e di notte.</p>}
        </section>
      )}

      {novita.length > 0 && (
        <section aria-labelledby="nov" className="card p-4 md:p-5">
          <h2 id="nov" className="text-[19px] font-semibold">Cosa è cambiato negli ultimi 3 giorni<Guida cosa="Le cose nuove dagli ultimi tre giorni: casi comparsi nei controlli, furgoni rimasti la notte a casa di un lavoratore, file caricati. Le notti scritte nel riquadro dei furgoni a casa, qui sopra, non si ripetono." da="Le date che ogni sezione del sito salva già quando registra un caso o un caricamento." come="Si prendono i casi dei controlli comparsi per la prima volta, le notti a casa e i caricamenti con data negli ultimi tre giorni, dal più recente." perche="Per accorgerti di cosa è cambiato senza aprire ogni pagina." /></h2>
          <ul className="mt-2 flex flex-col gap-1.5 text-sm">
            {novita.slice(0, 12).map((n, i) => <li key={i} className="flex flex-wrap items-baseline gap-x-2"><span className="w-12 shrink-0 font-mono text-xs text-ink-muted">{ggmm(n.giorno)}</span><span aria-hidden className={`inline-block h-2 w-2 shrink-0 rounded-full ${n.tipo === "controllo" ? "bg-danger" : "bg-slate-300"}`} /><Link className="hover:underline" href={n.href}>{n.testo}</Link></li>)}
          </ul>
          {novita.length > 12 && <p className="mt-2 text-xs text-ink-muted">E altre {novita.length - 12}. Tutti i casi aperti sono in <Link className="text-brand underline" href="/controlli">Cosa non torna</Link>.</p>}
        </section>
      )}
      {rolExf && rolExf.totali.persone > 0 && (() => {
        const giorni = Math.ceil((Date.parse(rolExf.scadenza + "T23:59:59Z") - Date.now()) / 864e5);
        const perStation = [...new Set(rolExf.persone.map((p) => p.station))].sort().map((st) => {
          const xs = rolExf.persone.filter((p) => p.station === st);
          return { st, persone: xs.length, ore: xs.reduce((a, p) => a + p.rol + p.exfest, 0), valore: xs.reduce((a, p) => a + (p.valore ?? 0), 0) };
        });
        const h = (x: number) => `${x.toLocaleString("it-IT", { maximumFractionDigits: 1 })} h`;
        const mesi = Math.max(1, rolExf.mesiRestanti);
        return (
          <section aria-labelledby="rolexf" className={`card p-4 md:p-5 ${giorni <= 31 ? "border-danger" : "border-warn"}`}>
            <h2 id="rolexf" className="text-[19px] font-semibold">ROL ed ex festività {rolExf.anno} da smaltire entro il {rolExf.scadenza.split("-").reverse().join("/")}<Guida cosa="Le ore di ROL ed ex festività dei SIC ancora da godere: entro il 31 marzo, altrimenti si pagano nella busta di aprile." da="Le buste paga in archivio, con il goduto del tracking del mese non ancora in busta; il valore dall'anagrafica dei costi (CDL)." come="Fino alla busta di dicembre: residuo previsto al 31/12 (saldo + maturato dei mesi che mancano). Da gennaio: saldo in busta meno il maturato del nuovo anno. Ore al mese = ore ÷ mesi che mancano a marzo. Percentuale: la station sul totale." perche="Le ore non godute entro marzo diventano soldi in busta: vanno programmate adesso." fonte={{ href: "/costi/ferie", nome: "Ferie e permessi" }} /></h2>
            <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-4">
              <Tessera titolo="Ore da smaltire" valore={h(rolExf.totali.rol + rolExf.totali.exfest)} tono={giorni <= 31 ? "danger" : undefined} href="/personale-buste?scheda=ferie#rol-exf" sotto={`${h(rolExf.totali.rol)} ROL · ${h(rolExf.totali.exfest)} ex fest.`}><RigheSuggerimento righe={perStation.map((x) => [x.st, h(x.ore)] as [string, string])} nota="Per station." /></Tessera>
              <Tessera titolo="Persone" valore={num(rolExf.totali.persone)} href="/personale-buste?scheda=ferie#rol-exf" sotto="SIC con ore ancora da godere"><RigheSuggerimento righe={perStation.map((x) => [x.st, num(x.persone)] as [string, string])} nota="Per station." /></Tessera>
              <Tessera titolo="Valore" valore={eur(rolExf.totali.valore)} href="/costi/ferie" sotto="da pagare ad aprile se non goduti"><RigheSuggerimento righe={perStation.map((x) => [x.st, `${eur(x.valore)} · ${fmtQuota(quota(x.valore, rolExf.totali.valore), "")}`] as [string, string])} nota="Per station, con il peso sul totale. GLS senza valore: non è nell'anagrafica dei costi." /></Tessera>
              <Tessera titolo="Tempo che resta" valore={`${giorni} giorni`} tono={giorni <= 31 ? "danger" : undefined} href="/personale-buste?scheda=ferie#rol-exf" sotto={`${h((rolExf.totali.rol + rolExf.totali.exfest) / mesi)} al mese da programmare`}><span className="block">Ore da far godere ogni mese da qui a marzo, su tutte le station.</span></Tessera>
            </div>
          </section>
        );
      })()}
      <section aria-labelledby="st" className="card p-4 md:p-5">
        <h2 id="st" className="scroll-mt-28 text-[19px] font-semibold">Station per station<Guida cosa="I numeri del Cruscotto divisi per station: capacità, fatturato, rotte e costi per rotta." da="Flotta, forecast, organico, fatture Amazon, Q8, Costi e consuntivo contabile" come={`Sotto ogni costo per rotta, in piccolo, il suo peso sul fatturato per rotta della stessa DS negli stessi mesi. Rotta max = il giorno più pieno da oggi in avanti, in questa settimana e nelle due dopo; nel totale si sommano le station, ognuna con il suo giorno. Liberi = furgoni disponibili meno la rotta massima. Furgoni disponibili = in servizio, più i sostitutivi solo se coprono un mezzo segnato in officina: il sostitutivo prende il posto di un furgone guasto, non si somma (81 in servizio e 15 sostitutivi = 81). Carburante: ${notaYtd}${notaPers ? ` Personale: ${notaPers}` : ""}${notaMezzi ? ` Furgoni: ${notaMezzi}` : ""} Tocca un numero per il suo dettaglio: furgoni → elenco dei mezzi della station; rotta massima e forecast → Rotte previste; liberi → la tabella della rotta massima; SIC → chi è in forza nell'anagrafica HR della station; STD → elenco dei somministrati; fatturato → righe di fattura della station nel mese; rotte → Rotte e € per rotta; costi → la pagina da cui viene il costo.`} perche="Per vedere quale station va peggio e su cosa." /></h2>
        <p className="mt-1 text-xs text-ink-muted">In rosso: furgoni che non bastano per la rotta massima, fatturato o rotte sotto il confronto, carburante che resta a carico. Sotto ogni costo per rotta, in piccolo, il suo peso in % sul fatturato per rotta della stessa DS negli stessi mesi.</p>
        <div className="mt-2 overflow-x-auto">
          <table className="table-base text-sm">
            <thead>
              <tr><th rowSpan={2}>DS</th><th colSpan={5} className="text-center">Capacità</th><th colSpan={3} className="text-center">Fatturato €</th><th colSpan={4} className="text-center">Rotte</th><th colSpan={6} className="text-center">Costi per rotta €</th></tr>
              <tr>
                <th className="text-right">Furgoni</th><th className="text-right">Rotta max</th><th className="text-right">Liberi</th><th className="text-right">SIC</th><th className="text-right">STD</th>
                <th className="text-right">{nomeMese(c.mesePrec)}</th><th className="text-right">{nomeMese(c.meseCorr)}</th><th className="text-right">su stessi giorni</th>
                <th className="text-right">{c.anno}</th><th className="text-right">{nomeMese(c.meseCorr)}</th><th className="text-right">Forecast</th><th className="text-right">Scarto</th>
                <th className="text-right">Furgoni</th><th className="text-right">Carb. lordo</th><th className="text-right">Carb. netto</th><th className="text-right">SIC</th><th className="text-right">STD</th><th className="text-right">Personale</th>
              </tr>
            </thead>
            <tbody>
              {righe.map((r) => (
                <tr key={r.ds} className={r.ds === "Totale" ? "font-semibold" : ""}>
                  <td>{DS_FATTURATO.includes(r.ds) ? <Link href={`/panoramica/station?ds=${r.ds}`} title={`Apri ${r.ds} in una schermata`} className="font-semibold text-brand hover:underline">{r.ds}</Link> : r.ds}</td>
                  <td className="whitespace-nowrap text-right font-mono"><Apri href={hrefFlotta(r.ds)} titolo="Apri l'elenco dei furgoni">{num(r.flotta.totale)}</Apri><Suggerimento><RigheSuggerimento righe={righeFlotta(r)} /></Suggerimento></td>
                  <td className="text-right font-mono"><Apri href={conDs("/fatture-amazon/forecast", r.ds)} titolo={r.rottaMax ? `${quandoMassima(r.rottaMax)}: apri il forecast` : "Apri il forecast"}>{r.rottaMax ? num(r.rottaMax.valore) : "—"}</Apri>{r.rottaMax?.parziale ? <span className="ml-1 text-xs font-normal text-ink-muted">parziale</span> : null}</td>
                  <td className={`text-right font-mono ${r.furgoniLiberi !== null && r.furgoniLiberi < 0 ? "font-semibold text-danger" : ""}`}>{r.furgoniLiberi === null ? "—" : <Apri href="#rm" titolo="Furgoni e rotta massima settimana per settimana">{segno(r.furgoniLiberi, 0)}</Apri>}</td>
                  <td className="text-right font-mono"><Apri href={hrefSic(r.ds)} titolo="Apri chi è in forza nell'anagrafica HR">{num(r.sic)}</Apri></td><td className="text-right font-mono"><Apri href={tot(r.ds) ? "/personale-buste?scheda=organico#std" : `/personale-buste?scheda=organico&ds=${r.ds}#std`} titolo="Apri l'elenco dei somministrati">{num(r.std)}</Apri></td>
                  <td className="text-right font-mono"><Apri href={hrefFattDs(c.mesePrec, r.ds)} titolo="Apri le righe di fattura">{num(c.mesePrec ? r.fattPrec : null)}</Apri></td><td className="text-right font-mono"><Apri href={hrefFattDs(c.meseCorr, r.ds)} titolo="Apri le righe di fattura">{num(r.fattCorr)}</Apri></td><td className="text-right font-mono"><Scarto v={pct(r.fattCorr, r.fattPrecStessiGiorni)} /></td>
                  <td className="text-right font-mono"><Apri href={`/fatture-amazon/fatturato?anno=${c.anno}&vista=indicatori`} titolo="Apri Rotte e € per rotta">{num(r.rotteYtd)}</Apri></td><td className="text-right font-mono"><Apri href={hrefFatt(c.meseCorr)} titolo="Apri Rotte e € per rotta del mese">{num(r.rotteCorr)}</Apri></td><td className="text-right font-mono"><Apri href={conDs("/fatture-amazon/forecast", r.ds)} titolo="Apri il forecast">{num(r.rotteForecast)}</Apri></td><td className="text-right font-mono"><Scarto v={pct(r.rotteCorr, r.rotteForecast)} /></td>
                  <td className="whitespace-nowrap text-right font-mono"><Apri href={tot(r.ds) ? hrefMezzi : `/conto-economico?ds=${r.ds}#per-ds`}>{num(r.mezziRotta, 2)}</Apri><Quota valore={r.mezziRotta} base={r.fattRottaMezzi} su="" className="block" /><Suggerimento><RigheSuggerimento righe={righeMezzi(r)} /></Suggerimento></td>
                  <td className="whitespace-nowrap text-right font-mono"><Apri href={conDs("/fatture-amazon/carburante", r.ds)}>{num(r.carbLordo, 2)}</Apri><Quota valore={r.carbLordo} base={r.fattRotta} su="" className="block" /><Suggerimento><RigheSuggerimento righe={righeLordo(r)} /></Suggerimento></td>
                  <td className={`whitespace-nowrap text-right font-mono ${r.carbNetto !== null && r.carbNetto > 0 ? "font-semibold text-danger" : ""}`}><Apri href={conDs("/fatture-amazon/carburante", r.ds)}>{num(r.carbNetto, 2)}</Apri><Quota valore={r.carbNetto} base={r.fattRotta} su="" className="block" /><Suggerimento><RigheSuggerimento righe={righeNetto(r)} /></Suggerimento></td>
                  <td className="text-right font-mono"><Apri href={tot(r.ds) ? hrefPers : `/conto-economico?ds=${r.ds}#per-ds`}>{num(r.persSicRotta, 2)}</Apri><Quota valore={r.persSicRotta} base={r.fattRottaPers} su="" className="block" /></td><td className="text-right font-mono"><Apri href={tot(r.ds) ? hrefPers : `/conto-economico?ds=${r.ds}#per-ds`}>{num(r.persStdRotta, 2)}</Apri><Quota valore={r.persStdRotta} base={r.fattRottaPers} su="" className="block" /></td>
                  <td className="whitespace-nowrap text-right font-mono"><Apri href={tot(r.ds) ? hrefPers : `/conto-economico?ds=${r.ds}#per-ds`}>{num(r.persTotRotta, 2)}</Apri><Quota valore={r.persTotRotta} base={r.fattRottaPers} su="" className="block" /><Suggerimento><RigheSuggerimento righe={righePers(r)} /></Suggerimento></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-ink-muted">Liberi = furgoni disponibili (in servizio; i sostitutivi coprono i guasti) meno la rotta massima. Come sono contati i costi: tocca la “i” del titolo.</p>
      </section>

      {/* il resto ripete i numeri in testa e la riga Totale delle station: chiuso, con i numeri già scritti nella riga (titolare 24/12/2026) */}
      <div className="flex flex-col gap-3">
        {rvfTot && rvfTot.tutte.forecast > 0 && (
          <Esplodi id="rvf" titolo="Rotte di questa settimana contro il forecast" riassunto={inRiga(riassuntoRotte(rvfTot.tutte))}>
            <p className="mb-3 text-sm text-ink-muted">La settimana Amazon in corso, da domenica a sabato.<Guida
              cosa="Quante rotte Amazon ci ha dato questa settimana (domenica-sabato) rispetto al forecast, solo nei giorni con le rotte già scaricate; il dettaglio per DS e per tipo (next, same, SWA/Micro) è nella pagina Rotte fatte."
              da="Una fonte sola per ogni giorno e DS: le rotte che Amazon paga secondo Harmony dove ci sono già, altrimenti le rotte eseguite lette dal giro del portale. Forecast: file PROF next/same."
              come={`Mele con mele: per ogni DS solo i giorni chiusi con le rotte scaricate, contro il forecast degli stessi giorni. Harmony si conta come la fattura (stesse classi: cargo 2 blocchi = 1 rotta, same day = A + max(B, C)). Dove Harmony manca, le rotte del giro contate come le paga Amazon: next = rotte a blocco pieno con più di ${rvf!.soglia} pacchi, same = A + max(B, C), SWA/Micro = ogni ritiro MFN più la micro cargo di DLO4 (fuori dalle next: ha una tariffa sua). Forecast: ultima versione per DS e giorno, come nella pagina Rotte previste.`}
              perche="Per sapere subito se Amazon ci dà più o meno rotte del previsto, senza aspettare le fatture." /></p>
            <p className="text-sm">
              <Link href="/portale-amazon" className="text-2xl font-bold tabular-nums hover:underline">{segno(rvfTot.tutte.differenzaPct)}%</Link>{" "}
              <span className="text-ink-muted">{num(rvfTot.tutte.rotte)} rotte contro {num(rvfTot.tutte.forecast)} di forecast, tutti i tipi insieme, settimana {rvf!.settimana}, stessi giorni: {rvfTot.giorni.map((d) => d.split("-").reverse().slice(0, 2).join("/")).join(", ")}{rvf!.ultimoLive ? "" : " · il giro di oggi non è ancora stato fatto"}{rvfTot.mancanti.length ? " · qualche giorno non è ancora scaricato e resta fuori" : ""}.{" "}
                {rvfTot.giorniHarmony.length === 0 ? "Fonte: rotte eseguite del giro (Harmony non ha ancora questi giorni)." : rvfTot.giorniHarmony.length === rvfTot.giorni.length && rvf!.stazioni.every((x) => x.giorniHarmony.length === x.giorni.length) ? "Fonte: rotte pagate secondo Harmony." : "Fonte: rotte pagate secondo Harmony dove ci sono, eseguite del giro negli altri giorni."}</span>{" "}
              <Link href="/portale-amazon#forecast" className="font-semibold text-brand hover:underline">Next, Same day e SWA/Micro uno per uno</Link>
            </p>
          </Esplodi>
        )}

        <Esplodi id="cap" titolo="Capacità" riassunto={inRiga(riassuntoCapacita(t))}>
          <p className="mb-3 text-sm text-ink-muted">Furgoni e persone di oggi, accanto alla rotta massima in arrivo.<Guida cosa="Furgoni delle station Amazon, rotta massima prevista e persone SIC e STD in forza." da="Flotta, forecast, organico HR e file Query STD-SL dell'agenzia" come="Furgoni disponibili = in servizio, più i sostitutivi solo se coprono un mezzo segnato in officina: il sostitutivo prende il posto di un furgone guasto, non si somma (81 in servizio e 15 sostitutivi = 81). I mezzi a uso ufficio non contano. Rotta massima = il giorno con più furgoni fuori, da oggi e per le prossime settimane di forecast, station per station; il totale è la somma. Persone dall'ultimo file caricato. Tocca un numero per aprire la pagina da cui viene." perche="Per vedere subito se furgoni e persone bastano per le rotte in arrivo." /></p>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Tessera titolo="Furgoni Amazon" badge={nonLetto(LETTURE.furgoni) ? { stato: "mancante", fonte: "anagrafica dei mezzi" } : { stato: "definitivo", periodo: "oggi", fonte: "anagrafica dei mezzi", nota: "Disponibili per le rotte: in servizio più i sostitutivi che coprono un furgone in officina. Uffici, dismessi e GLS fuori. Altre pagine contano in altro modo: vedi Cosa non torna → Totali a confronto." }} valore={num(t.flotta.totale)} href="/dashboard" sotto={`${num(t.flotta.attivi)} in servizio · GLS ${num(c.gls.flotta.totale)}`}><RigheSuggerimento righe={righeFlotta(t)} nota={`Furgoni disponibili delle station Amazon. ${SPIEGA_DISPONIBILI}`} /></Tessera>
            <Tessera titolo="Rotta massima in arrivo" badge={{ stato: !t.rottaMax ? "mancante" : t.rottaMax.parziale ? "parziale" : "stima", periodo: t.rottaMax ? (t.rottaMax.week === null ? "da oggi" : `da oggi, sett. ${t.rottaMax.week}`) : undefined, fonte: "forecast Amazon (previsione)" }} valore={t.rottaMax ? num(t.rottaMax.valore) : "—"} href="/fatture-amazon/forecast/storico#furgoni" sotto={t.rottaMax ? quandoMassima(t.rottaMax) : nonLetto(LETTURE.forecast) ? NON_LETTO : "nessun forecast caricato"}>
              <span className="block">Il giorno con più furgoni fuori, da oggi in avanti, in questa settimana e nelle due dopo{sett ? ` (${sett})` : ""}: rotte next con furgone più il giro same day più grande. Nel totale si somma il giorno più pieno di ogni station, anche se non è lo stesso: ognuna deve avere i suoi furgoni.</span>
            </Tessera>
            <Tessera titolo="Persone SIC" badge={c.versioneOrganico ? { stato: "definitivo", periodo: `organico al ${fineMeseGm(c.versioneOrganico)}`, fonte: "file HR dell'organico", nota: "In forza nelle 7 DS Amazon. Buste paga → Organico e somministrati conta tutte le station del file: vedi Cosa non torna → Totali a confronto." } : { stato: "mancante", fonte: "file HR dell'organico" }} valore={num(t.sic)} href="/personale-buste?scheda=organico" sotto={c.versioneOrganico ? `organico HR di ${nomeMese(c.versioneOrganico)}` : nonLetto(LETTURE.organico) ? NON_LETTO : "organico HR non caricato"}><span className="block">Dipendenti in forza nell&apos;ultimo file HR dell&apos;organico (Amazon), senza chi è già uscito.</span>
              {c.inBusta.SIC && <RigheSuggerimento righe={[[`Con una busta a ${nomeMese(c.inBusta.SIC.mese)}`, num(c.inBusta.SIC.totale)]]} nota={`Dalle buste in archivio. Mese per mese: Buste paga → Cedolini → ${PERSONE_PER_MESE}.`} />}</Tessera>
            <Tessera titolo="Persone STD" badge={c.versioneStd ? { stato: "definitivo", periodo: `file al ${ggmm(c.versioneStd)}`, fonte: "Query STD-SL dell'agenzia", nota: "Attivi nelle 7 DS Amazon. Buste paga → Organico e somministrati conta anche i contratti su più station o senza station: vedi Cosa non torna → Totali a confronto." } : { stato: "mancante", fonte: "Query STD-SL dell'agenzia" }} valore={num(t.std)} href="/personale-buste?scheda=organico#std" sotto={c.versioneStd ? `file agenzia al ${ggmm(c.versioneStd)} · GLS ${num(c.gls.std)}` : nonLetto(LETTURE.std) ? NON_LETTO : "file dell'agenzia non caricato"}><span className="block">Somministrati con contratto attivo nell&apos;ultimo file &quot;Query STD-SL&quot; dell&apos;agenzia, per station Amazon.</span>
              {c.inBusta.STD && <RigheSuggerimento righe={[[`Con una busta a ${nomeMese(c.inBusta.STD.mese)}`, num(c.inBusta.STD.totale)]]} nota={`Dalle buste in archivio. Mese per mese: Buste paga → Cedolini → ${PERSONE_PER_MESE}.`} />}</Tessera>
          </div>
        </Esplodi>

        <Esplodi id="rm" titolo="Rotta massima per station: questa settimana e le prossime due" riassunto={inRiga(riassuntoRottaMassima(c.righe, c.rotteMax, nonLetto(LETTURE.forecast)))}>
          <p className="mb-3 text-sm text-ink-muted">Il giorno con più furgoni fuori insieme (rotte next con furgone più il giro same day più grande), dall&apos;ultimo forecast caricato. Di questa settimana contano solo i giorni da oggi in avanti. In rosso dove supera i furgoni disponibili (in servizio; i sostitutivi coprono i guasti, non si sommano).<Guida cosa="Per ogni station, il giorno della settimana con più furgoni fuori insieme, accanto ai furgoni disponibili." da="Forecast (ultimo caricato) e flotta" come="Rotte next con furgone più il giro same day più grande, nel giorno più carico della settimana; di questa settimana, da oggi in avanti. L'ultima colonna è la settimana più alta di ogni station, e il suo totale è quanti furgoni servono in tutto. Furgoni disponibili = in servizio, più i sostitutivi solo se coprono un mezzo segnato in officina: il sostitutivo prende il posto di un furgone guasto, non si somma (81 in servizio e 15 sostitutivi = 81). In rosso dove la rotta massima supera i disponibili. Tocca il numero dei furgoni per l'elenco dei mezzi della station, quello di una settimana per il forecast." perche="Per accorgersi in anticipo di dove mancano furgoni." fonte={{ href: "/fatture-amazon/forecast/storico#furgoni", nome: "Rotte previste: storico e furgoni" }} /></p>
          <div className="mt-2 overflow-x-auto">
            <table className="table-base text-sm">
              <thead><tr><th>DS</th><th className="text-right">Furgoni disponibili</th>{c.rotteMax.map((w) => <th key={w.settimana} className="text-right">Sett. {w.week} · {w.settimana <= oggiRoma() ? "questa, da oggi" : `dal ${ggmm(w.settimana)}`}</th>)}{c.rotteMax.length > 0 && <th className="text-right">Ne servono</th>}</tr></thead>
              <tbody>
                {righe.map((r) => (
                  <tr key={r.ds} className={r.ds === "Totale" ? "font-semibold" : ""}>
                    <td>{r.ds}</td><td className="text-right font-mono"><Apri href={hrefFlotta(r.ds)} titolo="Apri l'elenco dei furgoni">{num(disponibili(r))}</Apri></td>
                    {c.rotteMax.map((w) => { const v = r.ds === "Totale" ? { valore: w.totale, parziale: w.parziale } : w.perDs[r.ds]; return (
                      <td key={w.settimana} className={`text-right font-mono ${v && v.valore > (disponibili(r) ?? Infinity) ? "font-semibold text-danger" : ""}`}>{v ? <Apri href={conDs("/fatture-amazon/forecast", r.ds)} titolo="Apri il forecast">{num(v.valore)}</Apri> : "—"}{v && "dettaglio" in v && v.dettaglio ? <Suggerimento><RigheSuggerimento righe={[["Giorno più carico", new Date(`${v.dettaglio.data}T12:00:00Z`).toLocaleDateString("it-IT", { weekday: "short", day: "2-digit", month: "2-digit", timeZone: "UTC" })], ["Next con furgone", num(v.dettaglio.next)], ["Same day (giro più grande)", num(v.dettaglio.same)], ["Rotta massima", num(v.dettaglio.next + v.dettaglio.same)], ["Cargo bike (senza furgone, non contano)", num(v.dettaglio.cargo)], ["Rotte del forecast, cargo bike comprese", num(v.dettaglio.next + v.dettaglio.cargo)]]} nota="Il forecast conta anche le cargo bike; qui contano solo i mezzi a quattro ruote. Same day: si aggiunge il giro più grande tra A, B e C, che esce nello stesso giorno del next." /></Suggerimento> : null}{v?.parziale ? <span className="ml-1 text-xs font-normal text-ink-muted">parziale</span> : null}</td>
                    ); })}
                    {c.rotteMax.length > 0 && <td className={`text-right font-mono font-semibold ${r.furgoniLiberi !== null && r.furgoniLiberi < 0 ? "text-danger" : ""}`} title={r.rottaMax ? quandoMassima(r.rottaMax) : undefined}>{num(r.rottaMax?.valore ?? null)}{r.rottaMax?.parziale ? <span className="ml-1 text-xs font-normal text-ink-muted">parziale</span> : null}</td>}
                  </tr>
                ))}
                {!c.rotteMax.length && <tr><td colSpan={2} className="text-ink-muted">{nonLetto(LETTURE.forecast) ? "Il forecast in questo momento non si legge." : "Nessun forecast caricato per queste settimane."}</td></tr>}
              </tbody>
            </table>
          </div>
        </Esplodi>

        <Esplodi id="fat" titolo="Fatturato e rotte" riassunto={inRiga(riassuntoFatturato({ mesePrec: c.mesePrec, meseCorr: c.meseCorr, fattPrec: t.fattPrec, fattCorr: t.fattCorr, variazione: dCorr, controForecast: dFc, nonLette: nonLetto(LETTURE.fatture) }))}>
          <p className="mb-3 text-sm text-ink-muted">L&apos;ultimo mese completo, il mese in corso e le rotte dell&apos;anno.<Guida cosa="Fatturato Amazon dell'ultimo mese completo e del mese in corso, rotte da inizio anno e rotte del mese contro il forecast." da="Fatture Amazon e forecast" come="Imponibile delle righe di fattura; il mese in corso conta solo i giorni già fatturati ed è confrontato con gli stessi giorni del mese prima." perche="Per capire se il lavoro e i ricavi vanno come previsto." fonte={{ href: hrefFatt(c.meseCorr ?? c.mesePrec), nome: "Fatturato" }} /></p>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Tessera titolo={`Fatturato ${nomeMese(c.mesePrec)}`} badge={c.mesePrec ? { stato: "definitivo", periodo: `${nomeMese(c.mesePrec)} intero`, fonte: "fatture Amazon" } : { stato: "mancante", fonte: "fatture Amazon" }} valore={eur(c.mesePrec ? t.fattPrec : null)} href={hrefFatt(c.mesePrec)} sotto="ultimo mese completo"><span className="block">Tutte le righe di fattura Amazon del mese (imponibile). È l&apos;ultimo mese con tutte le station fatturate fino all&apos;ultimo giorno.</span></Tessera>
            <Tessera titolo={`Fatturato ${nomeMese(c.meseCorr)}`} badge={c.meseCorr ? { stato: "parziale", periodo: `01–${ggmm(c.taglioCorrMax)}`, fonte: "fatture Amazon", nota: "Mese in corso: solo i giorni già fatturati. Non confrontarlo con un mese intero." } : undefined} valore={eur(t.fattCorr)} href={hrefFatt(c.meseCorr)} sotto={c.meseCorr ? <>{corrFino} · <Scarto v={dCorr} /> su {nomeMese(c.mesePrec)}</> : nonLetto(LETTURE.fatture) ? NON_LETTO : "nessuna fattura dopo l'ultimo mese completo"}>
              <RigheSuggerimento righe={[[`${nomeMese(c.meseCorr)} ${corrFino}`, eur(t.fattCorr)], [`${nomeMese(c.mesePrec)}, stessi giorni`, eur(t.fattPrecStessiGiorni)]]} nota="Mese ancora incompleto: conta solo i giorni già fatturati. Il confronto è con gli stessi giorni del mese prima." />
            </Tessera>
            <Tessera titolo={`Rotte ${c.anno}`} badge={nonLetto(LETTURE.fatture) ? { stato: "mancante", fonte: "fatture Amazon" } : { stato: "definitivo", periodo: ytd(c.finoAl), fonte: "fatture Amazon" }} valore={num(t.rotteYtd)} href={`/fatture-amazon/fatturato?anno=${c.anno}&vista=indicatori`} sotto={`dal 1° gennaio al ${ggmm(c.finoAl)}`}><span className="block">Rotte fatturate da inizio anno: next tutte, same day A più il maggiore tra B e C per giorno (B e C le fa lo stesso furgone). Stessa regola di Fatturato → Rotte e € per rotta.</span></Tessera>
            <Tessera titolo={`Rotte ${nomeMese(c.meseCorr)} contro forecast`} badge={c.meseCorr ? { stato: "parziale", periodo: `01–${ggmm(c.taglioCorrMax)}`, fonte: "fatture Amazon e forecast" } : undefined} valore={num(t.rotteCorr)} href="/fatture-amazon/forecast" sotto={t.rotteForecast === null ? nonLetto(LETTURE.forecast) || nonLetto(LETTURE.fatture) ? NON_LETTO : "forecast non disponibile per questi giorni" : <>forecast {num(t.rotteForecast)} · <Scarto v={dFc} /></>}>
              <RigheSuggerimento righe={[["Rotte fatturate", num(t.rotteCorr)], ["Rotte previste dal forecast", num(t.rotteForecast)]]} nota={`Stessi giorni (${corrFino}). Forecast = ultima versione caricata, contato come le rotte fatturate: next più same A più il maggiore tra B e C.`} />
            </Tessera>
          </div>
        </Esplodi>

        <Esplodi id="cos" titolo="Costi per rotta" riassunto={inRiga(riassuntoCosti(t, mesiCheMancano(c.mesiFuori).length))}>
          <p className="mb-3 text-sm text-ink-muted">Quanto costa in media una rotta fatturata, da inizio anno.<Guida cosa="Quanto costano in media furgoni, carburante e personale per ogni rotta fatturata, da inizio anno; sotto, l'ultimo mese completo." da={`Furgoni: ${fonteMezzi || "Conto economico"}. Carburante: consuntivo contabile dove c'è, altrimenti i rifornimenti Q8 fino all'ultimo giorno fatturato (stessa regola di Rimborsi e Conto economico); rimborsi dalle fatture Amazon. Personale: ${c.fontiPersonale.join(", ") || "Costi"}.`} come={`Costo diviso per le rotte fatturate negli stessi giorni o mesi. Sotto il numero, il peso sul fatturato per rotta degli stessi mesi (fatturato ÷ rotte fatturate): personale e furgoni sui mesi contati, carburante sull'anno. ${notaYtd} Il personale qui è "per rotta fatturata"; ${percorsoMenu("/personale-rotta")} mostra il costo dei soli driver per giornata lavorata.`} perche="Per confrontare il costo di una rotta con quanto Amazon la paga." fonte={fontiCosti} /></p>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
            <Tessera titolo="Furgoni" badge={{ stato: t.mezziRotta === null ? "mancante" : c.mesiMezziStimati.length ? "stima" : "definitivo", periodo: c.mesiMezzi.length ? mesiMezzi : undefined, fonte: fonteMezzi || "Conto economico" }} peso={fmtQuota(quota(t.mezziRotta, t.fattRottaMezzi), "del fatturato")} valore={eur(t.mezziRotta, 2)} mese={mesePrima(um?.mezziRotta ?? null, t.mezziRotta)} href={hrefMezzi} sotto={c.mesiMezzi.length ? `per rotta · ${mesiMezzi}` : nonLetto(LETTURE.conto) || nonLetto(LETTURE.fatture) ? NON_LETTO : "serve un mese completo"}><RigheSuggerimento righe={righeMezzi(t)} nota={notaMezzi} /></Tessera>
            <Tessera titolo="Carburante lordo" badge={{ stato: t.carbLordo === null ? "mancante" : "definitivo", periodo: ytd(t.carbFinoAl), fonte: "Q8 (o consuntivo) e fatture negli stessi giorni" }} peso={fmtQuota(quota(t.carbLordo, t.fattRotta), "del fatturato")} valore={eur(t.carbLordo, 2)} mese={mesePrima(um?.carbLordo ?? null, t.carbLordo)} href="/fatture-amazon/carburante" sotto={t.carbLordo === null ? senzaCarb : `per rotta, ${c.anno}`}><RigheSuggerimento righe={righeLordo(t)} nota={notaYtd} /></Tessera>
            <Tessera titolo="Carburante netto" badge={{ stato: t.carbLordo === null ? "mancante" : "definitivo", periodo: ytd(t.carbFinoAl), fonte: "Q8 (o consuntivo) meno il rimborso Amazon, stessi giorni", nota: "Solo i giorni con sia la fattura sia i rifornimenti caricati: un giorno senza Q8 non conta come spesa zero." }} peso={fmtQuota(quota(t.carbNetto, t.fattRotta), "del fatturato")} valore={eur(t.carbNetto, 2)} mese={mesePrima(um?.carbNetto ?? null, t.carbNetto)} tono={t.carbNetto === null ? undefined : t.carbNetto > 0 ? "danger" : "ok"} href="/fatture-amazon/carburante" sotto={t.carbNetto === null ? senzaCarb : t.carbNetto > 0 ? "resta a tuo carico" : "il rimborso copre la spesa"}><RigheSuggerimento righe={righeNetto(t)} nota={notaYtd} /></Tessera>
            <Tessera titolo="Personale SIC" badge={c.mesiPersonale.length ? { stato: statoFonti(c.fontiPersonale), periodo: mesiPers, fonte: c.fontiPersonale.join(", ") } : { stato: "mancante", fonte: "Costi" }} peso={fmtQuota(quota(t.persSicRotta, t.fattRottaPers), "del fatturato")} valore={eur(t.persSicRotta, 2)} mese={mesePrima(um?.persSicRotta ?? null, t.persSicRotta, um?.personaleAllaPari)} href={hrefPers} sotto={mesiPers ? `per rotta · ${mesiPers}` : nonLetto(LETTURE.conto) || nonLetto(LETTURE.fatture) ? NON_LETTO : "serve un mese completo"}><RigheSuggerimento righe={[["Costo SIC", eur(t.persSic)], ["Rotte fatturate", num(t.rottePers)]]} nota={notaPers} /></Tessera>
            <Tessera titolo="Personale STD" badge={c.mesiPersonale.length ? { stato: statoFonti(c.fontiPersonale), periodo: mesiPers, fonte: c.fontiPersonale.join(", ") } : { stato: "mancante", fonte: "Costi" }} peso={fmtQuota(quota(t.persStdRotta, t.fattRottaPers), "del fatturato")} valore={eur(t.persStdRotta, 2)} mese={mesePrima(um?.persStdRotta ?? null, t.persStdRotta, um?.personaleAllaPari)} href={hrefPers} sotto={mesiPers ? `per rotta · ${mesiPers}` : nonLetto(LETTURE.conto) || nonLetto(LETTURE.fatture) ? NON_LETTO : "serve un mese completo"}><RigheSuggerimento righe={[["Costo STD", eur(t.persStd)], ["Rotte fatturate", num(t.rottePers)]]} nota={notaPers} /></Tessera>
            <Tessera titolo="Personale totale" badge={c.mesiPersonale.length ? { stato: statoFonti(c.fontiPersonale), periodo: mesiPers, fonte: c.fontiPersonale.join(", ") } : { stato: "mancante", fonte: "Costi" }} peso={fmtQuota(quota(t.persTotRotta, t.fattRottaPers), "del fatturato")} valore={eur(t.persTotRotta, 2)} mese={mesePrima(um?.persTotRotta ?? null, t.persTotRotta, um?.personaleAllaPari)} href={hrefPers} sotto={mesiPers ? `per rotta · ${mesiPers}` : nonLetto(LETTURE.conto) || nonLetto(LETTURE.fatture) ? NON_LETTO : "serve un mese completo"}><RigheSuggerimento righe={righePers(t)} nota={notaPers} /></Tessera>
          </div>
          {fraseMesiFuori(c.mesiFuori) && <p className="mt-2 text-xs text-warn">{fraseMesiFuori(c.mesiFuori)}</p>}
          {fraseMesiInAttesa(c.mesiFuori) && <p className="mt-2 text-xs text-ink-muted">{fraseMesiInAttesa(c.mesiFuori)}</p>}
          {fraseNonAttribuito(c.nonAttribuito) && <p className="mt-2 text-xs text-ink-muted">{fraseNonAttribuito(c.nonAttribuito)} <Link className="text-brand underline" href={`/conto-economico?mese=${c.nonAttribuito.at(-1)!.mese}#non-attribuito`}>Vedi le righe in «Quanto ci resta»</Link>.</p>}
          <p className="mt-3 text-sm print:hidden"><Link className="font-medium text-brand underline" href="/conto-economico/rotta?cliente=amazon">Quanto costa una rotta, voce per voce e mese per mese <span aria-hidden>→</span></Link></p>
        </Esplodi>

        {cpp?.totale && (
          <Esplodi id="cpp" titolo={`Costo per pacco · ${nomeMese(cpp.mese!)}`} riassunto={inRiga(riassuntoPacco({ mese: cpp.mese!, costo: cpp.totale.cppSpediti, ricavo: cpp.totale.ricavoPerPacco, margine: cpp.totale.marginePerPacco, fermiAl: portaleFermo ? cpp.fineDati : null }))}>
            <p className="mb-3 text-sm text-ink-muted">L&apos;ultimo mese completo; sotto ogni numero, lo stesso conto da inizio anno.<Guida cosa="Quanto costa e quanto rende un pacco Amazon nell'ultimo mese completo; sotto ogni numero, lo stesso conto da inizio anno." da="Pacchi: il portale Amazon. Costi: il Conto economico. Ricavi e rotte: le fatture Amazon." come="Costi del mese ÷ pacchi spediti; ricavo = imponibile delle fatture dei giorni del mese ÷ pacchi spediti; margine = ricavo − costo. Mese completo = pacchi, costi e fatture fino all'ultimo giorno: un mese con le fatture ancora da arrivare avrebbe il ricavo troppo basso, per questo vale il mese prima. Da inizio anno = somma dei soli mesi completi. DLZ3 è in DLZ2, DVN5 e DVN6 in DVN1." perche="Il pacco è l'unità che Amazon paga davvero: dice se ogni consegna ci fa guadagnare. Tocca un numero per scegliere il mese." fonte={{ href: "/costo-pacco", nome: "Costo di un pacco Amazon" }} /></p>
            <AnnoPrima vuoto={cpp.vuoto} anno={cpp.anno} href={`/costo-pacco?anno=${cpp.vuoto}`} className="mb-3" />
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Tessera titolo="Costo per pacco assegnato" peso={fmtQuota(quota(cpp.totale.costo, cpp.totale.ricavo), "del fatturato")} valore={e3(cpp.totale.cppSpediti)} href={`/costo-pacco?mese=${cpp.mese}`} sotto={<>consegnato: <b>{e3(cpp.totale.cppConsegnati)}</b>{cpp.ytd ? <> · da inizio anno {e3(cpp.ytd.cpp)}</> : null}</>}><RigheSuggerimento righe={cpp.perDs.map((r) => [r.stazione, `${e3(r.cppSpediti)} · ${fmtQuota(quota(r.costo, r.ricavo), "fatt.")}`] as [string, string])} nota="Il mese, per DS: costo per pacco spedito e peso sul fatturato." /></Tessera>
              <Tessera titolo="Fatturato per pacco spedito" valore={e3(cpp.totale.ricavoPerPacco)} href={`/costo-pacco?mese=${cpp.mese}`} sotto={<>per consegnato: <b>{e3(cpp.totale.consegnati ? cpp.totale.ricavo / cpp.totale.consegnati : null)}</b>{cpp.ytd ? <> · da inizio anno {e3(cpp.ytd.ricavoPerPacco)}</> : null}</>}><RigheSuggerimento righe={cpp.perDs.map((r) => [r.stazione, e3(r.ricavoPerPacco)] as [string, string])} nota="Il mese, per DS." /></Tessera>
              <Tessera titolo="Margine per pacco" peso={fmtQuota(quota(cpp.totale.ricavo - cpp.totale.costo, cpp.totale.ricavo), "del fatturato")} valore={e3(cpp.totale.marginePerPacco)} tono={cpp.totale.marginePerPacco != null && cpp.totale.marginePerPacco < 0 ? "danger" : "ok"} href={`/costo-pacco?mese=${cpp.mese}`} sotto={<>per consegnato: <b>{e3(cpp.totale.consegnati ? (cpp.totale.ricavo - cpp.totale.costo) / cpp.totale.consegnati : null)}</b>{cpp.ytd ? <> · da inizio anno {e3(cpp.ytd.marginePerPacco)} ({fmtQuota(quota(cpp.ytd.ricavo - cpp.ytd.costo, cpp.ytd.ricavo), "")})</> : null}</>}><RigheSuggerimento righe={cpp.perDs.map((r) => [r.stazione, `${e3(r.marginePerPacco)} · ${fmtQuota(quota(r.ricavo - r.costo, r.ricavo), "")}`] as [string, string])} nota="Il mese, per DS: margine per pacco e in % del fatturato." /></Tessera>
              <Tessera titolo="Pacchi spediti" peso={`${(cpp.totale.spediti ? (cpp.totale.consegnati / cpp.totale.spediti) * 100 : 0).toLocaleString("it-IT", { maximumFractionDigits: 1 })} % consegnati`} valore={num(cpp.totale.spediti)} href={`/costo-pacco?mese=${cpp.mese}`} sotto={`${num(cpp.totale.rotte)} rotte fatturate${cpp.ytd ? ` · da inizio anno ${num(cpp.ytd.spediti)}` : ""}`}><RigheSuggerimento righe={cpp.perDs.map((r) => [r.stazione, num(r.spediti)] as [string, string])} nota="Il mese, per DS." /></Tessera>
            </div>
            {cpp.inArrivo && <p className="mt-2 text-xs text-ink-muted">{nomeMese(cpp.inArrivo.mese)}: costo per pacco {e3(cpp.inArrivo.cpp)}; ricavo e margine quando arrivano tutte le fatture. <Link className="underline" href={`/costo-pacco?mese=${cpp.inArrivo.mese}`}>apri</Link></p>}
            {portaleFermo && <p className="mt-2 text-xs text-warn">Dati del portale fermi al {cpp.fineDati.split("-").reverse().join("/")}: <Link className="underline" href="/portale-amazon">fai il giro del portale</Link>.</p>}
          </Esplodi>
        )}
      </div>
    </div>
  );
}
