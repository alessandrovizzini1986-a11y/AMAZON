import Link from "next/link";
import { Guida } from "@/components/Guida";
import { ColonneAffiancate, LineeSerie, VediNumeri } from "@/components/panoramica/Grafici";
import { COLORI } from "@/components/panoramica/colori";
import { Riquadro } from "@/components/panoramica/Pezzi";
import { storicoRotte } from "@/lib/portale-sync/previsioneRotte";
import { DS_FATTURATO } from "@/domain/fatture/fatturato";
import { numeroSettimana } from "@/domain/forecast/settimane";
import { guardaAvanti, METODI, prevedi, provaStorico, serieGiorni, serieSettimane, type Previsione } from "@/domain/forecast/previsioneRotte";
import { ThSpiegato } from "@/components/ThSpiegato";

// Rotte vere contro forecast e previsione (titolare 17/12/2026): ultime 3 settimane giorno per giorno oppure tutto l'anno
// settimana per settimana, per tutte le station o una sola; in testa la chiusura della settimana in corso e la settimana dopo.
// Nessun conto qui: storico in `storicoRotte`, regole in `src/domain/forecast/previsioneRotte.ts`.

const num = (x: number | null | undefined) => (x == null ? "—" : Math.round(x).toLocaleString("it-IT"));
const pct = (x: number | null) => (x === null ? "" : `${x > 0 ? "+" : ""}${x.toLocaleString("it-IT", { maximumFractionDigits: 1 })}%`);
const GG = ["dom", "lun", "mar", "mer", "gio", "ven", "sab"];
const giorno = (d: string) => `${GG[new Date(`${d}T12:00:00Z`).getUTCDay()]} ${d.slice(8, 10)}/${d.slice(5, 7)}`;
const sett = (dom: string) => `W${String(numeroSettimana(dom)).padStart(2, "0")}`;
/** Pulsanti piccoli a pillola: sul telefono i comandi non devono spingere giù il grafico. */
const chip = (acceso: boolean) => `inline-flex h-8 shrink-0 items-center whitespace-nowrap rounded-full border px-3 text-xs font-semibold transition-colors ${acceso ? "border-brand bg-brand text-white" : "border-[#d5dbe3] bg-surface-raised text-ink hover:border-brand hover:text-brand"}`;
const PREVISIONE = "#9cc4f2"; // lo stesso blu delle rotte, più chiaro: è una stima, non un dato
const FONTE = "Rotte vere: fatture Amazon, poi Harmony, poi il giro del portale (una sola fonte per giorno e station). Forecast: i file PROF caricati in Forecast.";

function Scheda({ titolo, p, sotto }: { titolo: string; p: Previsione; sotto: React.ReactNode }) {
  const s = p.settimana, scarto = s.totale !== null && s.forecast ? ((s.totale - s.forecast) / s.forecast) * 100 : null;
  return (
    <div className="rounded-control border border-line p-3">
      <div className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{titolo}</div>
      <div className="mt-1 text-2xl font-bold tabular-nums">{s.totale === null ? "—" : <>≈ {num(s.totale)} <span className="text-sm font-normal text-ink-muted">rotte</span></>}</div>
      {s.da !== null && s.a !== null && <div className="text-sm tabular-nums">tra {num(s.da)} e {num(s.a)} <span className="text-xs text-ink-muted">(8 volte su 10, nelle settimane provate)</span></div>}
      <div className="mt-1 text-sm text-ink-muted">{sotto} Forecast di Amazon: <b className="tabular-nums text-ink">{num(s.forecast)}</b>{scarto !== null && Math.abs(scarto) >= 0.05 ? <> ({pct(scarto)} la mia stima)</> : null}.</div>
      {s.senzaForecast.length > 0 && <div className="mt-1 text-xs text-warn">Manca il forecast di {s.senzaForecast.join(", ")} per qualche giorno: quei giorni restano fuori, non sono zero.</div>}
    </div>
  );
}

/** «Guarda avanti»: per la settimana in corso e le prossime, tre risposte in fila e quanto mi aspetto. */
function Avanti({ st, scelte, chi, chiusura, dopo }: { st: { giorni: Parameters<typeof guardaAvanti>[0]; oggi: string }; scelte: string[]; chi: string; chiusura: Previsione; dopo: Previsione }) {
  const { settimane, andamento } = guardaAvanti(st.giorni, st.oggi, scelte, chiusura.settimana, dopo.settimana, 10, 6);
  const prova = provaStorico(st.giorni, st.oggi, scelte), oggiI = settimane.findIndex((x) => x.da === "in corso" || x.attese !== null);
  const future = settimane.slice(oggiI < 0 ? 0 : oggiI), prossime = future.slice(1, 5);
  const somma = (k: "forecast" | "annoFaRotte" | "annoFaForecast" | "attese") => (prossime.length && prossime.every((x) => x[k] !== null) ? prossime.reduce((t, x) => t + x[k]!, 0) : null);
  const crescita = andamento.fattore === null ? null : (andamento.fattore - 1) * 100;
  const conForecast = future.filter((x) => x.forecastCompleto).at(-1);
  const linea = settimane.map((x, i) => (x.attese !== null ? x.attese : i === oggiI - 1 ? x.rotte : null));
  const risposta = (domanda: string, valore: number | null, vuoto: string) => <div className="rounded-control border border-line p-3"><div className="text-xs text-ink-muted">{domanda}</div><div className="mt-0.5 text-xl font-bold tabular-nums">{valore === null ? <span className="text-sm font-normal text-ink-muted">{vuoto}</span> : num(valore)}</div></div>;
  return (
    <>
      <p className="mb-2 text-sm">Le prossime 4 settimane{prossime.length ? <> (da {sett(prossime[0].domenica)} a {sett(prossime.at(-1)!.domenica)})</> : null}, per <b>{chi}</b>:</p>
      <div className="mb-3 grid grid-cols-2 gap-2 lg:grid-cols-4">
        {risposta("Quanto ho di forecast?", somma("forecast"), "il forecast non le copre ancora tutte")}
        {risposta("Quanto ho fatto un anno fa?", somma("annoFaRotte"), "manca qualche settimana di un anno fa")}
        {risposta("Quanto avevo di forecast un anno fa?", somma("annoFaForecast"), "non c'è: i forecast nel sito partono da gennaio 2026")}
        {risposta("Quanto mi aspetto di fare?", somma("attese"), "non ho abbastanza dati")}
      </div>
      <LineeSerie descrizione={`Forecast, rotte vere, un anno fa e quanto mi aspetto, settimana per settimana, ${chi}`} stimaDa={oggiI >= 0 ? oggiI : null}
        periodi={settimane.map((x, i) => ({ chiave: x.domenica, etichetta: i % 2 === 0 ? sett(x.domenica) : "", stretta: i % 4 === 0 ? sett(x.domenica) : "", nome: `${sett(x.domenica)}, dal ${giorno(x.domenica)}`, nota: x.da === "storico" ? "Stima dallo storico: un anno fa × andamento di quest'anno." : x.da === "forecast" ? "Dal forecast di Amazon." : x.da === "in corso" ? "Settimana in corso: fatte + previste." : undefined }))}
        serie={[{ nome: "Forecast di Amazon", colore: "#8a95a5", valori: settimane.map((x) => x.forecast) }, { nome: "Rotte vere", colore: COLORI.blu, valori: settimane.map((x) => x.rotte) }, { nome: "Quanto mi aspetto", colore: COLORI.blu, valori: linea, tratteggio: true }, { nome: "Un anno fa", colore: COLORI.arancio, valori: settimane.map((x) => x.annoFaRotte) }]} />
      {/* sul telefono resta una griglia (titoli corti): a schede sarebbero undici riquadri da scorrere */}
      <div className="mt-3 overflow-x-auto"><table data-tabella="larga" className="table-base text-xs sm:text-sm max-sm:[&_td]:px-1.5 max-sm:[&_th]:px-1.5 max-sm:[&_th]:whitespace-normal max-sm:[&_th]:align-bottom max-sm:[&_th]:text-[11px] max-sm:[&_th]:normal-case max-sm:[&_th]:tracking-normal max-sm:[&_th>span]:flex-wrap max-sm:[&_th>span]:whitespace-normal max-sm:[&_th.text-right>span]:justify-end">
        <thead><tr>
          <ThSpiegato cosa="Settimana Amazon, da domenica a sabato." da="calendario"><span className="sm:hidden">Sett.</span><span className="hidden sm:inline">Settimana</span></ThSpiegato>
          <ThSpiegato className="text-right" cosa="Le rotte che Amazon prevede per quella settimana, nell'ultimo forecast caricato. «non c'è ancora» = il forecast non arriva fin lì; * = la copre solo in parte." da="file PROF caricati in Forecast">Forecast<span className="hidden sm:inline"> di Amazon</span></ThSpiegato>
          <ThSpiegato className="text-right" cosa="Le rotte fatte nella stessa settimana di un anno fa." come="52 settimane prima, così i giorni della settimana coincidono. Rotte fatturate, contate come in Fatturato." da="fatture Amazon">Un anno fa<span className="hidden sm:inline">: fatte</span></ThSpiegato>
          <ThSpiegato className="text-right" cosa="Il forecast che Amazon aveva dato per quella settimana di un anno fa, com'era la settimana prima." da="file PROF caricati in Forecast (da gennaio 2026)"><span className="sm:hidden">Forecast un anno fa</span><span className="hidden sm:inline">Un anno fa: forecast</span></ThSpiegato>
          <ThSpiegato className="text-right" cosa="Quante rotte mi aspetto. Con il forecast: il forecast, corretto come per la settimana prossima. Senza forecast: le rotte di un anno fa per l'andamento di quest'anno." come="Sotto ogni numero c'è scritto da dove viene." da="forecast, fatture e Harmony"><span className="hidden sm:inline">Quanto </span><span className="sm:hidden">Mi</span><span className="hidden sm:inline">mi</span> aspetto</ThSpiegato>
        </tr></thead>
        <tbody>
          {future.map((x) => (
            <tr key={x.domenica}>
              <td className="whitespace-nowrap">{sett(x.domenica)} <span className="block text-[11px] text-ink-muted sm:inline sm:text-xs"><span className="hidden sm:inline">dal </span>{giorno(x.domenica)}</span></td>
              <td className="text-right tabular-nums">{x.forecast === null ? <span className="text-[11px] text-ink-muted sm:text-xs">non c&apos;è ancora</span> : <>{num(x.forecast)}{x.forecastCompleto ? "" : " *"}</>}</td>
              <td className="text-right tabular-nums">{num(x.annoFaRotte)}</td>
              <td className="text-right tabular-nums">{num(x.annoFaForecast)}</td>
              <td className="text-right tabular-nums"><b>{num(x.attese)}</b>{x.da && <span className="block text-[11px] text-ink-muted sm:text-xs">{x.da === "in corso" ? "fatte + previste" : x.da === "forecast" ? "dal forecast" : "dallo storico"}</span>}</td>
            </tr>
          ))}
        </tbody>
      </table></div>
      <p className="mt-2 text-xs text-ink-muted">
        {conForecast ? <>Il forecast di Amazon copre fino alla settimana {sett(conForecast.domenica)}. </> : <>Non c&apos;è ancora un forecast per le prossime settimane. </>}
        Dopo, «quanto mi aspetto» è una stima dallo storico: le rotte di un anno fa per l&apos;andamento di quest&apos;anno
        {crescita !== null ? <> (<b>{pct(crescita)}</b> nelle ultime {andamento.settimane} settimane, a parità di station)</> : <> (che ora non si riesce a calcolare)</>}.
        {prova.errore !== null && <> Rifatta sulle ultime {prova.settimane} settimane con un mese di anticipo, questa stima ha sbagliato in media del <b>{prova.errore.toLocaleString("it-IT", { maximumFractionDigits: 1 })}%</b>.</>}
        {" "}«—» vuol dire che il dato non c&apos;è, non che è zero. * = il forecast copre solo una parte della settimana.
      </p>
    </>
  );
}

export async function RottePrevisione({ vista, ds, tipo }: { vista?: string; ds?: string; /** «barre»; senza, le linee */ tipo?: string }) {
  // se lo storico non si riesce a leggere il riquadro lo dice e il resto della pagina resta in piedi
  const st = await storicoRotte().catch(() => null);
  if (!st) return <Riquadro id="rotte-previsione" domanda="Quante rotte sto facendo rispetto al forecast, e quante ne farò?" risposta="In questo momento non riesco a leggere le rotte e il forecast: riprova tra poco."><span /></Riquadro>;
  const una = ds && (DS_FATTURATO as readonly string[]).includes(ds) ? ds : null, scelte = una ? [una] : [...DS_FATTURATO];
  const ytd = vista === "ytd", avanti = vista === "avanti", barre = tipo === "barre" && !avanti;
  const vistaOra = avanti ? "avanti" : ytd ? "ytd" : "3s";
  const chiusura = prevedi(st.giorni, st.oggi, "chiusura", scelte, DS_FATTURATO), dopo = prevedi(st.giorni, st.oggi, "dopo", scelte, DS_FATTURATO);
  const giorni = serieGiorni(st.giorni, st.oggi, scelte, chiusura.giorni), settimane = serieSettimane(st.giorni, st.oggi, scelte, chiusura.settimana, dopo.settimana);
  const link = (v: string, d: string | null, t = barre) => `/panoramica?rv=${v}${d ? `&rds=${d}` : ""}${t ? "&rt=barre" : ""}#rotte-previsione`;
  const nomeMetodo = (p: Previsione) => (p.metodo ? METODI.find((m) => m.id === p.metodo)!.nome : "il forecast di Amazon così com'è (non ci sono ancora abbastanza settimane per provare un metodo)");
  const chi = una ?? "tutte le station";
  const serie = [{ nome: "Forecast", colore: COLORI.grigio }, { nome: "Rotte vere", colore: COLORI.blu }, { nome: "Previsione", colore: PREVISIONE }];
  // linee: la previsione è la stessa linea blu delle rotte vere, tratteggiata, e parte dall'ultimo punto vero; un dato
  // provvisorio (oggi, o la settimana in corso a metà) non si disegna come rotte vere: sembrerebbe un crollo
  const punti = ytd
    ? settimane.map((x, i) => ({ chiave: x.domenica, etichetta: i % 4 === 0 ? sett(x.domenica) : "", stretta: i % 8 === 0 ? sett(x.domenica) : "", nome: `${sett(x.domenica)}, dal ${giorno(x.domenica)}`, forecast: x.forecast, rotte: x.previsione !== null ? null : x.rotte, previsione: x.previsione, nota: x.previsione !== null ? (x.rotte ? `Previsione del sito. Fatte finora: ${num(x.rotte)}.` : "Previsione del sito: non è un dato.") : !x.completa && x.rotte !== null ? "Qualche giorno senza rotte: si confrontano solo i giorni che le hanno." : undefined }))
    : giorni.map((g, i) => ({ chiave: g.data, etichetta: i % 7 === 0 ? `${g.data.slice(8, 10)}/${g.data.slice(5, 7)}` : g.data.slice(8, 10), stretta: i % 7 === 0 ? `${g.data.slice(8, 10)}/${g.data.slice(5, 7)}` : "", nome: giorno(g.data), forecast: g.forecast, rotte: g.provvisorio ? null : g.rotte, previsione: g.previsione, nota: g.provvisorio ? `Oggi: ${num(g.rotte)} rotte già assegnate, provvisorie.` : g.senza.length ? `Solo le station con le rotte: mancano ${g.senza.join(", ")}.` : g.previsione !== null ? "Previsione del sito: non è un dato." : undefined }));
  const primaStima = punti.findIndex((x) => x.previsione !== null);
  const previsioneLinea = punti.map((x, i) => (x.previsione !== null ? x.previsione : i === primaStima - 1 ? x.rotte : null));
  const breve = (p: Previsione) => (p.affidabilita ? <>affidabilità <b>{p.affidabilita}</b> (errore medio {p.errore!.toLocaleString("it-IT", { maximumFractionDigits: 1 })}%{una ? ` su ${una}` : ""})</> : <>non ancora provata</>);
  const affidabilita = (p: Previsione) => (p.affidabilita ? <>ha sbagliato in media del <b>{p.errore!.toLocaleString("it-IT", { maximumFractionDigits: 1 })}%</b> sul totale della settimana {una ? <>di <b>{una}</b></> : "di tutte le station"}, in {p.settimaneProvate} settimane provate: affidabilità <b>{p.affidabilita}</b></> : <>non ancora provato</>);
  const err = (x: number | null) => (x === null ? "—" : `${x.toLocaleString("it-IT", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`);

  return (
    <Riquadro id="rotte-previsione" domanda="Quante rotte sto facendo rispetto al forecast, e quante ne farò?"
      risposta={avanti ? <>Le prossime settimane, per <b>{chi}</b>: quanto c&apos;è di forecast, quanto hai fatto un anno fa, quanto avevi di forecast un anno fa e quanto mi aspetto. Le rotte vere arrivano fino al {st.rotteFinoAl ? giorno(st.rotteFinoAl) : "—"}.</> : <>Rotte vere contro il forecast di Amazon, per <b>{chi}</b>, e la mia previsione di come chiude questa settimana e di quanto farai la prossima. Le rotte vere arrivano fino al {st.rotteFinoAl ? giorno(st.rotteFinoAl) : "—"}.</>}
      guida={<Guida cosa="Il forecast di Amazon, le rotte fatte davvero e la previsione del sito per la settimana in corso e per la prossima." da={FONTE} come="La previsione parte dal forecast di Amazon e lo corregge con quanto, nello storico, il forecast è diventato rotte vere. Il metodo è quello che ha sbagliato meno rifacendo la previsione su ogni settimana passata con il forecast com'era allora. La fascia «tra… e…» è dove sono cadute 8 settimane su 10." perche="Per organizzare persone e furgoni sul numero che farai davvero, non su quello promesso." />}
      approfondisci={[{ href: "/portale-amazon#rotte-forecast", testo: "Rotte contro forecast, giorno per giorno" }, { href: "/fatture-amazon/forecast", testo: "Forecast" }]}>
      <div className="mb-3 flex flex-col gap-2 print:hidden">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <div className="flex gap-1" role="group" aria-label="Periodo">
            <Link href={link("3s", una)} className={chip(!ytd && !avanti)}>Ultime 3 settimane</Link>
            <Link href={link("ytd", una)} className={chip(ytd)}>Da inizio anno</Link>
            <Link href={link("avanti", una)} className={chip(avanti)}>Guarda avanti</Link>
          </div>
          {!avanti && <div className="flex gap-1" role="group" aria-label="Tipo di grafico">
            <Link href={link(vistaOra, una, false)} className={chip(!barre)}>Linee</Link>
            <Link href={link(vistaOra, una, true)} className={chip(barre)}>Barre</Link>
          </div>}
        </div>
        {/* sul telefono le station stanno su una riga sola che scorre di lato: il grafico resta in alto */}
        <div className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1 sm:flex-wrap sm:overflow-visible" role="group" aria-label="Station">
          <Link href={link(vistaOra, null)} className={chip(!una)}>Tutte</Link>
          {DS_FATTURATO.map((d) => <Link key={d} href={link(vistaOra, d)} className={chip(una === d)}>{d}</Link>)}
        </div>
      </div>

      {!avanti && <div className="mb-3 grid gap-3 md:grid-cols-2">
        <Scheda titolo={`Questa settimana (${sett(chiusura.settimana.domenica)}) chiude a`} p={chiusura} sotto={<>Fatte finora <b className="tabular-nums text-ink">{num(chiusura.settimana.fatte)}</b>, previste nei giorni che mancano <b className="tabular-nums text-ink">{num(chiusura.settimana.previste)}</b>.</>} />
        <Scheda titolo={`La settimana prossima (${sett(dopo.settimana.domenica)}, dal ${giorno(dopo.settimana.domenica)})`} p={dopo} sotto={<>Tutta da fare.</>} />
      </div>}

      {avanti ? <Avanti st={st} scelte={scelte} chi={chi} chiusura={chiusura} dopo={dopo} /> : (<>
      {!barre ? (
        <div>{/* le linee stanno tutte nello schermo anche sul telefono: niente scorrimento di lato */}<div>
          <LineeSerie descrizione={`Forecast, rotte vere e previsione ${ytd ? "per settimana da inizio anno" : "giorno per giorno nelle ultime 3 settimane"}, ${chi}`} stimaDa={primaStima >= 0 ? primaStima : null} periodi={punti}
            serie={[{ nome: "Forecast di Amazon", colore: "#8a95a5", valori: punti.map((x) => x.forecast) }, { nome: "Rotte vere", colore: COLORI.blu, valori: punti.map((x) => x.rotte) }, { nome: "Previsione", colore: COLORI.blu, valori: previsioneLinea, tratteggio: true }]} />
        </div></div>
      ) : (<>
      {/* tante colonne: sul telefono il grafico scorre da solo dentro il riquadro, la pagina no */}
      <div className="overflow-x-auto"><div style={{ minWidth: (ytd ? settimane.length : giorni.length) * (ytd ? 24 : 16) }}>
      {ytd ? (
        <ColonneAffiancate descrizione={`Forecast, rotte vere e previsione per settimana da inizio anno, ${chi}`} serie={serie} etichetteValori={false}
          periodi={settimane.map((s, i) => ({ chiave: s.domenica, etichetta: i % 4 === 0 || i === settimane.length - 1 ? sett(s.domenica) : "", nome: `${sett(s.domenica)}, dal ${giorno(s.domenica)}`, valori: [s.forecast, s.rotte, s.previsione], nota: s.previsione !== null ? "Previsione del sito: non è un dato." : !s.completa && s.rotte !== null ? "Settimana con qualche giorno senza rotte: si confrontano solo i giorni che le hanno." : undefined }))} />
      ) : (
        <ColonneAffiancate descrizione={`Forecast, rotte vere e previsione giorno per giorno nelle ultime 3 settimane, ${chi}`} serie={serie} etichetteValori={false}
          periodi={giorni.map((g) => ({ chiave: g.data, etichetta: g.data.slice(8, 10), nome: giorno(g.data), valori: [g.forecast, g.rotte, g.previsione], nota: g.provvisorio ? "Oggi: rotte già assegnate, provvisorie." : g.senza.length ? `Solo le station con le rotte: mancano ${g.senza.join(", ")}.` : g.previsione !== null ? "Previsione del sito: non è un dato." : undefined }))} />
      )}
      </div></div>
      </>)}
      {ytd
        ? <VediNumeri colonne={["Settimana", "Forecast", "Rotte vere", "Differenza", "Previsione"]} righe={[...settimane].reverse().map((s) => [`${sett(s.domenica)} (dal ${giorno(s.domenica)})${s.completa || s.previsione !== null ? "" : " *"}`, num(s.forecast), num(s.rotte), s.forecast !== null && s.rotte !== null && s.previsione === null ? `${num(s.rotte - s.forecast)} (${pct(s.forecast ? ((s.rotte - s.forecast) / s.forecast) * 100 : null)})` : "—", num(s.previsione)])} nota="* = settimana con qualche giorno senza rotte: forecast e rotte sono degli stessi giorni e station. Nella settimana in corso «Rotte vere» sono quelle fatte finora." />
        : <VediNumeri colonne={["Giorno", "Forecast", "Rotte vere", "Differenza", "Previsione"]} righe={giorni.map((g) => [`${giorno(g.data)}${g.provvisorio ? " (provvisorio)" : ""}`, num(g.forecast), num(g.rotte), g.forecast !== null && g.rotte !== null && !g.provvisorio ? `${num(g.rotte - g.forecast)} (${pct(g.forecast ? ((g.rotte - g.forecast) / g.forecast) * 100 : null)})` : "—", num(g.previsione)])} nota="Nei giorni chiusi forecast e rotte sono delle stesse station (quelle con le rotte scaricate)." />}

      </>)}
      <div className="mt-3 text-sm">
        <p><b>Quanto fidarsi.</b> Chiusura della settimana: {breve(chiusura)}. Settimana prossima: {breve(dopo)}.</p>
        <details className="mt-2">
          <summary className="cursor-pointer select-none text-xs font-semibold text-brand hover:underline">Come lo calcolo e i metodi provati</summary>
          <p className="mt-2">Chiusura della settimana: {nomeMetodo(chiusura)}; {affidabilita(chiusura)}. Settimana prossima: {nomeMetodo(dopo)}; {affidabilita(dopo)}.</p>
          <p className="mt-2 text-xs text-ink-muted">Ogni metodo ha rifatto la previsione di ogni settimana passata con il forecast com&apos;era allora (per la settimana prossima: quello della settimana prima). Errore = scarto medio tra previsto e vero sul totale della settimana, di tutte le station. Vince il più basso; a meno di un decimo di punto di distanza vince il più semplice.</p>
          <div className="mt-2 overflow-x-auto"><table className="table-base text-sm">
            <thead><tr><th scope="col">Metodo</th><th scope="col" className="text-right">Chiusura della settimana</th><th scope="col" className="text-right">Settimana prossima</th></tr></thead>
            <tbody>{METODI.map((m) => { const a = chiusura.esiti.find((e) => e.metodo === m.id), b = dopo.esiti.find((e) => e.metodo === m.id); const e = (x: typeof a) => (x?.errore == null ? "—" : `${x.errore.toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}% (${x.settimane} sett.)`);
              return <tr key={m.id}><td>{m.nome}{m.id === chiusura.metodo || m.id === dopo.metodo ? <span className="badge-ok ml-1">scelto</span> : null}</td><td className={`text-right tabular-nums ${m.id === chiusura.metodo ? "font-semibold" : ""}`}>{e(a)}</td><td className={`text-right tabular-nums ${m.id === dopo.metodo ? "font-semibold" : ""}`}>{e(b)}</td></tr>; })}</tbody>
          </table></div>
          <h3 className="mt-4 font-semibold">Errore station per station</h3>
          <p className="mt-1 text-xs text-ink-muted">L&apos;errore medio del metodo scelto, per ogni station da sola. È più alto che sul totale perché, sommando le station, gli scarti in parte si compensano: una fa un po&apos; più del previsto, un&apos;altra un po&apos; meno.</p>
          <div className="mt-2 overflow-x-auto"><table className="table-base text-sm">
            <thead><tr><th scope="col">Station</th><th scope="col" className="text-right">Chiusura della settimana</th><th scope="col" className="text-right">Settimana prossima</th></tr></thead>
            <tbody>{chiusura.erroriDs.map((c) => { const d = dopo.erroriDs.find((x) => x.ds === c.ds); return <tr key={c.ds} className={una === c.ds ? "font-semibold" : ""}><td><Link className="text-brand hover:underline" href={link(vistaOra, c.ds)}>{c.ds}</Link></td><td className="text-right tabular-nums">{err(c.errore)}</td><td className="text-right tabular-nums">{err(d?.errore ?? null)}</td></tr>; })}</tbody>
            <tfoot><tr className="font-semibold"><td>Tutte insieme</td><td className="text-right tabular-nums">{err(chiusura.erroreTotale)}</td><td className="text-right tabular-nums">{err(dopo.erroreTotale)}</td></tr></tfoot>
          </table></div>
          <p className="mt-2 text-xs text-ink-muted">La previsione non manda avvisi e non cambia altri numeri del sito. Le feste senza rotte nel forecast (per esempio Natale) contano zero.</p>
        </details>
      </div>
    </Riquadro>
  );
}
