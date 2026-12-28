import Link from "next/link";
import { PageHeader } from "@/components/ui";
import { Guida } from "@/components/Guida";
import { ThSpiegato } from "@/components/ThSpiegato";
import { db } from "@/lib/db";
import { PORTALE, VERSIONE_COMPLETA } from "@/lib/portale-sync/giro";
import { CATEGORIE, NOMI_CATEGORIA, confronto, oggiDi, type ConfrontoStazione, type OggiProvvisorio } from "@/lib/portale-sync/rotte-vs-forecast";
import { ColonneAffiancate } from "@/components/panoramica/Grafici";
import { COLORI } from "@/components/panoramica/colori";
import { giroDiOggi, impostazioniGiro, oggiRoma, requireGiro, rotteForecastSettimana, scadenzeGiro, statoDatiAmazon } from "@/lib/portale-sync/server";
import { can, type Action } from "@/lib/rbac";
import { puoAprire } from "@/components/navModel";
import { Segnalibro } from "./Segnalibro";
import { Esplodi } from "@/components/Esplodi";
import { FileRecupero } from "./FileRecupero";
import { HarmonyZip } from "./HarmonyZip";
import { fatturatoFinoAl, harmonyDalGiro, modoHarmonySito, nelSitoPerIlGiro, statoHarmony } from "@/lib/portale-sync/harmony";
import { HarmonyModo } from "./HarmonyModo";
import { incentiviPeak } from "@/lib/incentivi/peak";
import { DAL_GIRO } from "@/domain/fatture/allinea";
import { ImportaClient as FileEstrattore } from "../costo-pacco/importa/ImportaClient";
import { daRiprovare, passiChiusi, quantoDalPrevisto, riassuntoDati, riassuntoScadenze, rigaGiro, rispostaGiro, ultimiGiri, ultimoFatturato, versionePreferito, vociResta } from "./sintesi";
import { nomeDato } from "@/domain/giroSecondo";
import { nomeLinea } from "@/domain/incentivi/vista";
import { settimanaScritta } from "@/lib/mesi";

export const dynamic = "force-dynamic";
export const metadata = { title: "Rotte fatte — FleetDSP" };

const giorno = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("it-IT", { weekday: "short", day: "2-digit", month: "2-digit", timeZone: "UTC" });
const segno = (n: number) => (n > 0 ? `+${n.toLocaleString("it-IT", { useGrouping: "always" })}` : n.toLocaleString("it-IT", { useGrouping: "always" }));
const pct = (p: number | null) => (p === null ? "—" : `${p > 0 ? "+" : ""}${p.toLocaleString("it-IT", { maximumFractionDigits: 1, useGrouping: "always" })}%`);
const colore = (p: number | null) => (p === null ? "" : p <= -5 ? "text-danger" : p >= 5 ? "text-ok" : "");
const quando = (d: Date | string) => new Date(d).toLocaleString("it-IT", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Rome" });

const gg = (d: string | null | undefined) => (!d ? "—" : /^\d{4}-\d{2}-\d{2}$/.test(d) ? d.split("-").reverse().join("/") : d.replace("-W", " sett. "));


/** Le pagine che usano i dati del portale: si vedono solo quelle che l'utente può aprire. */
const RECAP: { href: string; label: string; descr: string; perm?: Action; superAdmin?: boolean }[] = [
  { href: "#forecast", label: "Rotte fatte e previste", descr: "questa settimana, per station e giorno (in questa pagina)" },
  { href: "#harmony", label: "Rotte e km pagati", descr: "da Harmony, per station e giorno (in questa pagina)" },
  { href: "/incentivi-peak", label: "Premi di Natale da Amazon", descr: "quanto ci spetta, quanto Amazon ha pagato, cosa contestare" },
  { href: "/qualita-amazon", label: "Come ci giudica Amazon", descr: "i voti di Amazon, per station e settimana" },
  { href: "/costo-pacco", label: "Costo di un pacco Amazon", descr: "costo, ricavo e quanto resta per pacco, per station e mese", perm: "costi.view" },
  { href: "/costo-pacco/driver", label: "Autisti", descr: "pacchi, pacchi non ricevuti e costo di ogni autista", perm: "costi.view", superAdmin: true },
  { href: "/costo-pacco/qualita", label: "Dati di Amazon: manca qualcosa?", descr: "i giorni che mancano e cosa non torna con le fatture", perm: "costi.view" },
  { href: "/fatture-amazon/registro", label: "Fatture", descr: "tutte le fatture, anche quelle arrivate dal giro del portale", perm: "fatture.registro" },
  { href: "/fatture-amazon/fatturato", label: "Fatturato", descr: "per mese, station e tipo di voce", perm: "fatturato.view" },
  { href: "/fatture-amazon/contestare", label: "Rotte da contestare", descr: "rotte pagate meno della tariffa", perm: "fatturato.view" },
  { href: "/fatture-amazon/forecast", label: "Rotte previste", descr: "le prossime settimane e la stima del mese", perm: "forecast.view" },
  { href: "/presenze", label: "Presenze Amazon", descr: "pacchi del portale nei giorni senza CSV", perm: "presenze.view" },
];

/** I giorni confrontati di una station (o di tutte), tipo per tipo: la riga Totale è la riga della station nella tabella «Station per station». */
function tabellaGiorni(x: ConfrontoStazione, oggi: OggiProvvisorio | null = null) {
  return (
                <table className="table-base text-sm">
                  <thead>
                    <tr><ThSpiegato rowSpan={2} cosa="Giorno confrontato (chiuso, con le rotte scaricate).">Giorno</ThSpiegato>{[...CATEGORIE, "tutte" as const].map((c) => <th key={c} colSpan={3}>{c === "tutte" ? "Totale" : NOMI_CATEGORIA[c]}</th>)}<ThSpiegato rowSpan={2} cosa="Da dove vengono le rotte del giorno." come="Harmony = rotte pagate da Amazon. Giro del portale = rotte fatte, lette dal portale. Tutte e due = alcune station con l'una, altre con l'altro.">Da dove</ThSpiegato></tr>
                    <tr>{[...CATEGORIE, "tutte" as const].flatMap((c) => [
                      <ThSpiegato key={`${c}r`} cosa="Rotte fatte nel giorno." da="Harmony o giro del portale">Fatte</ThSpiegato>,
                      <ThSpiegato key={`${c}f`} cosa="Rotte previste da Amazon per lo stesso giorno e le stesse station." da="i file di Amazon caricati in Rotte previste">Previste</ThSpiegato>,
                      <ThSpiegato key={`${c}d`} cosa="Quante rotte in più o in meno del previsto." come="Fatte − previste; % sulle previste.">Differenza</ThSpiegato>,
                    ])}</tr>
                  </thead>
                  <tbody>
                    {x.dettaglio.map((g) => (
                      <tr key={g.data}>
                        <td className="whitespace-nowrap">{giorno(g.data)}</td>
                        {[...CATEGORIE, "tutte" as const].flatMap((c) => { const k = c === "tutte" ? confronto(g.rotte.next + g.rotte.same + g.rotte.mfn, g.forecast.next + g.forecast.same + g.forecast.mfn) : confronto(g.rotte[c], g.forecast[c]); return [
                          <td key={`${c}r`} className="tabular-nums">{k.rotte}</td>,
                          <td key={`${c}f`} className="tabular-nums">{k.forecast}</td>,
                          <td key={`${c}d`} className={`tabular-nums ${colore(k.differenzaPct)}`}>{segno(k.differenza)} ({pct(k.differenzaPct)})</td>,
                        ]; })}
                        <td className="text-xs">{g.fonte === "harmony" ? "Harmony" : g.fonte === "giro" ? "giro del portale" : "tutte e due"}</td>
                      </tr>
                    ))}
                    {oggi && (
                      <tr className="italic text-ink-muted">
                        <td className="whitespace-nowrap">{giorno(oggi.data)} <span className="badge-neutral not-italic">provvisorio</span></td>
                        {[...CATEGORIE, "tutte" as const].flatMap((c) => { const k = c === "tutte" ? confronto(oggi.rotte.next + oggi.rotte.same + oggi.rotte.mfn, oggi.forecast.next + oggi.forecast.same + oggi.forecast.mfn) : confronto(oggi.rotte[c], oggi.forecast[c]); return [
                          <td key={`${c}r`} className="tabular-nums">{k.rotte}</td>,
                          <td key={`${c}f`} className="tabular-nums">{k.forecast}</td>,
                          <td key={`${c}d`} className="tabular-nums">{segno(k.differenza)} ({pct(k.differenzaPct)})</td>,
                        ]; })}
                        <td className="text-xs">rotte in programma, fuori dal totale</td>
                      </tr>
                    )}
                  </tbody>
                  <tfoot><tr className="font-semibold"><td>Totale</td>{[...CATEGORIE, "tutte" as const].flatMap((c) => [
                    <td key={`${c}r`} className="tabular-nums">{x[c].rotte}</td>,
                    <td key={`${c}f`} className="tabular-nums">{x[c].forecast}</td>,
                    <td key={`${c}d`} className={`tabular-nums ${colore(x[c].differenzaPct)}`}>{segno(x[c].differenza)} ({pct(x[c].differenzaPct)})</td>,
                  ])}<td /></tr></tfoot>
                </table>
  );
}

export default async function PortaleAmazonPage({ searchParams }: { searchParams: Promise<{ settimana?: string }> }) {
  const settimanaChiesta = (await searchParams).settimana;
  const user = await requireGiro();
  const oggi = oggiRoma();
  const [rf, scad, { orario, soglia, budget }, giri, fallite, dati, har, hg, mieiGiri, fattoAlle, fattureNuove, harmonyNelSito, fatturato] = await Promise.all([
    rotteForecastSettimana(oggi, settimanaChiesta),
    scadenzeGiro(oggi),
    impostazioniGiro(),
    db.portaleImport.findMany({ where: { versioneEstrattore: { startsWith: "giro:" } }, orderBy: { creatoIl: "desc" }, take: 10, select: { creatoIl: true, completato: true, nuove: true, nomeFile: true } }),
    // anche le riletture fallite di un periodo già letto bene: l'esito resta «ok» e c'è solo l'errore annotato, ma il giro le riprova
    db.portaleSyncPeriodo.findMany({ where: { OR: [{ esito: "errore" }, { errore: { not: null } }] }, orderBy: { aggiornatoIl: "desc" }, take: 400, select: { fonte: true, stazione: true, periodo: true, esito: true, tentativi: true, errore: true } }),
    statoDatiAmazon(),
    statoHarmony(),
    harmonyDalGiro(oggi),
    db.portaleImport.findMany({ where: { caricatoDaId: user.id, versioneEstrattore: { startsWith: "giro:" }, nomeFile: { startsWith: "Giro portale" } }, orderBy: { creatoIl: "desc" }, take: 5, select: { avvisi: true } }),
    giroDiOggi(oggi),
    // lo stesso elenco di Fatture → Importa, «Già nel sito, da copiare nel tuo Excel»: qui solo quante sono, a chi le può prendere
    can(user, "fatture.import") && puoAprire(user, "/fatture-amazon/importa") ? db.amazonInvoice.count({ where: DAL_GIRO }).catch(() => null) : Promise.resolve(undefined),
    // gli stessi dati con cui il giro decide quali settimane di Harmony chiedere
    modoHarmonySito().then((m) => nelSitoPerIlGiro(oggi, m)),
    fatturatoFinoAl(oggi),
  ]);
  const { giro: ultimoGiro, daMostrare: ultimo } = ultimiGiri(giri);
  // chi ha già fatto un giro con il preferito di prima lo deve rifare una volta: il sito glielo dice finché non lo vede fare un giro con quello nuovo
  const versioneMia = versionePreferito(mieiGiri.map((g) => g.avvisi));
  const preferitoVecchio = versioneMia !== null && versioneMia < VERSIONE_COMPLETA;
  const provaOk = hg.prova.filter((g) => g.kmTornano !== false && (!g.sito || (g.sito.rotte === g.rotte && Math.abs(g.sito.km - g.km) <= 0.5)));
  const provaNo = hg.prova.filter((g) => !provaOk.includes(g));
  const peak = await incentiviPeak(oggi).catch(() => null);
  const livelliOra = peak?.livelli.filter((l) => l.inizio <= oggi) ?? [];
  const recap = RECAP.filter((r) => (!r.perm || can(user, r.perm)) && (!r.superAdmin || user.superAdmin));
  const n = (x: number) => x.toLocaleString("it-IT", { useGrouping: "always" });
  // con una station senza un giorno che le altre hanno, il numero grande direbbe una cosa che il sito non sa: si scrive solo quello che c'è
  const conRotte = rf.stazioni.filter((x) => x.giorni.length > 0).length;
  const incompleto = rf.stazioni.some((x) => x.giorni.length < rf.totale.giorni.length);
  // «lun 21/12, mar 22/12 a DER2, DLO2»: un elenco per gruppo di giorni, non uno per station
  const giorniMancanti = [...rf.stazioni.filter((x) => x.mancanti.length).reduce((m, x) => { const k = x.mancanti.map(giorno).join(", "); return m.set(k, [...(m.get(k) ?? []), x.stazione]); }, new Map<string, string[]>())]
    .map(([g, st]) => `${g} a ${st.length === rf.stazioni.length ? "tutte le station" : st.join(", ")}`).join(" · ");
  const conMancanti = rf.stazioni.filter((x) => x.mancanti.length).map((x) => x.stazione);
  const vai = (href: string, label: string) => recap.some((r) => r.href === href) ? <Link key={href} className="underline" href={href}>{label}</Link> : null;
  const tipi: { nome: string; guida: string; da: string; a: string; righe: number; usi: (React.ReactNode | null)[] }[] = [
    { nome: nomeDato("stazione_giorno"), guida: "pacchi affidati, consegnati, non ricevuti (DNR), riportati indietro e rotte, per station", da: gg(dati.stazione.da), a: gg(dati.stazione.a), righe: dati.stazione.righe, usi: [vai("/costo-pacco", "Costo di un pacco Amazon"), vai("/presenze", "Presenze Amazon")] },
    { nome: nomeDato("driver_giorno"), guida: "gli stessi numeri per autista", da: gg(dati.driver.da), a: gg(dati.driver.a), righe: dati.driver.righe, usi: [vai("/costo-pacco/driver", "Autisti"), vai("/costo-pacco", "Costo di un pacco Amazon"), can(user, "presenze.view") ? <Link key="csv" className="underline" href="/presenze/archivio#csv-amazon">Scarica il file del mese</Link> : null] },
    { nome: nomeDato("rotte_giorno"), guida: "una riga per rotta: autista, fermate, pacchi, durata (il portale le tiene 92 giorni)", da: gg(dati.rotte.da), a: gg(dati.rotte.a), righe: dati.rotte.righe, usi: [vai("#forecast", "Rotte fatte e previste"), vai("/costo-pacco/qualita", "Dati di Amazon: manca qualcosa?")] },
    { nome: "Rotte di oggi (provvisorie)", guida: "le rotte di oggi lette dall'ultimo giro del portale: si sostituiscono a ogni giro e spariscono quando arrivano quelle definitive", da: "oggi", a: dati.live.ultimo ? `ore ${quando(dati.live.ultimo).slice(-5)}` : "—", righe: dati.live.righe, usi: [vai("#forecast", "Rotte fatte e previste")] },
    ...dati.settimanali.map((x) => ({ nome: nomeDato(x.fonte), guida: /qualita|sicurezza/.test(x.fonte) ? "salvato così come lo dà il portale, una volta a settimana" : "non si scarica più dal 17/12/2026: gli stessi pacchi ci sono già giorno per giorno", da: gg(x.da), a: gg(x.a), righe: x.righe, usi: [/qualita|sicurezza/.test(x.fonte) ? vai("/qualita-amazon", "Come ci giudica Amazon") : "non più scaricato"] })),
    { nome: "Rotte e km pagati (Harmony)", guida: "una riga per rotta pagata: tipo, km pagati da Amazon, pacchi e se è provvisoria", da: gg(har.da), a: gg(har.a), righe: har.righe, usi: [vai("#harmony", "Rotte e km pagati")] },
    { nome: "Fatture", guida: `l'ultima fattura del registro${dati.fatture.inRevisione ? `; sul portale ${dati.fatture.inRevisione} ancora in revisione al ${gg(dati.fatture.revisioneAl)}: si prendono quando sono definitive` : ""}`, da: dati.fatture.ultima ?? "—", a: gg(dati.fatture.finoAl), righe: 0, usi: [vai("/fatture-amazon/registro", "Fatture"), vai("/fatture-amazon/fatturato", "Fatturato"), vai("/fatture-amazon/contestare", "Rotte da contestare")] },
  ];
  const inScadenza = scad.reduce((t, x) => t + x.periodi.length, 0);
  const riprova = daRiprovare(fallite, { oggi, ultimoGiro: ultimoGiro ? oggiRoma(ultimoGiro.creatoIl) : null, harmony: { modo: hg.modo, nelSito: harmonyNelSito, fatturatoFinoAl: fatturato } });
  // l'elenco in fondo: le letture mai riuscite, più le riletture ancora da rifare (così il conto in testa si ritrova lì)
  const errori = fallite.filter((e) => e.esito === "errore" || riprova.includes(e));
  const riprovaHar = riprova.filter((e) => e.fonte.startsWith("harmony"));
  const vecchieHar = hg.errori.filter((e) => !riprovaHar.some((r) => r.stazione === e.stazione && r.periodo === e.settimana && (r.fonte === "harmony_prova") === e.prova));
  const nonFinitoAlle = ultimoGiro && !ultimoGiro.completato && oggiRoma(ultimoGiro.creatoIl) === oggi ? quando(ultimoGiro.creatoIl).slice(-5) : null;
  const resta = vociResta({ fatture: fattureNuove, letture: riprova.length, inScadenza });
  // finché il giro di oggi manca, letture fallite e dati in scadenza li sistema il giro stesso: resta da dire solo delle fatture
  const restaOra = fattoAlle ? resta : resta.filter((v) => v.chiave === "fatture");
  const chiusi = passiChiusi(!!fattoAlle, versioneMia, VERSIONE_COMPLETA);
  const giornoHar = har.giorni.map((g) => g.data).sort().at(-1) ?? null, ultimiHar = har.giorni.filter((g) => g.data === giornoHar);
  const harUltimo = giornoHar ? { data: giornoHar, rotte: ultimiHar.reduce((t, g) => t + g.rotte, 0), km: ultimiHar.reduce((t, g) => t + g.km, 0), station: ultimiHar.length } : null;
  const passi = (
    <>
      {/* sul telefono i tre passi qui sotto non servono: prima il giro dal telefono */}
      <p className="mb-3 sm:hidden"><Link className="btn-primary" href="/portale-amazon/telefono">Fai il giro del portale dal telefono</Link></p>
      <div className="max-sm:hidden">
        <p className="mb-1 font-semibold">Dal computer, in tre passi</p>
        <ol className="mb-3 list-decimal pl-5">
          <li>La prima volta, su ogni computer: trascina il pulsante qui sotto nella barra dei preferiti.</li>
          <li>Apri <a className="font-semibold underline" href={`${PORTALE}/performance`} target="_blank" rel="noopener noreferrer">logistics.amazon.it</a> ed entra come sempre.</li>
          <li>Su quella pagina premi il preferito <b>«FleetDSP – Giro portale»</b>: si apre una finestra del sito. Tieni aperte tutte e due finché non dice «Giro finito».</li>
        </ol>
        <Segnalibro />
        <p className="mb-3 mt-2 text-xs text-ink-muted">Se la finestra non si apre, consenti le finestre a comparsa per logistics.amazon.it.</p>
      </div>
      <p className="text-ink-muted">Cosa leggere lo decide il sito. Le fatture nuove le trovi poi in Fatture → Importa.</p>
      <div className="mt-3">
        <Esplodi dentro id="telefono" titolo="Fare il giro del portale dal telefono" riassunto="Con l'app su Android, con il preferito su iPhone">
          <p className="mb-2 text-ink-muted">Sul telefono il giro si fa in una scheda sola, in un riquadro sopra la pagina di Amazon.<Guida
            cosa="come si fa il giro del portale dal telefono"
            da="lo stesso preferito del computer, dalla versione del 19/12/2026"
            come="due schede sul telefono non lavorano insieme: quella che non si vede si ferma. Per questo il sito sta in un riquadro sopra la pagina di Amazon. Dal telefono i PDF delle fatture non vanno nell'archivio dei file: le fatture si registrano lo stesso"
            perche="per non dover aspettare di essere al computer: il portale cancella i dati dopo qualche settimana" /></p>
          <ol className="list-decimal pl-5">
            <li><b>Su Android c&apos;è l&apos;app «FleetDSP Giro»:</b> si scarica da <Link className="font-semibold underline" href="/portale-amazon/telefono">Il giro del portale, dal telefono</Link>. Poi basta aprirla: i passi qui sotto non servono.</li>
            <li><b>Senza app (o su iPhone)</b>, una volta sola metti il preferito sul telefono: la stessa pagina ti porta passo per passo.</li>
            <li>Dal telefono apri <a className="font-semibold underline" href={`${PORTALE}/performance`} target="_blank" rel="noopener noreferrer">logistics.amazon.it</a> ed entra come sempre.</li>
            <li><b>Premi il preferito sulla pagina di Amazon.</b> Su Chrome per Android: tocca la barra dell&apos;indirizzo, scrivi «giro» e tocca la riga con la stella (dal menu dei preferiti non parte). Su iPhone con Safari: apri i preferiti e toccalo.</li>
            <li>Nel riquadro premi <b>«Collega al sito e parti»</b>: si apre per un attimo una scheda del sito e si richiude. Se ti chiede di entrare nel sito, entra, torna alla scheda di Amazon e premi di nuovo «Collega».</li>
            <li>Lascia la scheda in vista finché non dice «Giro finito», poi «Chiudi». Se esci a metà non si perde niente: quello già letto è salvato e il giro dopo riparte da lì.</li>
          </ol>
        </Esplodi>
      </div>
      <p className="mt-2 text-xs text-ink-muted">Se Amazon chiede di entrare di nuovo o mostra una verifica, il giro si ferma e lo dice. Quello dopo riparte da lì.</p>
    </>
  );
  return (
    <div className="flex flex-col gap-5">
      <PageHeader pagina="/portale-amazon" title="Rotte fatte" subtitle="Quante rotte abbiamo fatto, giorno per giorno, contro quelle previste da Amazon." />
      <p className={fattoAlle ? "text-sm text-ink-muted" : "rounded-control border border-warn bg-warn-soft px-3 py-2 text-sm"}>{rigaGiro({ fattoAlle, nonFinitoAlle, orario })}{(!fattoAlle || restaOra.length > 0) && <>{" "}<a className="font-semibold underline" href="#giro">{fattoAlle ? "Resta qualcosa da fare" : "Come si fa"}</a></>}</p>

      <section id="forecast" className="card scroll-mt-20 p-4 md:p-5">
        <h2 id="rotte-forecast" className="mb-1 scroll-mt-4 text-[19px] font-semibold">{rf.inCorso ? "Rotte di questa settimana" : `Rotte della settimana ${Number(rf.settimana.slice(-2))}`}<Guida
          cosa="Quante rotte abbiamo fatto nella settimana (da domenica a sabato) rispetto a quelle previste da Amazon, solo nei giorni di cui il sito ha già le rotte."
          da="Per ogni giorno e station una fonte sola: le rotte che Amazon paga (Harmony, più sotto) dove ci sono già; dove mancano, quelle lette dal giro del portale. Previste: i file di Amazon caricati in Rotte previste."
          come={`Entrano solo i giorni chiusi (fino a ieri), con le rotte previste per gli stessi giorni. Le rotte si contano come le paga Amazon. Next day: rotte a blocco pieno con più di ${soglia} pacchi consegnati. SWA/Micro: i ritiri MFN più la micro cargo di DLO4 (2 cargo bike = 1 rotta, più le Micro Oversize). Same day: giro del mattino più il maggiore dei due giri del pomeriggio. Oggi sta a parte, perché è provvisorio.`}
          perche="Per sapere se Amazon ci dà più o meno rotte del previsto, senza aspettare le fatture." /></h2>
        <div className="mb-2 flex flex-wrap gap-2 text-sm print:hidden">
          <Link href={`/portale-amazon?settimana=${rf.settimanaPrima}#rotte-forecast`} className="btn-secondary">‹ Settimana prima</Link>
          {!rf.inCorso && <Link href="/portale-amazon#rotte-forecast" className="btn-secondary">Settimana in corso</Link>}
          {rf.totale.giorni.length > 0 && <a href={`/api/portale-amazon/rotte-forecast${rf.inCorso ? "" : `?settimana=${rf.settimana}`}`} className="btn-secondary">Scarica in Excel</a>}
        </div>
        {rf.totale.giorni.length ? (
          <>
            {/* due numeri e una frase; se a una station manca un giorno che le altre hanno, il numero grande non si scrive */}
            <p className={`text-2xl font-bold tabular-nums ${incompleto ? "text-ink-muted" : colore(rf.totale.tutte.differenzaPct)}`}>{incompleto ? "—" : quantoDalPrevisto(rf.totale.tutte.differenzaPct)}</p>
            <p className="mb-1 text-sm">{incompleto
              ? <>{conRotte < rf.stazioni.length ? `Per ora ho le rotte di ${conRotte} station su ${rf.stazioni.length}` : "A qualche station manca ancora un giorno"}: <b>{n(rf.totale.tutte.rotte)}</b> fatte, <b>{n(rf.totale.tutte.forecast)}</b> previste negli stessi giorni.</>
              : <><b>{n(rf.totale.tutte.rotte)}</b> rotte fatte, <b>{n(rf.totale.tutte.forecast)}</b> previste da Amazon negli stessi giorni ({segno(rf.totale.tutte.differenza)}).{" "}
                <span className="text-ink-muted">{CATEGORIE.map((c) => `${NOMI_CATEGORIA[c]} ${segno(rf.totale[c].differenza)} (${pct(rf.totale[c].differenzaPct)})`).join(" · ")}</span></>}</p>
            <p className="mb-3 text-sm text-ink-muted">Settimana Amazon: {settimanaScritta(rf.settimana, rf.da, rf.a)}. Giorni contati: {rf.totale.giorni.map(giorno).join(", ")}.{giorniMancanti && <span className="text-warn"> {conMancanti.length === rf.stazioni.length ? "A tutte le station" : conMancanti.length < 3 ? `A ${conMancanti.join(" e ")}` : `A ${conMancanti.length} station`} manca ancora qualche giorno: li porta il giro del portale.</span>}</p>
            <p className="mb-3 text-sm">
              {rf.totale.giorniHarmony.length === 0
                ? <>Sono provvisorie: le ha lette il giro del portale. Quelle che Amazon paga (Harmony) arrivano con il prossimo giro.</>
                : <>Rotte pagate da Amazon (Harmony), contate come in fattura{rf.stazioni.some((x) => x.giorni.length > x.giorniHarmony.length) ? <>; dove mancano, lette dal giro del portale ({rf.stazioni.filter((x) => x.giorni.length > x.giorniHarmony.length).map((x) => `${x.stazione} ${x.giorni.filter((d) => !x.giorniHarmony.includes(d)).map(giorno).join(", ")}`).join(" · ")})</> : null}.
                  {rf.totale.eseguiteGiro !== null && rf.totale.eseguiteGiro !== rf.totale.pagateHarmony && <> Negli stessi giorni il giro del portale ne ha viste <b>{n(rf.totale.eseguiteGiro)}</b>, Amazon ne paga <b>{n(rf.totale.pagateHarmony)}</b>{rf.totale.eseguiteGiro > rf.totale.pagateHarmony ? ": quelle in più sono fatte e non (ancora) pagate. Guarda quale station qui sotto" : ""}.</>}</>}
            </p>
            <details className="rounded-control border border-line">
              <summary className="cursor-pointer px-3 py-2 font-semibold">Station per station</summary>
              <div className="overflow-x-auto p-2">
                <table className="table-base text-sm">
                  <thead>
                    <tr><th rowSpan={2}>Station</th>{[...CATEGORIE, "tutte" as const].map((c) => <th key={c} colSpan={3} className="text-center">{c === "tutte" ? "Totale" : NOMI_CATEGORIA[c]}</th>)}
                      <ThSpiegato rowSpan={2} cosa="Da dove vengono le rotte della station e, nei giorni di Harmony, quante ne ha viste il giro del portale." come="Harmony = rotte che Amazon paga, contate come in fattura. Se il giro del portale ne ha viste di più, sono rotte fatte e non (ancora) pagate: di solito SWA chieste e non ancora entrate." da="Rotte e km pagati (Harmony) e giro del portale">Da dove</ThSpiegato></tr>
                    <tr>{[...CATEGORIE, "tutte" as const].flatMap((c) => [
                      <ThSpiegato key={`${c}r`} cosa={`Rotte ${c === "tutte" ? "di tutti i tipi" : NOMI_CATEGORIA[c]} fatte nei giorni contati della station.`} come={c === "mfn" ? "Ogni ritiro MFN (SWA) con un autista, più la micro cargo di DLO4: 2 cargo bike = 1 rotta, più le Micro Oversize." : c === "tutte" ? "Somma dei tre tipi." : c === "same" ? "Giro del mattino + il maggiore dei due giri del pomeriggio." : `Rotte a blocco pieno con più di ${soglia} pacchi consegnati.`} da="portale Amazon">Fatte</ThSpiegato>,
                      <ThSpiegato key={`${c}f`} cosa="Rotte previste da Amazon negli stessi giorni." da="i file di Amazon caricati in Rotte previste">Previste</ThSpiegato>,
                      <ThSpiegato key={`${c}d`} cosa="Quante rotte in più o in meno del previsto." come="Fatte − previste; % sulle previste.">Differenza</ThSpiegato>,
                    ])}</tr>
                  </thead>
                  <tbody>
                    {[...rf.stazioni, rf.totale].map((x) => (
                      <tr key={x.stazione} className={x.stazione === "*" ? "font-semibold" : ""}>
                        <td title={x.giorni.length ? `giorni: ${x.giorni.map(giorno).join(", ")}` : "nessun giorno con le rotte scaricate"}>{x.stazione === "*" ? "Totale" : x.stazione}{x.mancanti.length > 0 && x.stazione !== "*" ? <span className="text-warn">*</span> : ""}</td>
                        {[...CATEGORIE, "tutte" as const].flatMap((c) => [
                          <td key={`${c}r`} className="tabular-nums">{x[c].rotte}</td>,
                          <td key={`${c}f`} className="tabular-nums">{x[c].forecast}</td>,
                          <td key={`${c}d`} className={`tabular-nums ${colore(x[c].differenzaPct)}`}>{segno(x[c].differenza)} ({pct(x[c].differenzaPct)})</td>,
                        ])}
                        <td className="text-xs">{x.giorni.length === 0 ? "—" : x.giorniHarmony.length === 0 ? "giro del portale" : <>
                          {x.giorniHarmony.length === x.giorni.length ? "Harmony" : `Harmony ${x.giorniHarmony.length} giorni su ${x.giorni.length}, poi giro del portale`}
                          {x.eseguiteGiro !== null && x.eseguiteGiro !== x.pagateHarmony && <span className={`block ${x.eseguiteGiro > x.pagateHarmony ? "text-warn" : "text-ink-muted"}`}>il giro del portale ne ha viste {n(x.eseguiteGiro)} ({segno(x.eseguiteGiro - x.pagateHarmony)})</span>}
                        </>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {giorniMancanti && <p className="mt-2 text-xs text-warn">Giorni che mancano ancora: {giorniMancanti}.</p>}
                <p className="mt-2 text-xs text-ink-muted">* = alla station manca ancora qualche giorno, che resta fuori dal confronto. DLZ3 è dentro DLZ2, DVN5 e DVN6 dentro DVN1, come in fattura.</p>
              </div>
            </details>
            <div className="mt-3 rounded-control border border-line p-3">
              <h3 className="mb-2 font-semibold">Rotte previste e fatte, giorno per giorno<Guida cosa="Per ogni giorno della settimana la colonna grigia sono le rotte previste da Amazon e quella blu le rotte fatte (tutti i tipi, tutte le station)." da="Gli stessi numeri della tabella «Giorno per giorno» qui sotto." come="Nei giorni chiusi previste e fatte sono delle stesse station. Nei giorni che devono ancora venire ci sono solo le previste, di tutte le station. Oggi è provvisorio." perche="Per vedere in quali giorni Amazon ha dato meno rotte del previsto." /></h3>
              <ColonneAffiancate descrizione={`Rotte previste e fatte per giorno, ${settimanaScritta(rf.settimana, rf.da, rf.a)}`} serie={[{ nome: "Previste", colore: COLORI.grigio }, { nome: "Fatte", colore: COLORI.blu }]}
                periodi={rf.grafico.map((g) => ({ chiave: g.data, etichetta: giorno(g.data), nome: giorno(g.data), valori: [g.forecast, g.rotte], nota: g.stato === "oggi" ? "Oggi: rotte in programma, provvisorie, fuori dal totale." : g.stato === "futuro" ? "Giorno non ancora chiuso: ci sono solo le rotte previste." : g.stato === "manca" ? "Le rotte di questo giorno mancano ancora: non è zero." : g.senza ? `Mancano ancora ${g.senza.join(", ")}.` : undefined }))} />
              {rf.grafico.some((g) => g.senza) && <p className="mt-1 text-xs text-warn">Colonne più basse del vero, perché manca qualche station: {rf.grafico.filter((g) => g.senza).map((g) => `${giorno(g.data)} senza ${g.senza!.join(", ")}`).join(" · ")}.</p>}
            </div>
            <details id="giorni" className="mt-2 rounded-control border border-line">
              <summary className="cursor-pointer px-3 py-2 font-semibold">Giorno per giorno</summary>
              <div className="overflow-x-auto p-2">
                <h3 className="mb-1 font-semibold">Tutte le station, tipo per tipo<Guida cosa="Per ogni giorno le rotte fatte da tutte le station e quelle previste, divise in Next day, Same day e SWA/Micro." da="Gli stessi dati della tabella «Station per station»." come="Ogni riga somma le station che in quel giorno hanno già le rotte." perche="Per vedere in quale giorno Amazon ha dato più o meno rotte del previsto." /></h3>
                {tabellaGiorni(rf.totale, oggiDi(rf.oggi))}
                <h3 className="mb-1 mt-4 font-semibold">Station per station, tutti i tipi insieme<Guida cosa="Per ogni giorno e station le rotte fatte e previste, e la differenza in percentuale." da="Gli stessi dati della tabella «Station per station»." come="Fatte / previste; sotto, la differenza in % sulle previste. «—» = quel giorno manca ancora: non è zero." perche="Per trovare la station e il giorno che spiegano la differenza della settimana." /></h3>
                <table className="table-base text-sm">
                  <thead><tr>
                    <ThSpiegato cosa="Giorno confrontato.">Giorno</ThSpiegato>
                    {rf.stazioni.map((x) => <ThSpiegato key={x.stazione} cosa={`Rotte fatte da ${x.stazione} e rotte previste per quel giorno.`} come="Fatte / previste, e sotto la differenza in %." da="Harmony o giro del portale; file di Amazon delle rotte previste">{x.stazione}</ThSpiegato>)}
                    <ThSpiegato cosa="Somma delle station che hanno già le rotte di quel giorno." come="Fatte / previste, e sotto la differenza in %.">Totale</ThSpiegato>
                  </tr></thead>
                  <tbody>
                    {rf.totale.dettaglio.map((g) => (
                      <tr key={g.data}>
                        <td className="whitespace-nowrap">{giorno(g.data)}</td>
                        {[...rf.stazioni.map((x) => x.dettaglio.find((y) => y.data === g.data) ?? null), g].map((y, i) => {
                          if (!y) return <td key={i} className="text-ink-muted">—</td>;
                          const k = confronto(y.rotte.next + y.rotte.same + y.rotte.mfn, y.forecast.next + y.forecast.same + y.forecast.mfn);
                          return <td key={i} className={`tabular-nums ${i === rf.stazioni.length ? "font-semibold" : ""}`}>{k.rotte} / {k.forecast}<span className={`block text-xs ${colore(k.differenzaPct)}`}>{segno(k.differenza)} ({pct(k.differenzaPct)})</span></td>;
                        })}
                      </tr>
                    ))}
                    {rf.oggi && (
                      <tr className="italic text-ink-muted">
                        <td className="whitespace-nowrap">{giorno(rf.oggi.data)} <span className="badge-neutral not-italic">provvisorio</span></td>
                        {[...rf.stazioni.map((x) => oggiDi(rf.oggi, x.stazione)), oggiDi(rf.oggi)].map((y, i) => {
                          if (!y) return <td key={i}>—</td>;
                          const k = confronto(y.rotte.next + y.rotte.same + y.rotte.mfn, y.forecast.next + y.forecast.same + y.forecast.mfn);
                          return <td key={i} className="tabular-nums">{k.rotte} / {k.forecast}<span className="block text-xs">{segno(k.differenza)} ({pct(k.differenzaPct)})</span></td>;
                        })}
                      </tr>
                    )}
                  </tbody>
                  <tfoot><tr className="font-semibold"><td>Totale</td>{[...rf.stazioni, rf.totale].map((x) => <td key={x.stazione} className="tabular-nums">{x.tutte.rotte} / {x.tutte.forecast}<span className={`block text-xs ${colore(x.tutte.differenzaPct)}`}>{segno(x.tutte.differenza)} ({pct(x.tutte.differenzaPct)})</span></td>)}</tr></tfoot>
                </table>
                <h3 className="mb-1 mt-4 font-semibold">Una station alla volta, tipo per tipo<Guida cosa="Per ogni station i suoi giorni, con Next day, Same day e SWA/Micro fatte e previste." da="Gli stessi dati della tabella «Station per station»." come="Una riga per ogni giorno chiuso di cui il sito ha le rotte." perche="Per vedere in quale giorno e su quale tipo di rotta Amazon ha dato più o meno del previsto." /></h3>
                {rf.stazioni.filter((x) => x.dettaglio.length > 0).map((x) => (
                  <details key={x.stazione} id={`giorni-${x.stazione}`} className="mb-2 rounded-control border border-line" open={rf.stazioni.length === 1}>
                    <summary className="cursor-pointer px-3 py-2"><b>{x.stazione}</b> <span className="tabular-nums">{x.tutte.rotte} rotte fatte, {x.tutte.forecast} previste</span> <span className={`tabular-nums ${colore(x.tutte.differenzaPct)}`}>{segno(x.tutte.differenza)} ({pct(x.tutte.differenzaPct)})</span>{x.mancanti.length > 0 && <span className="text-xs text-warn"> · mancano ancora: {x.mancanti.map(giorno).join(", ")}</span>}</summary>
                    <div className="overflow-x-auto p-2">{tabellaGiorni(x, oggiDi(rf.oggi, x.stazione))}</div>
                  </details>
                ))}
              </div>
            </details>
          </>
        ) : <p className="text-sm text-ink-muted">{rf.totale.mancanti.length ? "Mancano ancora le rotte di questa settimana: arrivano con il giro del portale." : <>Mancano le rotte previste per questa settimana: il file si carica in <Link className="underline" href="/fatture-amazon/forecast">Rotte previste</Link>.</>}</p>}
        {rf.oggi && (
          <p className="mt-3 text-sm"><b>Oggi, {giorno(rf.oggi.data)}</b> <span className="text-ink-muted">(alle {quando(rf.ultimoLive!).slice(-5)}, provvisorio, fuori dal totale)</span>: {(() => {
            const senza = rf.oggi.perStazione.reduce((t, x) => t + (x.daAssegnare ?? 0), 0), r = rf.oggi.perStazione.reduce((t, x) => t + x.rotte.next + x.rotte.same + x.rotte.mfn, 0), f = rf.oggi.perStazione.reduce((t, x) => t + x.forecast.next + x.forecast.same + x.forecast.mfn, 0);
            return <>{r.toLocaleString("it-IT", { useGrouping: "always" })} rotte in programma, {f.toLocaleString("it-IT", { useGrouping: "always" })} previste. {CATEGORIE.map((c) => `${NOMI_CATEGORIA[c]} ${rf.oggi!.perStazione.reduce((t, x) => t + x.rotte[c], 0)} su ${rf.oggi!.perStazione.reduce((t, x) => t + x.forecast[c], 0)}`).join(" · ")}.{senza > 0 ? ` ${senza === 1 ? "Una non ha" : `${senza} non hanno`} ancora l'autista: ${senza === 1 ? "è contata perché deve" : "sono contate perché devono"} ancora partire.` : ""}</>;
          })()}</p>
        )}
        {!rf.oggi && <p className="mt-3 text-xs text-ink-muted">Le rotte di oggi arrivano con il giro del portale, dalle {orario}.</p>}
      </section>

      <section id="giro" className="card scroll-mt-20 p-4 text-sm md:p-5">
        <h2 className="mb-2 text-[19px] font-semibold">Il giro del portale di oggi è fatto?<Guida
          cosa="Se oggi qualcuno ha fatto il giro del portale Amazon, e come si fa: tre passi, pochi minuti."
          da="Il portale logistics.amazon.it, con la vostra sessione: il sito non vede password né codici."
          come={`Il preferito apre una finestra del sito, che chiede al portale solo quello che manca (al massimo ${budget} letture per giro, una ogni 1,5 secondi) e lo salva: pacchi per station e autista, rotte, voti di Amazon, le rotte di oggi, le fatture nuove (quelle ancora in revisione no) e, per ultimi, le rotte e i km pagati di Harmony.`}
          perche="Il portale cancella i dati dopo un po' (le rotte dopo 92 giorni, i pacchi per autista dopo 53 settimane): con un giro al giorno il sito li tiene tutti." /></h2>
        <p className={`text-base font-semibold ${fattoAlle ? "text-ok" : "text-warn"}`}>{rispostaGiro({ fattoAlle, nonFinitoAlle, orario })}</p>
        {restaOra.length > 0 ? (
          <p className="mt-1"><b>{fattoAlle ? "Resta" : "Dai giorni prima resta"}:</b>{" "}
            {restaOra.map((v, i) => <span key={v.chiave}>{i > 0 && " · "}{v.chiave === "fatture" ? <Link className="font-semibold underline" href="/fatture-amazon/importa">{v.testo}</Link> : v.chiave === "ignoto" ? v.testo : <a className="underline" href="#scadenze">{v.testo}</a>}</span>)}.</p>
        ) : fattoAlle ? <p className="mt-1">Non resta niente da fare.</p> : null}
        {ultimo && <p className="mt-1 text-xs text-ink-muted">Ultimo giro del portale: {quando(ultimo.creatoIl)}{ultimo.completato ? `, ${ultimo.nuove.toLocaleString("it-IT", { useGrouping: "always" })} righe salvate` : ", non finito"}.</p>}
        {preferitoVecchio && (
          <p className="mt-3 rounded-control border border-warn bg-warn-soft px-3 py-2">
            <b>Rifai il preferito, una volta sola (un minuto).</b> Il tuo è di prima del 16/12: funziona, ma non prende le rotte e i km pagati di Harmony.{" "}
            <span className="max-sm:hidden">Trascina di nuovo il pulsante qui sotto nella barra dei preferiti e cancella quello vecchio (tasto destro → Elimina).</span>
            <span className="sm:hidden">Si rifà dal computer, in questa stessa pagina.</span>
          </p>
        )}
        <div className="mt-3">
          {chiusi ? <Esplodi dentro titolo="Rifare il giro del portale o il preferito" riassunto="Dal computer o dal telefono">{passi}</Esplodi> : passi}
        </div>
      </section>

      {peak && (
        <Esplodi id="incentivi" titolo="Premi di Natale di questa settimana" aperto={!!peak.kpi.righeDaContestare}
          riassunto={<>{livelliOra.length ? `Vicine a un cambio di livello: ${livelliOra.map((l) => nomeLinea(l.chiave)).join(", ")}` : "Nessuna station vicina a un cambio di livello"}{peak.kpi.righeDaContestare ? <span className="text-danger"> · {peak.kpi.daContestare.toLocaleString("it-IT", { useGrouping: "always" })} € da contestare</span> : null}</>}>
          <div className="text-sm">
          <p className="mb-2 text-ink-muted">Dove poche rotte in più o in meno cambiano il premio.<Guida
            cosa="Le station che questa settimana sono a poche rotte da un altro livello del premio, e cosa resta da contestare."
            da="La pagina Premi di Natale da Amazon: rotte fatte fino a ieri e rotte previste per i giorni dopo."
            come="Il livello dipende da quante rotte al giorno si fanno sopra le rotte di partenza (baseline). Gli euro sono indicativi: valgono con l'affidabilità (CR) al 100%."
            perche="In queste station accettare o rifiutare qualche rotta in più può valere migliaia di euro." /></p>
          {livelliOra.length ? (
            <ul className="list-disc pl-5">{livelliOra.map((l) => (
              <li key={l.chiave}><b>{nomeLinea(l.chiave)}</b>, livello {l.livello}: {l.su !== null && l.su <= 10 ? <>con <b>{l.su}</b> rotte in più sale al {l.livello + 1} (circa {l.valoreSu !== null ? `+${l.valoreSu.toLocaleString("it-IT", { useGrouping: "always" })} €` : "—"})</> : null}{l.su !== null && l.su <= 10 && l.giu !== null && l.giu <= 10 ? "; " : null}{l.giu !== null && l.giu <= 10 ? <span className="text-warn">perdendo <b>{l.giu}</b> rotte scende al {l.livello - 1} (circa {l.valoreGiu !== null ? `${l.valoreGiu.toLocaleString("it-IT", { useGrouping: "always" })} €` : "—"})</span> : null}</li>
            ))}</ul>
          ) : <p className="text-ink-muted">Nessuna station a meno di 10 rotte da un cambio di livello.</p>}
          <p className="mt-2">{peak.kpi.righeDaContestare ? <span className="text-danger">{peak.kpi.daContestare.toLocaleString("it-IT", { useGrouping: "always" })} € da contestare{peak.kpi.primaScadenza ? ` entro il ${peak.kpi.primaScadenza.split("-").reverse().join("/")}` : ""}. </span> : null}<Link className="underline" href="/incentivi-peak">Premi di Natale da Amazon →</Link></p>
          </div>
        </Esplodi>
      )}

      <Esplodi id="harmony" titolo="Rotte e km pagati (Harmony)" aperto={hg.modo !== "attivo"}
        riassunto={<>{harUltimo ? <>Ultimo giorno {gg(harUltimo.data)}: {harUltimo.rotte.toLocaleString("it-IT", { useGrouping: "always" })} rotte e {harUltimo.km.toLocaleString("it-IT", { useGrouping: "always" })} km pagati in {harUltimo.station} station</> : "Ancora nessun dato"}{riprovaHar.length > 0 && <span className="text-danger"> · {riprovaHar.length} {riprovaHar.length === 1 ? "lettura da riprovare" : "letture da riprovare"}</span>}</>}>
        <p className="mb-2 text-sm text-ink-muted">Le rotte e i km che Amazon paga, il giorno dopo.<Guida
          cosa="Le rotte che Amazon paga e i km che rimborsa, per station e giorno, senza aspettare la fattura."
          da="Il file dell'«Esportazione settimanale» di Harmony (portale Amazon), uno per station: lo scarica il giro del portale. Si può anche caricare a mano qui sotto."
          come="Una rotta con due autisti conta una, ogni rescue conta una. Una rotta «esclusa» (le SWA chieste e non ancora confermate) si conta come pagata ed è provvisoria. Km pagati = Indennità Distanza Totale. Un file più vecchio non sostituisce mai uno più nuovo."
          perche="Per vedere subito rotte e km pagati e accorgersi delle SWA che mancano." /></p>
        <div className="mb-3 rounded-control border border-line p-3 text-sm">
          <p className="mb-2 flex flex-wrap items-center gap-2">
            <b>Dal giro del portale:</b>
            {hg.modo === "attivo" ? <span className="badge-ok">salvataggio acceso</span> : hg.modo === "prova" ? <span className="badge-neutral">in prova: legge, non salva</span> : <span className="badge-danger">spento</span>}
            <span className="text-ink-muted">{hg.ultima ? `ultima lettura ${quando(hg.ultima)}` : "ancora nessuna lettura"}</span>
            <Guida
              cosa="Il giro del portale scarica da solo il file settimanale di Harmony di ogni station."
              da="Harmony. Al sito arrivano solo rotte, km e pacchi, mai i nomi degli autisti."
              come="A ogni giro: la settimana in corso (da lunedì) e fino a 4 settimane prima, finché hanno rotte provvisorie o non sono in fattura. In prova non salva: mette i numeri qui sotto, accanto a quelli che ci sono già."
              perche="Così rotte e km pagati arrivano ogni giorno, senza scaricare e trascinare 7 file." />
          </p>
          {hg.modo === "prova" && hg.prova.length > 0 && (
            <details className="mb-2" open>
              <summary className="cursor-pointer font-semibold">Prova: {hg.prova.length} giorni letti, {provaOk.length} a posto{provaNo.length ? <span className="text-danger">, {provaNo.length} da guardare</span> : ""}</summary>
              <div className="overflow-x-auto pt-2">
                <table className="table-base text-sm">
                  <thead><tr>
                    <ThSpiegato cosa="Station e giorno letti dal giro del portale." da="file di Harmony">Giorno</ThSpiegato>
                    <ThSpiegato cosa="Rotte e km pagati letti dal giro del portale, SWA comprese.">Letto</ThSpiegato>
                    <ThSpiegato cosa="I km delle rotte confermate sono uguali al riepilogo di Amazon (Weekly Report)?" come="Sì = uguali entro mezzo km. «—» = il riepilogo manca.">Km come Amazon</ThSpiegato>
                    <ThSpiegato cosa="Quello che il sito ha già per lo stesso giorno, se il file è stato caricato a mano.">Nel sito ora</ThSpiegato>
                    <ThSpiegato cosa="A posto = km uguali al riepilogo e, se il giorno è già nel sito, stessi numeri.">Esito</ThSpiegato>
                  </tr></thead>
                  <tbody>{hg.prova.map((g) => (
                    <tr key={`${g.stazione}${g.data}`}>
                      <td>{g.stazione} {giorno(g.data)}</td>
                      <td className="tabular-nums">{g.rotte.toLocaleString("it-IT", { useGrouping: "always" })} rotte · {g.km.toLocaleString("it-IT", { useGrouping: "always" })} km{g.rotteSwa ? <span className="text-ink-muted"> ({g.rotteSwa} SWA)</span> : null}{g.provvisorie ? <span className="text-warn"> · {g.provvisorie} provvisorie</span> : null}</td>
                      <td>{g.kmTornano === null ? "—" : g.kmTornano ? <span className="text-ok">sì</span> : <span className="text-danger">no ({g.kmControllo?.toLocaleString("it-IT", { useGrouping: "always" })} km nel riepilogo)</span>}</td>
                      <td className="tabular-nums">{g.sito ? `${g.sito.rotte.toLocaleString("it-IT", { useGrouping: "always" })} rotte · ${g.sito.km.toLocaleString("it-IT", { useGrouping: "always" })} km` : <span className="text-ink-muted">non c&apos;è</span>}</td>
                      <td>{provaOk.includes(g) ? <span className="text-ok">a posto</span> : <span className="text-danger">da guardare</span>}</td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
            </details>
          )}
          {hg.modo === "prova" && <p className="mb-2 text-ink-muted">Quando i numeri della prova tornano, il titolare accende il salvataggio.</p>}
          {hg.avvisi.length > 0 && <ul className="mb-2 list-disc pl-5 text-xs text-warn">{hg.avvisi.map((a) => <li key={a}>{a}</li>)}</ul>}
          {riprovaHar.length > 0 && <p className="mb-2 text-xs text-danger">Letture non riuscite, le rifà il prossimo giro: {riprovaHar.slice(0, 8).map((e) => `${e.stazione} settimana dal ${gg(e.periodo)}: ${e.errore ?? ""}${e.tentativi > 1 ? ` (${e.tentativi} volte)` : ""}`).join(" · ")}{riprovaHar.length > 8 ? ` · e altre ${riprovaHar.length - 8}` : ""}</p>}
          {vecchieHar.length > 0 && <p className="mb-2 text-xs text-ink-muted">Letture non riuscite che non servono più: {vecchieHar.slice(0, 8).map((e) => `${e.stazione} settimana dal ${gg(e.settimana)}: ${e.errore}${e.volte > 1 ? ` (${e.volte} volte)` : ""}`).join(" · ")}{vecchieHar.length > 8 ? ` · e altre ${vecchieHar.length - 8}` : ""}</p>}
          {user.superAdmin && <HarmonyModo modo={hg.modo} pronto={hg.prova.length > 0 && provaNo.length === 0} />}
        </div>
        {har.giorni.length === 0 ? <p className="mb-3 text-sm text-ink-muted">Ancora nessun dato{hg.modo === "prova" ? ": Harmony è in prova" : ""}.</p> : (() => {
          const st = [...new Set(har.giorni.map((g) => g.stazione))].sort();
          const giorni = [...new Set(har.giorni.map((g) => g.data))].sort().reverse();
          const cella = (d: string, s: string) => har.giorni.find((g) => g.data === d && g.stazione === s);
          const ultimi = har.giorni.filter((g) => g.data === giorni[0]);
          return (
            <>
              <p className="mb-2 text-sm">Ultimo giorno: <b>{gg(giorni[0])}</b>, <b>{ultimi.reduce((t, g) => t + g.rotte, 0).toLocaleString("it-IT", { useGrouping: "always" })}</b> rotte e <b>{ultimi.reduce((t, g) => t + g.km, 0).toLocaleString("it-IT", { useGrouping: "always" })}</b> km pagati in {ultimi.length} station ({ultimi.map((g) => g.stazione).join(", ")}).
                {har.ultimo && <span className="text-ink-muted"> Ultimo file caricato il {quando(har.ultimo.caricatoIl)} ({har.ultimo.stazione}).</span>}</p>
              <details className="mb-3 rounded-control border border-line" open>
                <summary className="cursor-pointer px-3 py-2 font-semibold">Giorno per giorno, ultime 5 settimane</summary>
                <div className="overflow-x-auto p-2">
                  <table className="table-base text-sm">
                    <thead><tr>
                      <ThSpiegato cosa="Giorno del servizio." da="Harmony">Giorno</ThSpiegato>
                      {st.map((s) => <ThSpiegato key={s} cosa={`Rotte pagate e km pagati di ${s}.`} come="Rotte · km; tra parentesi le SWA (ritiri MFN). Provvisorie = SWA che Amazon non ha ancora confermato, contate come pagate." da="file settimanale di Harmony">{s}</ThSpiegato>)}
                    </tr></thead>
                    <tbody>{giorni.map((d) => (
                      <tr key={d}>
                        <td>{gg(d)}</td>
                        {st.map((s) => { const g = cella(d, s); return (
                          <td key={s} className="tabular-nums">{!g ? <span className="text-ink-muted">manca</span> : <>
                            {g.rotte.toLocaleString("it-IT", { useGrouping: "always" })} · {g.km.toLocaleString("it-IT", { useGrouping: "always" })} km{g.rotteSwa ? <span className="text-ink-muted"> ({g.rotteSwa} SWA)</span> : null}
                            {g.provvisorie > 0 && <span className="block text-xs text-warn">{g.provvisorie} provvisorie</span>}
                            {g.daVerificare > 0 && <span className="block text-xs text-ink-muted">di cui {g.daVerificare} {g.daVerificare === 1 ? "esclusa" : "escluse"}, contate come pagate</span>}
                            {g.annullateAmzl != null && g.annullateAmzl > 0 && <span className="block text-xs text-ink-muted">+ {g.annullateAmzl} {g.annullateAmzl === 1 ? "tagliata" : "tagliate"} la mattina</span>}
                            {g.swaMancanti.length > 0 && <span className="block text-xs text-warn" title="Numeri che mancano nella sequenza SWAIN del giorno: di solito SWA chieste ad Amazon e non ancora entrate. È un indizio, non una prova.">mancano {g.swaMancanti.join(", ")}</span>}
                            {g.kmPrima !== null && g.kmPrima !== g.km && <span className="block text-xs text-ink-muted">{g.km > g.kmPrima ? "+" : ""}{(g.km - g.kmPrima).toLocaleString("it-IT", { useGrouping: "always" })} km rispetto al file prima</span>}
                          </>}</td>
                        ); })}
                      </tr>
                    ))}</tbody>
                  </table>
                  <p className="mt-2 text-xs text-ink-muted">«manca» non vuol dire zero. Le tagliate la mattina Amazon le paga a parte («AMZL Late Cancel» in fattura): non sono contate tra le rotte. In Harmony i km di un giorno con rotte provvisorie sono più bassi di questi, perché lì le provvisorie non ci sono.</p>
                </div>
              </details>
            </>
          );
        })()}
        <details className="rounded-control border border-line" open={hg.modo !== "attivo"}>
          <summary className="cursor-pointer px-3 py-2 font-semibold">Carica il file di Harmony a mano{hg.modo === "attivo" ? " (di solito lo fa il giro del portale)" : ""}</summary>
          <div className="p-3"><HarmonyZip /></div>
        </details>
      </Esplodi>

      <Esplodi titolo="Cosa c'è nel sito" riassunto={riassuntoDati({ pacchi: gg(dati.stazione.a), rotte: gg(dati.rotte.a), fatturate: gg(ultimoFatturato(fatturato)) })}>
        <p className="mb-2 text-sm text-ink-muted">I dati presi dal portale: da quando, fino a quando e dove si usano.<Guida
          cosa="Per ogni dato del portale Amazon: da quando a quando è nel sito e quali pagine lo usano."
          da="I dati salvati dal giro del portale."
          come="Dal e Al = primo e ultimo giorno (o settimana). Per le fatture: l'ultima arrivata e fino a che giorno copre."
          perche="Per vedere se manca qualcosa senza aprire le pagine una per una." /></p>
        <div className="overflow-x-auto">
          <table className="table-base text-sm">
            <thead><tr>
              <ThSpiegato cosa="Il tipo di dato." da="portale Amazon">Dato</ThSpiegato>
              <ThSpiegato cosa="Primo giorno o settimana che il sito ha (per le fatture: l'ultima arrivata).">Dal</ThSpiegato>
              <ThSpiegato cosa="Ultimo giorno o settimana che il sito ha (per le fatture: fino a che giorno copre l'ultima).">Al</ThSpiegato>
              <ThSpiegato cosa="Quante righe ci sono nel sito.">Righe</ThSpiegato>
              <ThSpiegato cosa="Le pagine che usano questo dato.">Dove si usa</ThSpiegato>
            </tr></thead>
            <tbody>{tipi.map((t) => (
              <tr key={t.nome}>
                <td>{t.nome}<Guida cosa={t.nome} da="il giro del portale Amazon" come={t.guida} perche="Per sapere fino a quando arriva il dato." /></td>
                <td>{t.da}</td><td>{t.a}</td><td>{t.righe ? t.righe.toLocaleString("it-IT", { useGrouping: "always" }) : "—"}</td>
                <td className="space-x-2">{t.usi.filter(Boolean).map((u, i) => typeof u === "string" ? <span key={i} className="text-ink-muted">{u}</span> : u)}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      </Esplodi>

      <Esplodi titolo="Le pagine che usano questi dati" riassunto={`${recap.length} pagine su Amazon`}>
        <ul className="grid gap-2 text-sm sm:grid-cols-2 lg:grid-cols-3">
          {recap.map((r) => <li key={r.href}><Link className="block rounded-control border border-line px-3 py-2 hover:bg-surface-2" href={r.href}><b>{r.label}</b><span className="block text-xs text-ink-muted">{r.descr}</span></Link></li>)}
        </ul>
      </Esplodi>

      <Esplodi id="scadenze" titolo="Dati che Amazon sta per cancellare" riassunto={riassuntoScadenze(inScadenza, errori.length, riprova.length)} aperto={inScadenza > 0}>
        <div className="text-sm">
        <p className="mb-2 text-ink-muted">Quello che manca lo prende il prossimo giro del portale.<Guida
          cosa="I dati che il portale cancellerà entro 14 giorni e che il sito non ha ancora, e le letture non riuscite."
          da="I giri del portale fatti finora."
          come="Il prossimo giro legge questi per primi."
          perche="Se nessuno fa il giro, questi dati si perdono." /></p>
        {scad.length === 0 ? <p className="text-ok">✓ Nessun dato in scadenza.</p> : (
          <ul className="list-disc pl-5">{[...new Set(scad.map((x) => x.fonte))].map((f) => {
            const st = scad.filter((x) => x.fonte === f);
            const primo = st.map((x) => x.periodi[0]).sort()[0];
            return <li key={f}><b>{nomeDato(f)}</b>: {st.reduce((t, x) => t + x.periodi.length, 0)} da leggere, a partire da {gg(primo)} ({st.map((x) => x.stazione).join(", ")})</li>;
          })}</ul>
        )}
        {errori.length > 0 && (
          <div className="overflow-x-auto">
          {errori.length > 15 && <p className="mt-3 text-xs text-ink-muted">Le ultime 15 di {fallite.length >= 400 ? `oltre ${errori.length}` : errori.length}.</p>}
          <table className="table-base mt-3 text-xs">
            <thead><tr><ThSpiegato cosa="Il dato del portale.">Dato</ThSpiegato><ThSpiegato cosa="La station.">Station</ThSpiegato><ThSpiegato cosa="Giorno o settimana.">Quando</ThSpiegato><ThSpiegato cosa="Quante volte di fila la lettura non è riuscita.">Volte</ThSpiegato><ThSpiegato cosa="Cosa ha risposto il portale.">Risposta del portale</ThSpiegato></tr></thead>
            <tbody>{errori.slice(0, 15).map((e) => <tr key={`${e.fonte}|${e.stazione}|${e.periodo}`}><td>{nomeDato(e.fonte)}</td><td>{e.stazione === "*" ? "tutte" : e.stazione}</td><td>{gg(e.periodo)}</td><td className={e.tentativi >= 3 ? "font-semibold text-danger" : ""}>{e.tentativi}</td><td className="text-ink-muted">{e.errore}</td></tr>)}</tbody>
          </table>
          </div>
        )}
        </div>
      </Esplodi>

      {user.superAdmin && (
        <Esplodi titolo="Se il giro del portale non basta" riassunto="Due modi di riserva: servono di rado">
          <div className="flex flex-col gap-3 text-sm">
            <p className="text-ink-muted">Il file di Harmony, se serve, si carica a mano in <a className="underline" href="#harmony">Rotte e km pagati</a>.</p>
            <Esplodi dentro id="recupero" titolo="Giro di recupero (per mettersi in pari)">
              <p className="text-ink-muted">Una volta sola, per scaricare tutto quello che manca al sito.<Guida
                  cosa="Un giro grande, che legge dal portale tutto quello che manca al sito e lo mette in un file invece di salvarlo."
                  da="Il portale logistics.amazon.it, come il giro di ogni giorno."
                  come="Fino a 3.000 letture, circa un'ora. Il file prima si controlla, poi si carica qui sotto."
                  perche="Per recuperare l'arretrato in una volta e controllarlo prima di salvarlo." /></p>
              <ol className="my-2 list-decimal pl-5">
                <li>Trascina il preferito qui sotto nella barra dei preferiti (o scarica la pagina con il preferito e trascinalo da lì).</li>
                <li>Entra in logistics.amazon.it, premi «FleetDSP – Recupero (file)» e tieni aperte le due finestre per circa un&apos;ora.</li>
                <li>Alla fine si scarica il file <code>recupero_portale_….json.gz</code>: mandalo per il controllo.</li>
                <li>Dopo il controllo, caricalo qui sotto.</li>
              </ol>
              <Segnalibro modo="file" />
              <div className="mt-3"><FileRecupero /></div>
            </Esplodi>
            <Esplodi dentro id="file" titolo="Hai ancora un file del vecchio «Estrattore FleetDSP»?">
              <p className="my-2 text-ink-muted">Non serve più: gli stessi dati li prende il giro del portale. Un file già scaricato (<code>amazon_portale_….json</code>) si può ancora caricare: aggiunge e aggiorna, non cancella.</p>
              <FileEstrattore />
            </Esplodi>
          </div>
        </Esplodi>
      )}
    </div>
  );
}
