import Link from "next/link";
import { PageHeader } from "@/components/ui";
import { Guida } from "@/components/Guida";
import { ThSpiegato } from "@/components/ThSpiegato";
import { db } from "@/lib/db";
import { FONTI } from "@/lib/portale-sync/catalogo";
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
import { daRiprovare, passiChiusi, riassuntoDati, riassuntoScadenze, rispostaGiro, ultimiGiri, ultimoFatturato, versionePreferito, vociResta } from "./sintesi";

export const dynamic = "force-dynamic";
export const metadata = { title: "Rotte fatte — FleetDSP" };

const giorno = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("it-IT", { weekday: "short", day: "2-digit", month: "2-digit", timeZone: "UTC" });
const segno = (n: number) => (n > 0 ? `+${n.toLocaleString("it-IT")}` : n.toLocaleString("it-IT"));
const pct = (p: number | null) => (p === null ? "—" : `${p > 0 ? "+" : ""}${p.toLocaleString("it-IT", { maximumFractionDigits: 1 })}%`);
const colore = (p: number | null) => (p === null ? "" : p <= -5 ? "text-danger" : p >= 5 ? "text-ok" : "");
const quando = (d: Date | string) => new Date(d).toLocaleString("it-IT", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Rome" });
const NOMI: Record<string, string> = { ...Object.fromEntries(FONTI.map((f) => [f.id, f.descrizione])), fatture: "Fatture", harmony: "Rotte e km pagati (Harmony)", harmony_prova: "Rotte e km pagati (Harmony, in prova)" };
const gg = (d: string | null | undefined) => (!d ? "—" : /^\d{4}-\d{2}-\d{2}$/.test(d) ? d.split("-").reverse().join("/") : d.replace("-W", " sett. "));
const SETTIMANALI: Record<string, string> = {
  qualita_stazione_settimana: "Qualità per station (scorecard: DCR, POD, CC…)", qualita_driver_settimana: "Qualità per driver", sicurezza_stazione_settimana: "Sicurezza per station",
  driver_settimana: "Pacchi per driver e settimana", stazione_settimana: "Pacchi per station e settimana",
};

/** Le pagine che usano i dati del portale (i recap): si vedono solo quelle che l'utente può aprire. */
const RECAP: { href: string; label: string; descr: string; perm?: Action; superAdmin?: boolean }[] = [
  { href: "#forecast", label: "Rotte contro forecast", descr: "questa settimana, per DS e giorno (in questa pagina)" },
  { href: "#harmony", label: "Rotte e km pagati", descr: "da Harmony, per DS e giorno (in questa pagina)" },
  { href: "/incentivi-peak", label: "Premi di Natale da Amazon", descr: "P1 e P2 calcolati, pagato, ricorsi e stima" },
  { href: "/qualita-amazon", label: "Come ci giudica Amazon", descr: "scorecard di Amazon per station e settimana" },
  { href: "/costo-pacco", label: "Costo di un pacco Amazon", descr: "costo, ricavo e margine per pacco, per DS e mese", perm: "costi.view" },
  { href: "/costo-pacco/driver", label: "Driver", descr: "pacchi, DNR e costo per driver", perm: "costi.view", superAdmin: true },
  { href: "/costo-pacco/qualita", label: "Dati del portale: tornano?", descr: "cosa non torna, giorni coperti, rotte del portale contro fattura", perm: "costi.view" },
  { href: "/fatture-amazon/registro", label: "Fatture", descr: "registro delle fatture, anche quelle arrivate dal giro", perm: "fatture.registro" },
  { href: "/fatture-amazon/fatturato", label: "Fatturato", descr: "per mese, DS e classe", perm: "fatturato.view" },
  { href: "/fatture-amazon/contestare", label: "Rotte da contestare", descr: "rotte pagate meno della tariffa", perm: "fatturato.view" },
  { href: "/fatture-amazon/forecast", label: "Rotte previste", descr: "le prossime settimane e la stima del mese", perm: "forecast.view" },
  { href: "/presenze", label: "Presenze Amazon", descr: "pacchi del portale nei giorni senza CSV", perm: "presenze.view" },
];

/** I giorni confrontati di una DS (o di tutte), tipo per tipo: la riga Totale è il totale della DS nella tabella per station. */
function tabellaGiorni(x: ConfrontoStazione, oggi: OggiProvvisorio | null = null) {
  return (
                <table className="table-base text-sm">
                  <thead>
                    <tr><ThSpiegato rowSpan={2} cosa="Giorno confrontato (chiuso, con le rotte scaricate).">Giorno</ThSpiegato>{[...CATEGORIE, "tutte" as const].map((c) => <th key={c} colSpan={3}>{c === "tutte" ? "Totale" : NOMI_CATEGORIA[c]}</th>)}<ThSpiegato rowSpan={2} cosa="Da dove vengono le rotte del giorno." come="Harmony = rotte pagate da Amazon; giro = rotte eseguite lette dal portale; Harmony e giro = alcune DS con l'una, altre con l'altro.">Fonte</ThSpiegato></tr>
                    <tr>{[...CATEGORIE, "tutte" as const].flatMap((c) => [
                      <ThSpiegato key={`${c}r`} cosa="Rotte date da Amazon nel giorno." da="Harmony o giro">Rotte</ThSpiegato>,
                      <ThSpiegato key={`${c}f`} cosa="Rotte del forecast dello stesso giorno, per le stesse DS." da="file PROF next/same, pagina Rotte previste">Forecast</ThSpiegato>,
                      <ThSpiegato key={`${c}d`} cosa="Rotte meno forecast, in valore e in percentuale sul forecast." come="Rotte − forecast; % = differenza ÷ forecast.">Δ</ThSpiegato>,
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
                        <td className="text-xs">{g.fonte === "harmony" ? "Harmony" : g.fonte === "giro" ? "giro" : "Harmony e giro"}</td>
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
                        <td className="text-xs">giro di oggi: rotte in programma, fuori dal totale</td>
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
    // lo stesso elenco di Fatture → Importa, «Arrivate dal giro del portale»: qui solo quante sono, a chi le può prendere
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
  const vai = (href: string, label: string) => recap.some((r) => r.href === href) ? <Link key={href} className="underline" href={href}>{label}</Link> : null;
  const tipi: { nome: string; guida: string; da: string; a: string; righe: number; usi: (React.ReactNode | null)[] }[] = [
    { nome: "Pacchi, DNR e resi per station e giorno", guida: "spediti, consegnati, DNR, resi e rotte del portale, per station", da: gg(dati.stazione.da), a: gg(dati.stazione.a), righe: dati.stazione.righe, usi: [vai("/costo-pacco", "Costo di un pacco Amazon"), vai("/presenze", "Presenze Amazon")] },
    { nome: "Pacchi e DNR per driver e giorno", guida: "gli stessi numeri per driver (i nomi stanno solo nell'anagrafica dei driver)", da: gg(dati.driver.da), a: gg(dati.driver.a), righe: dati.driver.righe, usi: [vai("/costo-pacco/driver", "Driver"), vai("/costo-pacco", "Costo di un pacco Amazon"), can(user, "presenze.view") ? <Link key="csv" className="underline" href="/presenze/archivio#csv-amazon">Scarica il CSV del mese</Link> : null] },
    { nome: "Rotte per giorno", guida: "una riga per rotta: driver, stop, pacchi, durata (il portale le tiene 92 giorni)", da: gg(dati.rotte.da), a: gg(dati.rotte.a), righe: dati.rotte.righe, usi: [vai("#forecast", "Rotte contro forecast"), vai("/costo-pacco/qualita", "Dati del portale: tornano?")] },
    { nome: "Rotte di oggi (provvisorie)", guida: "le rotte del giorno lette dall'ultimo giro: si sostituiscono a ogni giro e spariscono quando arrivano quelle definitive", da: "oggi", a: dati.live.ultimo ? `giro delle ${quando(dati.live.ultimo).slice(-5)}` : "—", righe: dati.live.righe, usi: [vai("#forecast", "Rotte contro forecast")] },
    ...dati.settimanali.map((x) => ({ nome: SETTIMANALI[x.fonte] ?? NOMI[x.fonte] ?? x.fonte, guida: /qualita|sicurezza/.test(x.fonte) ? "dato settimanale salvato così come lo dà il portale: lo mostra la pagina Come ci giudica Amazon" : "dato settimanale che il giro non scarica più dal 17/12/2026: nessuna pagina lo usava (gli stessi pacchi ci sono già giorno per giorno). Le righe salvate fino ad allora restano", da: gg(x.da), a: gg(x.a), righe: x.righe, usi: [/qualita|sicurezza/.test(x.fonte) ? vai("/qualita-amazon", "Come ci giudica Amazon") : "non più scaricato"] })),
    { nome: "Rotte e km pagati (Harmony)", guida: "una riga per rotta pagata: tipo, km pagati da Amazon, pacchi e se è provvisoria; dallo ZIP settimanale di Harmony, scaricato dal giro o caricato a mano in questa pagina", da: gg(har.da), a: gg(har.a), righe: har.righe, usi: [vai("#harmony", "Rotte e km pagati")] },
    { nome: "Fatture", guida: `l'ultima fattura del registro${dati.fatture.inRevisione ? `; sul portale ${dati.fatture.inRevisione} in revisione da Amazon al ${gg(dati.fatture.revisioneAl)} (non si importano finché non sono definitive)` : ""}`, da: dati.fatture.ultima ?? "—", a: gg(dati.fatture.finoAl), righe: 0, usi: [vai("/fatture-amazon/registro", "Fatture"), vai("/fatture-amazon/fatturato", "Fatturato"), vai("/fatture-amazon/contestare", "Rotte da contestare")] },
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
      <p className="mb-3 sm:hidden"><Link className="btn-primary" href="/portale-amazon/telefono">Fai il giro dal telefono: app o preferito</Link></p>
      <p className="mb-1 font-semibold">Dal computer, in tre passi</p>
      <ol className="mb-3 list-decimal pl-5">
        <li>La prima volta, su ogni computer: trascina il pulsante qui sotto nella barra dei preferiti (o copialo e crea un preferito con quell&apos;indirizzo). È l&apos;unico preferito Amazon che serve: «Estrattore FleetDSP», «Esploratore portale» e il preferito delle fatture si possono cancellare.</li>
        <li>Apri il portale: <a className="font-semibold underline" href={`${PORTALE}/performance`} target="_blank" rel="noopener noreferrer">logistics.amazon.it</a> e fai il login come sempre (password e 2FA solo lì).</li>
        <li>Sulla pagina del portale premi il preferito <b>«FleetDSP – Giro portale»</b>: si apre una finestra del sito con la barra di avanzamento. Tieni aperte tutte e due finché non dice «Giro finito».</li>
      </ol>
      <p className="mb-3 text-ink-muted">Non c&apos;è altro da fare né da scegliere: cosa leggere lo decide il sito. Le fatture nuove le trovi poi in Fatture → Importa, riquadro «Arrivate dal giro del portale» (i PDF vanno da soli in archivio); il CSV dei driver di qualsiasi mese si scarica da Presenze Amazon → Archivio file.</p>
      <Segnalibro />
      <div className="mt-3">
        <Esplodi dentro id="telefono" titolo="Fare il giro dal telefono" riassunto="Stesso preferito: sul telefono il giro gira in un riquadro sopra la pagina di Amazon, in una scheda sola">
          <p className="mb-2 text-ink-muted">Sul telefono due schede non lavorano insieme (quella in secondo piano viene messa in pausa): per questo lì il preferito non apre una finestra, ma un riquadro del sito sopra la pagina di Amazon. Le letture e i controlli sono gli stessi del computer.<Guida
            cosa="come si fa il giro del portale dal telefono"
            da="lo stesso preferito del computer, dalla versione del 19/12/2026"
            come="il preferito mette il sito in un riquadro sopra la pagina di Amazon e tiene lo schermo acceso; il riquadro si collega al sito con «Collega» (una scheda del sito si apre e si richiude) e poi fa il giro di sempre. I PDF delle fatture, dal telefono, non vanno nell'archivio condiviso: le fatture si registrano lo stesso"
            perche="per non dover aspettare di essere al computer: il portale cancella i dati dopo qualche settimana" /></p>
          <ol className="list-decimal pl-5">
            <li><b>Su Android c&apos;è l&apos;app «FleetDSP Giro»:</b> si scarica dalla pagina <Link className="font-semibold underline" href="/portale-amazon/telefono">Il giro dal telefono</Link>, si installa una volta e poi basta aprirla: il giro parte da solo e i passi qui sotto non servono.</li>
            <li><b>Senza app (o su iPhone), una volta sola metti il preferito sul telefono:</b> la stessa pagina ti porta passo per passo e alla fine ti fa provare il preferito: diventa verde quando è salvato bene.</li>
            <li>Dal telefono apri <a className="font-semibold underline" href={`${PORTALE}/performance`} target="_blank" rel="noopener noreferrer">logistics.amazon.it</a> ed entra come sempre.</li>
            <li><b>Premi il preferito sulla pagina di Amazon.</b> Su Chrome per Android: tocca la barra dell&apos;indirizzo, scrivi «giro» e tocca la riga con la stella (dal menu dei preferiti non parte). Su iPhone con Safari: apri i preferiti e toccalo.</li>
            <li>Nel riquadro premi <b>«Collega al sito e parti»</b>: si apre per un attimo una scheda del sito e si richiude. Se ti chiede di entrare nel sito, entra, torna alla scheda di Amazon e premi di nuovo «Collega».</li>
            <li>Lascia la scheda in primo piano finché non dice «Giro finito», poi «Chiudi». Se esci a metà il giro si mette in pausa: non si perde niente, quello che è già letto è salvato e il giro dopo riparte da lì.</li>
          </ol>
        </Esplodi>
      </div>
      <p className="mt-2 text-xs text-ink-muted">Se il browser blocca la finestra, consenti i popup per logistics.amazon.it. Se Amazon chiede di rifare il login o mostra una verifica, il giro si ferma da solo e lo dice: si riprende con il giro dopo, da dove si era fermato.</p>
    </>
  );
  return (
    <div className="flex flex-col gap-5">
      <PageHeader pagina="/portale-amazon" title="Rotte fatte" subtitle="Il giro del portale di ogni giorno, le rotte contro il forecast e tutto quello che il sito prende da Amazon." />

      <section id="giro" className="card scroll-mt-20 p-4 text-sm md:p-5">
        <h2 className="mb-2 text-[19px] font-semibold">Il giro di oggi è fatto?<Guida
          cosa="Come si fa il giro del portale Amazon: tre passi, pochi minuti."
          da="Il portale logistics.amazon.it, con la vostra sessione: il sito non vede password né codici."
          come={`Il segnalibro apre una finestra del sito, che chiede al portale solo quello che manca (al massimo ${budget} letture per giro, una ogni 1,5 secondi) e lo salva: pacchi e DNR per station e driver, rotte, qualità e sicurezza, le rotte di oggi, le fatture nuove (i PDF si leggono nella finestra e vanno nell'archivio del sito come quelli trascinati a mano; quelle in revisione da Amazon no) e, per ultimi, le rotte e i km pagati di Harmony.`}
          perche="Il portale cancella i dati dopo qualche settimana (rotte dopo 92 giorni, driver dopo 53 settimane): con il giro di ogni giorno il sito li tiene tutti e i confronti sono sempre aggiornati." /></h2>
        <p className={`text-base font-semibold ${fattoAlle ? "text-ok" : "text-warn"}`}>{rispostaGiro({ fattoAlle, nonFinitoAlle, orario })}</p>
        {restaOra.length > 0 ? (
          <p className="mt-1"><b>{fattoAlle ? "Resta" : "Dai giri di prima resta"}:</b>{" "}
            {restaOra.map((v, i) => <span key={v.chiave}>{i > 0 && " · "}{v.chiave === "fatture" ? <Link className="font-semibold underline" href="/fatture-amazon/importa">{v.testo}</Link> : v.chiave === "ignoto" ? v.testo : <a className="underline" href="#scadenze">{v.testo}</a>}</span>)}.</p>
        ) : fattoAlle ? <p className="mt-1">Non resta niente da fare.</p> : null}
        {ultimo && <p className="mt-1 text-xs text-ink-muted">Ultimo giro: {quando(ultimo.creatoIl)}{ultimo.completato ? `, ${ultimo.nuove.toLocaleString("it-IT")} righe salvate` : ", non finito"}.</p>}
        {preferitoVecchio && (
          <p className="mt-3 rounded-control border border-warn bg-warn-soft px-3 py-2">
            <b>Rifai il preferito, una volta sola (un minuto).</b> Quello che hai usato nell&apos;ultimo giro è di prima del 16/12: funziona ancora, ma non prende le rotte e i km pagati di Harmony.
            Trascina di nuovo il pulsante qui sotto nella barra dei preferiti e cancella quello vecchio (tasto destro → Elimina). Questo avviso sparisce al primo giro fatto con quello nuovo.
          </p>
        )}
        <div className="mt-3">
          {chiusi ? <Esplodi dentro titolo="Rifare il giro o il preferito" riassunto="I tre passi dal computer, il pulsante del preferito e il giro dal telefono">{passi}</Esplodi> : passi}
        </div>
      </section>

      <section id="forecast" className="card scroll-mt-20 p-4 md:p-5">
        <h2 id="rotte-forecast" className="mb-1 scroll-mt-4 text-[19px] font-semibold">{rf.inCorso ? "Rotte di questa settimana contro il forecast" : `Rotte della settimana ${rf.settimana} contro il forecast`}<Guida
          cosa="Quante rotte Amazon ci ha dato questa settimana (domenica-sabato) rispetto al forecast, solo nei giorni per cui le rotte sono già scaricate: mele con mele."
          da="Una fonte sola per ogni giorno e DS: le rotte che Amazon paga secondo Harmony (Rotte e km pagati, più sotto) dove ci sono già; dove mancano, le rotte eseguite lette dal giro di ogni giorno. Forecast: i file PROF next/same caricati in Rotte previste."
          come={`Per ogni DS entrano solo i giorni chiusi (fino a ieri) con le rotte scaricate, e il forecast degli stessi giorni. Le rotte si contano come le paga Amazon: next day = rotte a blocco pieno con più di ${soglia} pacchi consegnati; SWA/Micro = i ritiri MFN (ogni rotta: i pickup non consegnano pacchi) più la micro cargo di DLO4 (cargo bike, 2 blocchi = 1 rotta, e Micro Oversize), che ha una tariffa sua e sta fuori dalle next; same day = ciclo del mattino più il maggiore dei due cicli del pomeriggio (A + max(B, C), come fatture e forecast). Tipi come nel file forecast. Verificato sulle fatture: stesse rotte o quasi. Forecast: ultima versione per DS e giorno, come nella pagina Forecast. Oggi sta a parte: le rotte di metà giornata sono provvisorie.`}
          perche="Per sapere se Amazon ci dà più o meno rotte del previsto senza aspettare le fatture, e senza falsi allarmi nei giorni non ancora scaricati." /></h2>
        <div className="mb-2 flex flex-wrap gap-2 text-sm print:hidden">
          <Link href={`/portale-amazon?settimana=${rf.settimanaPrima}#rotte-forecast`} className="btn-secondary">← Settimana prima ({rf.settimanaPrima})</Link>
          {!rf.inCorso && <Link href="/portale-amazon#rotte-forecast" className="btn-secondary">Settimana in corso</Link>}
          {rf.totale.giorni.length > 0 && <a href={`/api/portale-amazon/rotte-forecast${rf.inCorso ? "" : `?settimana=${rf.settimana}`}`} className="btn-primary">Scarica Excel (recap e giorno per giorno)</a>}
        </div>
        {rf.totale.giorni.length ? (
          <>
            <p className="mb-1 text-sm">Settimana <b>{rf.settimana}</b>, giorni confrontati: <b>{rf.totale.giorni.map(giorno).join(", ")}</b>.</p>
            <p className="mb-3 text-sm"><span className={`text-2xl font-bold tabular-nums ${colore(rf.totale.tutte.differenzaPct)}`}>{pct(rf.totale.tutte.differenzaPct)}</span>{" "}
              <b>{rf.totale.tutte.rotte.toLocaleString("it-IT")}</b> rotte contro <b>{rf.totale.tutte.forecast.toLocaleString("it-IT")}</b> di forecast negli stessi giorni ({segno(rf.totale.tutte.differenza)}).{" "}
              <span className="text-ink-muted">{CATEGORIE.map((c) => `${NOMI_CATEGORIA[c]} ${segno(rf.totale[c].differenza)} (${pct(rf.totale[c].differenzaPct)})`).join(" · ")}</span></p>
            <p className="mb-3 text-sm">
              <b>Da dove vengono le rotte:</b>{" "}
              {rf.totale.giorniHarmony.length === 0
                ? <>eseguite secondo il giro <span className="badge-neutral">stima</span>. Harmony non ha ancora questi giorni: arrivano con il prossimo giro.</>
                : <>pagate secondo Harmony, contate come la fattura <span className="badge-ok">il più vicino alla fattura</span>{rf.stazioni.some((x) => x.giorni.length > x.giorniHarmony.length) ? <>; dove Harmony manca, eseguite secondo il giro ({rf.stazioni.filter((x) => x.giorni.length > x.giorniHarmony.length).map((x) => `${x.stazione} ${x.giorni.filter((d) => !x.giorniHarmony.includes(d)).map(giorno).join(", ")}`).join(" · ")})</> : null}.
                  {rf.totale.eseguiteGiro !== null && rf.totale.eseguiteGiro !== rf.totale.pagateHarmony && <> Negli stessi giorni il giro ha visto <b>{rf.totale.eseguiteGiro.toLocaleString("it-IT")}</b> rotte eseguite contro <b>{rf.totale.pagateHarmony.toLocaleString("it-IT")}</b> pagate: {rf.totale.eseguiteGiro > rf.totale.pagateHarmony ? "le rotte in più sono fatte e non (ancora) pagate, da guardare DS per DS qui sotto" : "Harmony paga più rotte di quelle che il giro ha contato"}.</>}</>}
            </p>
            {rf.totale.mancanti.length > 0 && <p className="mb-3 text-xs text-warn">Non ancora nel confronto (rotte da scaricare con il giro): {rf.stazioni.filter((x) => x.mancanti.length).map((x) => `${x.stazione} ${x.mancanti.map(giorno).join(", ")}`).join(" · ")}.</p>}
            <details className="rounded-control border border-line">
              <summary className="cursor-pointer px-3 py-2 font-semibold">Station per station: next, same day e SWA/Micro</summary>
              <div className="overflow-x-auto p-2">
                <table className="table-base text-sm">
                  <thead>
                    <tr><th rowSpan={2}>DS</th>{[...CATEGORIE, "tutte" as const].map((c) => <th key={c} colSpan={3} className="text-center">{c === "tutte" ? "Totale" : NOMI_CATEGORIA[c]}</th>)}
                      <ThSpiegato rowSpan={2} cosa="Da dove vengono le rotte della DS e, nei giorni di Harmony, quante ne ha viste il giro." come="Harmony = rotte che Amazon paga, contate come la fattura. Giro = rotte eseguite, contate con la regola dei pacchi. Eseguite più delle pagate = rotte fatte e non (ancora) pagate: di solito SWA chieste e non ancora entrate." da="Rotte e km pagati (Harmony) e rotte del giro">Fonte</ThSpiegato></tr>
                    <tr>{[...CATEGORIE, "tutte" as const].flatMap((c) => [
                      <ThSpiegato key={`${c}r`} cosa={`Rotte ${c === "tutte" ? "di tutti i tipi" : NOMI_CATEGORIA[c]} date da Amazon nei giorni confrontati della DS.`} come={c === "mfn" ? "Ogni ritiro MFN (SWA) con un driver, più la micro cargo di DLO4: cargo bike, 2 blocchi = 1 rotta, e Micro Oversize." : c === "tutte" ? "Somma dei tre tipi." : c === "same" ? "Ciclo del mattino + il maggiore dei cicli del pomeriggio (A + max(B, C))." : `Rotte con più di ${soglia} pacchi consegnati; cargo bike 2 blocchi = 1 rotta.`} da="portale Amazon, rotte">Rotte</ThSpiegato>,
                      <ThSpiegato key={`${c}f`} cosa="Rotte del forecast negli stessi giorni." da="file PROF next/same, pagina Rotte previste">Forecast</ThSpiegato>,
                      <ThSpiegato key={`${c}d`} cosa="Rotte meno forecast, in valore e in percentuale sul forecast." come="Rotte − forecast; % = differenza ÷ forecast.">Δ</ThSpiegato>,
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
                        <td className="text-xs">{x.giorni.length === 0 ? "—" : x.giorniHarmony.length === 0 ? "giro" : <>
                          {x.giorniHarmony.length === x.giorni.length ? "Harmony" : `Harmony ${x.giorniHarmony.length} giorni su ${x.giorni.length}, poi giro`}
                          {x.eseguiteGiro !== null && x.eseguiteGiro !== x.pagateHarmony && <span className={`block ${x.eseguiteGiro > x.pagateHarmony ? "text-warn" : "text-ink-muted"}`}>giro: {x.eseguiteGiro.toLocaleString("it-IT")} eseguite ({segno(x.eseguiteGiro - x.pagateHarmony)})</span>}
                        </>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="mt-2 text-xs text-ink-muted">Le DS (DLZ3 in DLZ2, DVN5 e DVN6 in DVN1, come in fattura). * = qualche giorno della DS non è ancora scaricato e resta fuori dal confronto; passa il mouse sulla DS per vedere i giorni confrontati.</p>
              </div>
            </details>
            <div className="mt-3 rounded-control border border-line p-3">
              <h3 className="mb-2 font-semibold">La settimana giorno per giorno: forecast contro rotte<Guida cosa="Per ogni giorno della settimana Amazon la colonna grigia è il forecast e quella blu le rotte date da Amazon (tutti i tipi, tutte le station). I giorni non ancora chiusi hanno solo il forecast; oggi, se il giro è fatto, ha le rotte in programma ed è provvisorio." da="Gli stessi numeri della tabella «Giorno per giorno» qui sotto: Harmony dove c'è, altrimenti il giro; forecast dai file PROF." come="Nei giorni confrontati rotte e forecast sono delle stesse DS (quelle con il giorno scaricato). Nei giorni che devono ancora venire il forecast è di tutte le station." perche="Per vedere a colpo d'occhio in quali giorni Amazon ha dato meno rotte del previsto e quanto forecast resta nella settimana." /></h3>
              <ColonneAffiancate descrizione={`Forecast e rotte per giorno della settimana ${rf.settimana}`} serie={[{ nome: "Forecast", colore: COLORI.grigio }, { nome: "Rotte", colore: COLORI.blu }]}
                periodi={rf.grafico.map((g) => ({ chiave: g.data, etichetta: giorno(g.data), nome: giorno(g.data), valori: [g.forecast, g.rotte], nota: g.stato === "oggi" ? "Oggi: rotte in programma, provvisorie, fuori dal totale." : g.stato === "futuro" ? "Giorno non ancora chiuso: c'è solo il forecast di tutte le station." : g.stato === "manca" ? "Rotte non ancora scaricate: non è zero." : g.senza ? `Solo le DS con il giorno scaricato: mancano ${g.senza.join(", ")}.` : undefined }))} />
              {rf.grafico.some((g) => g.senza) && <p className="mt-1 text-xs text-warn">Giorni con qualche DS ancora da scaricare (colonne più basse del vero): {rf.grafico.filter((g) => g.senza).map((g) => `${giorno(g.data)} senza ${g.senza!.join(", ")}`).join(" · ")}.</p>}
            </div>
            <details id="giorni" className="mt-2 rounded-control border border-line">
              <summary className="cursor-pointer px-3 py-2 font-semibold">Giorno per giorno</summary>
              <div className="overflow-x-auto p-2">
                <h3 className="mb-1 font-semibold">Tutte le station, tipo per tipo<Guida cosa="Per ogni giorno confrontato le rotte di tutte le station contro il forecast dello stesso giorno, divise in next day, same day e SWA/Micro." da="Gli stessi dati della tabella per station: Harmony dove c'è, altrimenti il giro; forecast dai file PROF." come="Ogni riga somma le DS che in quel giorno hanno le rotte scaricate. La riga Totale è uguale al totale della tabella per station." perche="Per vedere in quale giorno Amazon ha dato più o meno rotte del previsto." /></h3>
                {tabellaGiorni(rf.totale, oggiDi(rf.oggi))}
                <h3 className="mb-1 mt-4 font-semibold">Station per station, tutti i tipi insieme<Guida cosa="Per ogni giorno e DS le rotte contro il forecast (tutti i tipi insieme) e la differenza in percentuale." da="Gli stessi dati della tabella per station." come="Rotte / forecast del giorno; sotto, la differenza in % sul forecast. «—» = giorno della DS non ancora scaricato: non è zero." perche="Per trovare la station e il giorno che spiegano la differenza della settimana. Il dettaglio per tipo di ogni DS è nell'Excel." /></h3>
                <table className="table-base text-sm">
                  <thead><tr>
                    <ThSpiegato cosa="Giorno confrontato.">Giorno</ThSpiegato>
                    {rf.stazioni.map((x) => <ThSpiegato key={x.stazione} cosa={`Rotte di ${x.stazione} contro il forecast del giorno.`} come="Rotte / forecast, e sotto la differenza in % sul forecast." da="Harmony o giro; file PROF">{x.stazione}</ThSpiegato>)}
                    <ThSpiegato cosa="Somma delle DS che hanno il giorno scaricato." come="Rotte / forecast, e sotto la differenza in %.">Totale</ThSpiegato>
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
                <h3 className="mb-1 mt-4 font-semibold">Una station alla volta, tipo per tipo<Guida cosa="Per ogni station i suoi giorni confrontati, con next day, same day e SWA/Micro contro il forecast dello stesso giorno." da="Gli stessi dati della tabella per station: Harmony dove c'è, altrimenti il giro; forecast dai file PROF." come="Una riga per giorno chiuso con le rotte scaricate. La riga Totale di ogni station è la sua riga nella tabella per station." perche="Per vedere, dentro una station, in quale giorno e su quale tipo di rotta Amazon ha dato più o meno del previsto." /></h3>
                {rf.stazioni.filter((x) => x.dettaglio.length > 0).map((x) => (
                  <details key={x.stazione} id={`giorni-${x.stazione}`} className="mb-2 rounded-control border border-line" open={rf.stazioni.length === 1}>
                    <summary className="cursor-pointer px-3 py-2"><b>{x.stazione}</b> <span className="tabular-nums">{x.tutte.rotte} rotte contro {x.tutte.forecast} di forecast</span> <span className={`tabular-nums ${colore(x.tutte.differenzaPct)}`}>{segno(x.tutte.differenza)} ({pct(x.tutte.differenzaPct)})</span>{x.mancanti.length > 0 && <span className="text-xs text-warn"> · non ancora scaricati: {x.mancanti.map(giorno).join(", ")}</span>}</summary>
                    <div className="overflow-x-auto p-2">{tabellaGiorni(x, oggiDi(rf.oggi, x.stazione))}</div>
                  </details>
                ))}
              </div>
            </details>
          </>
        ) : <p className="text-sm text-ink-muted">{rf.totale.mancanti.length ? "Le rotte di questa settimana non sono ancora scaricate: fate il giro." : <>Nessun forecast per questa settimana: caricalo in <Link className="underline" href="/fatture-amazon/forecast">Rotte previste</Link>.</>}</p>}
        {rf.oggi && (
          <p className="mt-3 text-sm"><b>Oggi, {giorno(rf.oggi.data)}</b> <span className="text-ink-muted">(giro delle {quando(rf.ultimoLive!).slice(-5)}, provvisorio, fuori dal totale)</span>: {(() => {
            const senza = rf.oggi.perStazione.reduce((t, x) => t + (x.daAssegnare ?? 0), 0), r = rf.oggi.perStazione.reduce((t, x) => t + x.rotte.next + x.rotte.same + x.rotte.mfn, 0), f = rf.oggi.perStazione.reduce((t, x) => t + x.forecast.next + x.forecast.same + x.forecast.mfn, 0);
            return <>{r.toLocaleString("it-IT")} rotte in programma contro {f.toLocaleString("it-IT")} di forecast. {CATEGORIE.map((c) => `${NOMI_CATEGORIA[c]} ${rf.oggi!.perStazione.reduce((t, x) => t + x.rotte[c], 0)}/${rf.oggi!.perStazione.reduce((t, x) => t + x.forecast[c], 0)}`).join(" · ")}.{senza > 0 ? ` ${senza === 1 ? "Una non ha" : `${senza} non hanno`} ancora l'autista sul portale: ${senza === 1 ? "è contata perché è in programma e non è" : "sono contate perché sono in programma e non sono"} ancora ${senza === 1 ? "partita" : "partite"}.` : ""}</>;
          })()}</p>
        )}
        {!rf.oggi && <p className="mt-3 text-xs text-ink-muted">Le rotte di oggi arrivano con il giro delle {orario}.</p>}
      </section>

      {peak && (
        <Esplodi id="incentivi" titolo="Premi di Natale (incentivi Peak) di questa settimana" aperto={!!peak.kpi.righeDaContestare}
          riassunto={<>{livelliOra.length ? `Vicine a un cambio di livello: ${livelliOra.map((l) => l.chiave).join(", ")}` : "Nessuna DS vicina a un cambio di livello"}{peak.kpi.righeDaContestare ? <span className="text-danger"> · {peak.kpi.daContestare.toLocaleString("it-IT")} € da contestare</span> : null}</>}>
          <div className="text-sm">
          <p className="mb-2 text-ink-muted">Dove poche rotte in più o in meno cambiano il livello.<Guida
            cosa="Dove la settimana in corso è a poche rotte da un cambio di livello del P2, e cosa resta da contestare."
            da="La pagina Premi di Natale da Amazon: rotte di fatture, Harmony e giro fino a ieri, forecast per i giorni dopo."
            come="Livello = media di rotte al giorno sopra la baseline, arrotondata; il valore è circa incrementali × prezzo del livello nuovo − P2 di oggi (CR 100%)."
            perche="Accettare o rifiutare rotte extra, o coprire un buco, in queste DS vale migliaia di euro." /></p>
          {livelliOra.length ? (
            <ul className="list-disc pl-5">{livelliOra.map((l) => (
              <li key={l.chiave}><b>{l.chiave}</b>, livello {l.livello}: {l.su !== null && l.su <= 10 ? <>con <b>{l.su}</b> rotte in più sale al {l.livello + 1} (circa {l.valoreSu !== null ? `+${l.valoreSu.toLocaleString("it-IT")} €` : "—"})</> : null}{l.su !== null && l.su <= 10 && l.giu !== null && l.giu <= 10 ? "; " : null}{l.giu !== null && l.giu <= 10 ? <span className="text-warn">perdendo <b>{l.giu}</b> rotte scende al {l.livello - 1} (circa {l.valoreGiu !== null ? `${l.valoreGiu.toLocaleString("it-IT")} €` : "—"})</span> : null}</li>
            ))}</ul>
          ) : <p className="text-ink-muted">Nessuna DS a meno di 10 rotte da un cambio di livello questa settimana.</p>}
          <p className="mt-2">{peak.kpi.righeDaContestare ? <span className="text-danger">{peak.kpi.daContestare.toLocaleString("it-IT")} € da contestare{peak.kpi.primaScadenza ? ` entro il ${peak.kpi.primaScadenza.split("-").reverse().join("/")}` : ""}. </span> : null}<Link className="underline" href="/incentivi-peak">Apri Premi di Natale da Amazon</Link></p>
          </div>
        </Esplodi>
      )}

      <Esplodi id="harmony" titolo="Rotte e km pagati (Harmony)" aperto={hg.modo !== "attivo"}
        riassunto={<>{harUltimo ? <>Ultimo giorno {gg(harUltimo.data)}: {harUltimo.rotte.toLocaleString("it-IT")} rotte e {harUltimo.km.toLocaleString("it-IT")} km pagati in {harUltimo.station} station</> : "Nessun dato salvato ancora"}{riprovaHar.length > 0 && <span className="text-danger"> · {riprovaHar.length} {riprovaHar.length === 1 ? "lettura da riprovare" : "letture da riprovare"}</span>}</>}>
        <p className="mb-2 text-sm text-ink-muted">Quello che Amazon paga, il giorno dopo.<Guida
          cosa="Le rotte che Amazon paga e i km che rimborsa, per DS e giorno, il giorno dopo invece che a fine settimana con la fattura."
          da="Lo ZIP dell'«Esportazione settimanale» di Harmony (portale Amazon Logistics → DSP portal), uno per station: lo scarica il giro del portale, per ultimo; si può ancora caricare a mano qui sotto."
          come="Una rotta per percorso; con due driver conta una e i pacchi si sommano. Se Amazon ha due versioni della stessa rotta vale quella non esclusa; una rotta solo «esclusa» (le SWA chieste e non ancora confermate) si conta come pagata ed è provvisoria. Km pagati = Indennità Distanza Totale. Ricaricando una settimana, ogni giorno si sostituisce tutto, mai con un file estratto prima."
          perche="Per vedere subito rotte e km pagati, accorgersi delle SWA che mancano e avere i km per rotta prima della fattura." /></p>
        <div className="mb-3 rounded-control border border-line p-3 text-sm">
          <p className="mb-2 flex flex-wrap items-center gap-2">
            <b>Dal giro del portale:</b>
            {hg.modo === "attivo" ? <span className="badge-ok">salvataggio acceso</span> : hg.modo === "prova" ? <span className="badge-neutral">in prova: legge e mostra, non salva</span> : <span className="badge-danger">spento</span>}
            <span className="text-ink-muted">{hg.ultima ? `ultima lettura ${quando(hg.ultima)}` : "nessuna lettura ancora: arriva con il prossimo giro fatto con il preferito nuovo"}</span>
            <Guida
              cosa="Come arriva Harmony: il giro del portale scarica da solo lo ZIP dell'«Esportazione settimanale» di ogni station, lo stesso del pulsante di Harmony."
              da="Harmony, con la sessione di chi fa il giro. Lo ZIP si legge nella finestra del giro: al sito arrivano solo rotte, km e pacchi, mai i nomi dei driver."
              come="A ogni giro: la settimana in corso (da lunedì) e le settimane prima, fino a 4, finché non sono chiuse (un file estratto da martedì in poi e nessuna rotta provvisoria). Prima di salvare il sito controlla che station e settimana siano quelle chieste; un giorno si sostituisce solo con un file estratto dopo. In prova non salva: mette i numeri qui sotto, accanto a quelli che ci sono già."
              perche="Così le rotte e i km pagati arrivano ogni giorno senza scaricare e trascinare 7 ZIP. La prova serve a vedere i numeri prima di fidarsi." />
          </p>
          {hg.modo === "prova" && hg.prova.length > 0 && (
            <details className="mb-2" open>
              <summary className="cursor-pointer font-semibold">Prova: {hg.prova.length} giorni letti dal giro, {provaOk.length} a posto{provaNo.length ? <span className="text-danger">, {provaNo.length} da guardare</span> : ""}</summary>
              <div className="overflow-x-auto pt-2">
                <table className="table-base text-sm">
                  <thead><tr>
                    <ThSpiegato cosa="Station e giorno letti dal giro." da="ZIP di Harmony scaricato dal giro">Giorno</ThSpiegato>
                    <ThSpiegato cosa="Rotte pagate e km pagati letti dal giro." come="Stesse regole del caricamento a mano: una rotta per percorso, SWA comprese.">Letto dal giro</ThSpiegato>
                    <ThSpiegato cosa="I km delle rotte confermate sono uguali al riepilogo di Amazon (Weekly Report)?" come="Sì = uguali entro mezzo km. Se manca il riepilogo: —.">Km uguali al riepilogo Amazon</ThSpiegato>
                    <ThSpiegato cosa="Quello che c'è già nel sito per lo stesso giorno, se lo ZIP è stato caricato a mano." come="Per il confronto: carica a mano lo ZIP di una station qui sotto e guarda se i numeri sono uguali.">Nel sito ora</ThSpiegato>
                    <ThSpiegato cosa="A posto = km uguali al riepilogo e, se il giorno è già nel sito, stessi numeri.">Esito</ThSpiegato>
                  </tr></thead>
                  <tbody>{hg.prova.map((g) => (
                    <tr key={`${g.stazione}${g.data}`}>
                      <td>{g.stazione} {giorno(g.data)}</td>
                      <td className="tabular-nums">{g.rotte.toLocaleString("it-IT")} rotte · {g.km.toLocaleString("it-IT")} km{g.rotteSwa ? <span className="text-ink-muted"> ({g.rotteSwa} SWA)</span> : null}{g.provvisorie ? <span className="text-warn"> · {g.provvisorie} provvisorie</span> : null}</td>
                      <td>{g.kmTornano === null ? "—" : g.kmTornano ? <span className="text-ok">sì</span> : <span className="text-danger">no ({g.kmControllo?.toLocaleString("it-IT")} km nel riepilogo)</span>}</td>
                      <td className="tabular-nums">{g.sito ? `${g.sito.rotte.toLocaleString("it-IT")} rotte · ${g.sito.km.toLocaleString("it-IT")} km` : <span className="text-ink-muted">non c&apos;è (mai caricato)</span>}</td>
                      <td>{provaOk.includes(g) ? <span className="text-ok">a posto</span> : <span className="text-danger">da guardare</span>}</td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
            </details>
          )}
          {hg.modo === "prova" && <p className="mb-2 text-ink-muted">Quando i numeri della prova tornano, il super admin accende il salvataggio: da quel giro in poi le tabelle qui sotto si riempiono da sole.</p>}
          {hg.avvisi.length > 0 && <ul className="mb-2 list-disc pl-5 text-xs text-warn">{hg.avvisi.map((a) => <li key={a}>{a}</li>)}</ul>}
          {riprovaHar.length > 0 && <p className="mb-2 text-xs text-danger">Letture non riuscite (si riprovano al prossimo giro): {riprovaHar.slice(0, 8).map((e) => `${e.stazione} settimana dal ${gg(e.periodo)}: ${e.errore ?? ""}${e.tentativi > 1 ? ` (${e.tentativi} volte)` : ""}`).join(" · ")}{riprovaHar.length > 8 ? ` · e altre ${riprovaHar.length - 8}` : ""}</p>}
          {vecchieHar.length > 0 && <p className="mb-2 text-xs text-ink-muted">Letture non riuscite che il giro non rifà più (la settimana è già in fattura o già letta, oppure era una prova): {vecchieHar.slice(0, 8).map((e) => `${e.stazione} settimana dal ${gg(e.settimana)}: ${e.errore}${e.volte > 1 ? ` (${e.volte} volte)` : ""}`).join(" · ")}{vecchieHar.length > 8 ? ` · e altre ${vecchieHar.length - 8}` : ""}</p>}
          {user.superAdmin && <HarmonyModo modo={hg.modo} pronto={hg.prova.length > 0 && provaNo.length === 0} />}
        </div>
        {har.giorni.length === 0 ? <p className="mb-3 text-sm text-ink-muted">Nessun dato salvato ancora{hg.modo === "prova" ? ": Harmony è in prova" : ""}.</p> : (() => {
          const st = [...new Set(har.giorni.map((g) => g.stazione))].sort();
          const giorni = [...new Set(har.giorni.map((g) => g.data))].sort().reverse();
          const cella = (d: string, s: string) => har.giorni.find((g) => g.data === d && g.stazione === s);
          const ultimi = har.giorni.filter((g) => g.data === giorni[0]);
          return (
            <>
              <p className="mb-2 text-sm">Ultimo giorno: <b>{gg(giorni[0])}</b>, <b>{ultimi.reduce((t, g) => t + g.rotte, 0).toLocaleString("it-IT")}</b> rotte e <b>{ultimi.reduce((t, g) => t + g.km, 0).toLocaleString("it-IT")}</b> km pagati in {ultimi.length} station ({ultimi.map((g) => g.stazione).join(", ")}).
                {har.ultimo && <span className="text-ink-muted"> Ultimo file caricato il {quando(har.ultimo.caricatoIl)} ({har.ultimo.stazione}).</span>}</p>
              <details className="mb-3 rounded-control border border-line" open>
                <summary className="cursor-pointer px-3 py-2 font-semibold">Giorno per giorno, ultime 5 settimane</summary>
                <div className="overflow-x-auto p-2">
                  <table className="table-base text-sm">
                    <thead><tr>
                      <ThSpiegato cosa="Giorno del servizio." da="Harmony">Giorno</ThSpiegato>
                      {st.map((s) => <ThSpiegato key={s} cosa={`Rotte pagate e km pagati di ${s}.`} come="Rotte · km; tra parentesi le SWA (MFN Pickup). Provvisorie = SWA solo «escluse», contate come pagate in attesa di Amazon. Δ = differenza di km con il file caricato prima." da="ZIP settimanale di Harmony">{s}</ThSpiegato>)}
                    </tr></thead>
                    <tbody>{giorni.map((d) => (
                      <tr key={d}>
                        <td>{gg(d)}</td>
                        {st.map((s) => { const g = cella(d, s); return (
                          <td key={s} className="tabular-nums">{!g ? <span className="text-ink-muted">manca</span> : <>
                            {g.rotte.toLocaleString("it-IT")} · {g.km.toLocaleString("it-IT")} km{g.rotteSwa ? <span className="text-ink-muted"> ({g.rotteSwa} SWA)</span> : null}
                            {g.provvisorie > 0 && <span className="block text-xs text-warn">{g.provvisorie} provvisorie</span>}
                            {g.daVerificare > 0 && <span className="block text-xs text-ink-muted">di cui {g.daVerificare} {g.daVerificare === 1 ? "esclusa" : "escluse"}, contate come pagate</span>}
                            {g.annullateAmzl != null && g.annullateAmzl > 0 && <span className="block text-xs text-ink-muted">+ {g.annullateAmzl} {g.annullateAmzl === 1 ? "annullata" : "annullate"} tardi da Amazon</span>}
                            {g.swaMancanti.length > 0 && <span className="block text-xs text-warn" title="Numeri che mancano nella sequenza SWAIN del giorno: di solito SWA chieste ad Amazon e non ancora entrate. È un indizio, non una prova.">mancano {g.swaMancanti.join(", ")}</span>}
                            {g.kmPrima !== null && g.kmPrima !== g.km && <span className="block text-xs text-ink-muted">Δ {g.km > g.kmPrima ? "+" : ""}{(g.km - g.kmPrima).toLocaleString("it-IT")} km dal file prima</span>}
                          </>}</td>
                        ); })}
                      </tr>
                    ))}</tbody>
                  </table>
                  <p className="mt-2 text-xs text-ink-muted">«manca» = giorno della DS non ancora caricato (non vuol dire zero). «Annullate tardi da Amazon» = rotte che Amazon ha tolto in ritardo (colonna «Annullamento AMZL in ritardo» di Harmony): in fattura sono la voce «AMZL Late Cancel», pagata a parte, e non sono contate tra le rotte. La testata di Harmony non conta le rotte escluse: per un giorno con SWA provvisorie i suoi km sono più bassi di questi.</p>
                </div>
              </details>
            </>
          );
        })()}
        <details className="rounded-control border border-line" open={hg.modo !== "attivo"}>
          <summary className="cursor-pointer px-3 py-2 font-semibold">Caricare lo ZIP a mano{hg.modo === "attivo" ? " (di riserva: ora lo fa il giro)" : ""}</summary>
          <div className="p-3"><HarmonyZip /></div>
        </details>
      </Esplodi>

      <Esplodi titolo="Cosa c'è nel sito" riassunto={riassuntoDati({ pacchi: gg(dati.stazione.a), rotte: gg(dati.rotte.a), fatturate: gg(ultimoFatturato(fatturato)) })}>
        <p className="mb-2 text-sm text-ink-muted">Per ogni dato del portale, da quando a quando è salvato e quali pagine lo usano.<Guida
          cosa="Per ogni dato del portale Amazon: da quando a quando è salvato nel sito e quali pagine lo usano."
          da="Le tabelle riempite dal giro del portale (e dal file dell'estrattore del 9/12): le stesse che leggono il costo per pacco, le presenze, le fatture e il confronto con il forecast."
          come="Dal e Al = primo e ultimo giorno (o settimana Amazon) salvato; righe = quante righe ci sono. Per le fatture: l'ultima del registro e fino a che giorno copre."
          perche="Per vedere in un colpo d'occhio se manca qualcosa, senza aprire le pagine una per una." /></p>
        <div className="overflow-x-auto">
          <table className="table-base text-sm">
            <thead><tr>
              <ThSpiegato cosa="Il tipo di dato del portale." da="logistics.amazon.it, con il giro">Dato</ThSpiegato>
              <ThSpiegato cosa="Primo giorno o settimana salvato (per le fatture: l'ultima fattura del registro)." come="Il più vecchio nella tabella del sito.">Dal</ThSpiegato>
              <ThSpiegato cosa="Ultimo giorno o settimana salvato (per le fatture: fine del periodo dell'ultima fattura)." come="Il più recente nella tabella del sito.">Al</ThSpiegato>
              <ThSpiegato cosa="Quante righe ci sono nel sito." come="Conteggio delle righe della tabella.">Righe</ThSpiegato>
              <ThSpiegato cosa="Le pagine che usano questo dato: il clic porta al recap." da="i collegamenti del sito">Dove si usa</ThSpiegato>
            </tr></thead>
            <tbody>{tipi.map((t) => (
              <tr key={t.nome}>
                <td>{t.nome}<Guida cosa={t.nome} da="il giro del portale Amazon" come={t.guida} perche="Per sapere fino a quando arriva il dato." /></td>
                <td>{t.da}</td><td>{t.a}</td><td>{t.righe ? t.righe.toLocaleString("it-IT") : "—"}</td>
                <td className="space-x-2">{t.usi.filter(Boolean).map((u, i) => typeof u === "string" ? <span key={i} className="text-ink-muted">{u}</span> : u)}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      </Esplodi>

      <Esplodi titolo="I recap" riassunto={`${recap.length} pagine che usano questi dati, già calcolati`}>
        <p className="mb-2 text-sm text-ink-muted">Le pagine che puoi aprire tu.<Guida
          cosa="Le pagine del sito che mostrano i dati del portale Amazon, già calcolati."
          da="I dati di questa pagina, letti dalle stesse tabelle."
          come="Si vedono solo le pagine che puoi aprire."
          perche="Un solo posto da cui partire per tutto quello che riguarda Amazon." /></p>
        <ul className="grid gap-2 text-sm sm:grid-cols-2 lg:grid-cols-3">
          {recap.map((r) => <li key={r.href}><Link className="block rounded-control border border-line px-3 py-2 hover:bg-surface-2" href={r.href}><b>{r.label}</b><span className="block text-xs text-ink-muted">{r.descr}</span></Link></li>)}
        </ul>
      </Esplodi>

      <Esplodi id="scadenze" titolo="Dati in scadenza e letture non riuscite" riassunto={riassuntoScadenze(inScadenza, errori.length, riprova.length)} aperto={inScadenza > 0}>
        <div className="text-sm">
        <p className="mb-2 text-ink-muted">Le letture ancora da fare le riprova da solo il prossimo giro.<Guida
          cosa="I dati che il portale cancellerà nei prossimi 14 giorni e che il sito non ha ancora, e le ultime letture andate in errore."
          da="Il registro dei giri (cosa è stato scaricato, per fonte, station e giorno)."
          come="Per ogni fonte: periodi che escono dalla finestra del portale entro 14 giorni e non sono nel registro. Il giro li scarica per primi."
          perche="Se una riga resta qui, quei dati si perdono: basta fare il giro." /></p>
        {scad.length === 0 ? <p className="text-ok">Nessun dato in scadenza.</p> : (
          <ul className="list-disc pl-5">{[...new Set(scad.map((x) => x.fonte))].map((f) => {
            const st = scad.filter((x) => x.fonte === f);
            const primo = st.map((x) => x.periodi[0]).sort()[0];
            return <li key={f}><b>{NOMI[f] ?? f}</b>: {st.length} station ({st.map((x) => x.stazione).join(", ")}), {st.reduce((t, x) => t + x.periodi.length, 0)} periodi, il più vecchio {gg(primo)}</li>;
          })}</ul>
        )}
        {errori.length > 0 && (
          <div className="overflow-x-auto">
          {errori.length > 15 && <p className="mt-3 text-xs text-ink-muted">Le ultime 15 di {fallite.length >= 400 ? `oltre ${errori.length}` : errori.length}.</p>}
          <table className="table-base mt-3 text-xs">
            <thead><tr><ThSpiegato cosa="Il dato del portale.">Fonte</ThSpiegato><ThSpiegato cosa="La station del portale.">Station</ThSpiegato><ThSpiegato cosa="Giorno o settimana Amazon.">Periodo</ThSpiegato><ThSpiegato cosa="Errori di fila sullo stesso periodo.">Volte</ThSpiegato><ThSpiegato cosa="Cosa ha risposto il portale.">Errore</ThSpiegato></tr></thead>
            <tbody>{errori.slice(0, 15).map((e) => <tr key={`${e.fonte}|${e.stazione}|${e.periodo}`}><td>{NOMI[e.fonte] ?? e.fonte}</td><td>{e.stazione}</td><td>{e.periodo}</td><td className={e.tentativi >= 3 ? "font-semibold text-danger" : ""}>{e.tentativi}</td><td className="text-ink-muted">{e.errore}</td></tr>)}</tbody>
          </table>
          </div>
        )}
        </div>
      </Esplodi>

      {user.superAdmin && (
        <Esplodi titolo="Se il giro non basta" riassunto="Il giro di recupero su file e il file del vecchio estrattore: servono di rado">
          <div className="flex flex-col gap-3 text-sm">
            <p className="text-ink-muted">Lo ZIP di Harmony, se serve, si carica a mano in <a className="underline" href="#harmony">Rotte e km pagati</a>.</p>
            <Esplodi dentro id="recupero" titolo="Giro di recupero su file (per mettersi in pari)">
              <p className="text-ink-muted">Una volta sola, per scaricare tutto quello che manca al sito.<Guida
                  cosa="Un giro grande, una volta sola, che legge dal portale tutto quello che manca al sito e lo scarica in un file invece di salvarlo."
                  da="Il portale logistics.amazon.it con la tua sessione, come il giro di ogni giorno."
                  come="Fino a 3.000 letture, una ogni 1,5 secondi (circa un'ora). Il file si controlla prima, poi si carica qui sotto: il sito lo salva con lo stesso codice del giro."
                  perche="Per recuperare in una volta l'arretrato (qualità e pacchi per driver dell'ultimo anno) e controllarlo prima di salvarlo; poi si torna ai giri normali." /></p>
              <ol className="my-2 list-decimal pl-5">
                <li>Trascina il preferito qui sotto nella barra dei preferiti (o scarica la pagina HTML e trascinalo da lì).</li>
                <li>Entra in logistics.amazon.it, premi «FleetDSP – Recupero (file)» e tieni aperte le due finestre per circa un&apos;ora.</li>
                <li>Alla fine si scarica il file <code>recupero_portale_….json.gz</code>: mandalo per il controllo.</li>
                <li>Dopo il controllo, caricalo qui sotto.</li>
              </ol>
              <Segnalibro modo="file" />
              <div className="mt-3"><FileRecupero /></div>
            </Esplodi>
            <Esplodi dentro id="file" titolo="Hai ancora un file del vecchio «Estrattore FleetDSP»?">
              <p className="my-2 text-ink-muted">Non serve più: il giro scarica gli stessi dati da solo. Un file già scaricato (<code>amazon_portale_….json</code>) si può ancora caricare qui; aggiunge e aggiorna, non cancella mai niente.</p>
              <FileEstrattore />
            </Esplodi>
          </div>
        </Esplodi>
      )}
    </div>
  );
}
