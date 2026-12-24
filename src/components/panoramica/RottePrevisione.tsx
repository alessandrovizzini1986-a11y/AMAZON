import Link from "next/link";
import { Guida } from "@/components/Guida";
import { ColonneAffiancate, LineeSerie, VediNumeri } from "@/components/panoramica/Grafici";
import { COLORI } from "@/components/panoramica/colori";
import { Riquadro } from "@/components/panoramica/Pezzi";
import { storicoRotte } from "@/lib/portale-sync/previsioneRotte";
import { DS_FATTURATO } from "@/domain/fatture/fatturato";
import { numeroSettimana } from "@/domain/forecast/settimane";
import { guardaAvanti, guardaAvantiTipi, METODI, NOME_TIPO, prevedi, prevediTipi, provaStorico, provaStoricoTipi, serieGiorni, serieSettimane, storicoDiTipo, storicoMassime, TIPI_ROTTA, versoErrore, type GiornoStorico, type MetodoId, type Previsione, type PrevisioneTipi, type SettimanaAvanti, type TipoRotta } from "@/domain/forecast/previsioneRotte";
import { ThSpiegato } from "@/components/ThSpiegato";

// Rotte vere contro forecast e previsione (titolare 17/12/2026): ultime 3 settimane giorno per giorno oppure tutto l'anno
// settimana per settimana, per tutte le station o una sola; in testa la chiusura della settimana in corso e la settimana dopo.
// Tutte le rotte oppure un tipo solo (next day, SWA/Micro, same day): ogni tipo ha il suo forecast e la sua previsione, il totale è la somma.
// Nessun conto qui: storico in `storicoRotte`, regole in `src/domain/forecast/previsioneRotte.ts`.

const num = (x: number | null | undefined) => (x == null ? "—" : Math.round(x).toLocaleString("it-IT"));
const pct = (x: number | null) => (x === null ? "" : `${x > 0 ? "+" : ""}${x.toLocaleString("it-IT", { maximumFractionDigits: 1 })}%`);
const GG = ["dom", "lun", "mar", "mer", "gio", "ven", "sab"];
const giorno = (d: string) => `${GG[new Date(`${d}T12:00:00Z`).getUTCDay()]} ${d.slice(8, 10)}/${d.slice(5, 7)}`;
const sett = (dom: string) => `W${String(numeroSettimana(dom)).padStart(2, "0")}`;
/** Pulsanti piccoli a pillola: sul telefono i comandi non devono spingere giù il grafico. */
const chip = (acceso: boolean) => `inline-flex h-8 shrink-0 items-center whitespace-nowrap rounded-full border px-3 text-xs font-semibold transition-colors ${acceso ? "border-brand bg-brand text-white" : "border-[#d5dbe3] bg-surface-raised text-ink hover:border-brand hover:text-brand"}`;
const PREVISIONE = "#9cc4f2"; // lo stesso blu delle rotte, più chiaro: è una stima, non un dato
const METODO_BREVE: Record<MetodoId, string> = { puro: "forecast così com'è", ds4: "corretto, ultime 4 settimane", ds8: "corretto, ultime 8 settimane", giorno8: "corretto per giorno, 8 settimane", misto4: "corretto, media con tutte le station", ds26: "corretto, ultime 26 settimane", giorno26: "corretto per giorno, 26 settimane", meta8: "corretto a metà, 8 settimane" };
const FONTE = "Rotte effettive (quelle fatte davvero): fatture Amazon, poi Harmony, poi il giro del portale (una sola fonte per giorno e station). Forecast: i file PROF caricati in Rotte previste.";

function Scheda({ titolo, p, perTipi, sotto, unita = "rotte" }: { titolo: string; p: Previsione; /** con tutti i tipi: la tabellina tipo per tipo */ perTipi?: PrevisioneTipi; sotto: React.ReactNode; unita?: string }) {
  const s = p.settimana, scarto = s.totale !== null && s.forecast ? ((s.totale - s.forecast) / s.forecast) * 100 : null;
  return (
    <div className="rounded-control border border-line p-3">
      <div className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{titolo}</div>
      <div className="mt-1 text-2xl font-bold tabular-nums">{s.totale === null ? "—" : <>≈ {num(s.totale)} <span className="text-sm font-normal text-ink-muted">{unita}</span></>}</div>
      {s.da !== null && s.a !== null && <div className="text-sm tabular-nums">tra {num(s.da)} e {num(s.a)} <span className="text-xs text-ink-muted">(8 volte su 10, nelle settimane provate)</span></div>}
      <div className="mt-1 text-sm text-ink-muted">{sotto} Forecast di Amazon: <b className="tabular-nums text-ink">{num(s.forecast)}</b>{scarto !== null && Math.abs(scarto) >= 0.05 ? <> ({pct(scarto)} la mia stima)</> : null}.</div>
      {perTipi && perTipi.tipi.length > 1 && s.totale !== null && (
        <div className="mt-2 grid grid-cols-[1fr_auto_auto] gap-x-4 gap-y-0.5 border-t border-line pt-2 text-sm tabular-nums" role="table" aria-label="Tipo per tipo">
          <div className="text-xs text-ink-muted" role="columnheader">Tipo di rotta</div><div className="text-right text-xs text-ink-muted" role="columnheader">Mi aspetto</div><div className="text-right text-xs text-ink-muted" role="columnheader">Forecast</div>
          {perTipi.tipi.map((t) => { const x = perTipi.perTipo[t].settimana; return [<div key={t}>{NOME_TIPO[t]}</div>, <div key={`${t}a`} className="text-right font-semibold">{num(x.totale)}</div>, <div key={`${t}f`} className="text-right text-ink-muted">{num(x.forecast)}</div>]; })}
          <div className="border-t border-line pt-0.5 font-semibold">Totale</div><div className="border-t border-line pt-0.5 text-right font-bold">{num(s.totale)}</div><div className="border-t border-line pt-0.5 text-right font-semibold text-ink-muted">{num(s.forecast)}</div>
        </div>
      )}
      {perTipi && perTipi.tipiSenza.length > 0 && <div className="mt-1 text-xs text-warn">Amazon non ha ancora dato il forecast di {perTipi.tipiSenza.map((t) => NOME_TIPO[t]).join(", ")} per questa settimana: resta fuori, non è zero.</div>}
      {s.senzaForecast.length > 0 && <div className="mt-1 text-xs text-warn">Manca il forecast di {s.senzaForecast.join(", ")} per qualche giorno: quei giorni restano fuori, non sono zero.</div>}
    </div>
  );
}

type RigaAvanti = SettimanaAvanti & { diversi: TipoRotta[]; perTipo?: Record<TipoRotta, SettimanaAvanti> };
type DatiAvanti = { righe: RigaAvanti[]; /** andamento di quest'anno sull'anno scorso: uno per tipo, oppure uno solo */ crescite: { nome: string | null; valore: number | null }[];
  prova: { errore: number | null; settimane: number };
  /** le stesse settimane per tutte le station insieme e station per station (dalla settimana in corso) */
  tutte: RigaAvanti[]; perDs: { ds: string; righe: RigaAvanti[] }[] };

/**
 * I conti di «Guarda avanti» per le station scelte, per tutte insieme e per ognuna. `massime` = lo storico delle rotte massime
 * (una riga per settimana): stesse funzioni, ma la misura è il giorno più pieno e non la somma della settimana.
 */
function datiAvanti(st: { giorni: GiornoStorico[]; oggi: string }, scelte: string[], tipi: readonly TipoRotta[], massime: GiornoStorico[] | null): DatiAvanti {
  const cresce = (f: number | null) => (f === null ? null : (f - 1) * 100);
  const per = (ds: readonly string[], indietro: number) => {
    if (massime) {
      const c = prevedi(massime, st.oggi, "chiusura", ds, DS_FATTURATO), d = prevedi(massime, st.oggi, "dopo", ds, DS_FATTURATO);
      const a = guardaAvanti(massime, st.oggi, ds, c.settimana, d.settimana, 10, indietro);
      return { righe: a.settimane.map((x): RigaAvanti => ({ ...x, diversi: [] })), crescite: [{ nome: null, valore: cresce(a.andamento.fattore) }] };
    }
    const c = prevediTipi(st.giorni, st.oggi, "chiusura", ds, DS_FATTURATO, tipi), d = prevediTipi(st.giorni, st.oggi, "dopo", ds, DS_FATTURATO, tipi);
    const a = guardaAvantiTipi(st.giorni, st.oggi, ds, c, d, 10, indietro, tipi);
    return { righe: a.settimane as RigaAvanti[], crescite: tipi.map((t) => ({ nome: tipi.length > 1 ? NOME_TIPO[t] : null, valore: cresce(a.andamenti[t].fattore) })) };
  };
  const mio = per(scelte, 6);
  return { ...mio, prova: massime ? provaStorico(massime, st.oggi, scelte) : provaStoricoTipi(st.giorni, st.oggi, scelte, tipi),
    tutte: per(DS_FATTURATO, 0).righe, perDs: DS_FATTURATO.map((ds) => ({ ds, righe: per([ds], 0).righe })) };
}

/** «Guarda avanti»: forecast, un anno fa e quanto mi aspetto, settimana per settimana e station per station. */
function Avanti({ dati, chi, tipi, massima, una, linkDs, furgoni }: { dati: DatiAvanti; chi: React.ReactNode; tipi: readonly TipoRotta[]; massima: boolean; una: string | null; linkDs: (ds: string | null) => string; /** i furgoni che possono uscire oggi, per station (quelli del Cruscotto): solo nella rotta massima */ furgoni?: Record<string, number> | null }) {
  const { righe: settimane, crescite, prova } = dati;
  const oggiI = settimane.findIndex((x) => x.da === "in corso" || x.attese !== null);
  const future = settimane.slice(oggiI < 0 ? 0 : oggiI), prossime = future.slice(1, 5);
  type Campo = "forecast" | "annoFaRotte" | "annoFaForecast" | "attese";
  // le rotte della settimana si sommano; della rotta massima conta la settimana più alta
  const unisci = (xs: number[]) => (massima ? Math.max(...xs) : xs.reduce((t, x) => t + x, 0));
  const somma = (k: Campo) => (prossime.length && prossime.every((x) => x[k] !== null) ? unisci(prossime.map((x) => x[k]!)) : null);
  // lo stesso numero tipo per tipo; * = non c'è per tutte le settimane (si somma quello che c'è)
  const diCui = (k: Campo) => (!massima && tipi.length > 1 && somma(k) !== null ? tipi.map((t) => { const con = prossime.filter((x) => x.perTipo?.[t][k] != null); return `${NOME_TIPO[t]} ${con.length ? num(con.reduce((n, x) => n + x.perTipo![t][k]!, 0)) : "—"}${con.length && con.length < prossime.length ? "*" : ""}`; }).join(" · ") : null);
  const parziale = (["forecast", "annoFaRotte", "annoFaForecast", "attese"] as const).some((k) => diCui(k)?.includes("*"));
  const mfnDaStorico = future.some((x) => x.diversi.length > 0);
  const conForecast = future.filter((x) => x.forecastCompleto).at(-1);
  const linea = settimane.map((x, i) => (x.attese !== null ? x.attese : i === oggiI - 1 ? x.rotte : null));
  const risposta = (domanda: string, k: Campo, vuoto: string) => { const valore = somma(k), sotto = diCui(k); return <div className="rounded-control border border-line p-3"><div className="text-xs text-ink-muted">{domanda}</div><div className="mt-0.5 text-xl font-bold tabular-nums">{valore === null ? <span className="text-sm font-normal text-ink-muted">{vuoto}</span> : num(valore)}</div>{sotto && <div className="mt-1 text-[11px] leading-snug text-ink-muted tabular-nums">{sotto}</div>}</div>; };
  const daDove = (x: RigaAvanti) => (x.da === "in corso" ? (massima ? "dal forecast" : "effettive + previste") : x.da === "forecast" ? "dal forecast" : "stima da un anno fa");
  // riga dei totali della tabella per settimana: le rotte si sommano (* = somma di quelle che ci sono), della massima conta la più alta
  const totale = (k: Campo) => { const con = future.filter((x) => x[k] !== null); return con.length ? `${num(unisci(con.map((x) => x[k]!)))}${con.length < future.length ? " *" : ""}` : "—"; };
  // station per station: le prime sei settimane; il totale è quello di tutte le station insieme
  const colonne = dati.tutte.slice(0, 6);
  const sommaDs = (i: number) => dati.perDs.reduce((t, d) => t + (d.righe[i]?.attese ?? 0), 0);
  const scarto = colonne.some((x, i) => x.attese !== null && sommaDs(i) !== x.attese);
  const misura = massima ? "rotta massima" : "rotte";
  // furgoni che ho contro la rotta massima: il confronto ha senso solo con tutti i tipi di rotta insieme
  const conFurgoni = massima && !!furgoni, confronta = conFurgoni && tipi.length > 1;
  const totFurgoni = conFurgoni ? dati.perDs.reduce((t, d) => t + (furgoni![d.ds] ?? 0), 0) : null;
  const nascosta = (i: number) => (i >= (conFurgoni ? 4 : 5) ? "max-sm:hidden" : ""); // sul telefono una settimana in meno, per far posto ai furgoni
  const manca = (ds: string | null, v: number | null | undefined) => { const f = ds ? furgoni?.[ds] : totFurgoni; return confronta && v != null && f != null && v > f; };
  return (
    <>
      <p className="mb-2 text-sm">Le prossime 4 settimane{prossime.length ? <> (da {sett(prossime[0].domenica)} a {sett(prossime.at(-1)!.domenica)})</> : null}, per {chi}{massima ? <>: <b>la settimana più alta</b></> : null}:</p>
      <div className="mb-3 grid grid-cols-2 gap-2 lg:grid-cols-4">
        {risposta(massima ? "Rotta massima del forecast" : "Quanto ho di forecast?", "forecast", "il forecast non le copre ancora tutte")}
        {risposta(massima ? "Rotta massima effettiva di un anno fa" : "Rotte effettive di un anno fa", "annoFaRotte", "manca qualche settimana di un anno fa")}
        {risposta(massima ? "Rotta massima del forecast di un anno fa" : "Quanto avevo di forecast un anno fa?", "annoFaForecast", "non c'è: i forecast nel sito partono da gennaio 2026")}
        {risposta(massima ? "Quanti furgoni mi aspetto che servano?" : "Quanto mi aspetto di fare?", "attese", "non ho abbastanza dati")}
      </div>
      {parziale && <p className="-mt-1 mb-3 text-xs text-ink-muted">* Amazon non l&apos;ha dato per tutte e quattro le settimane: è la somma di quelle che ci sono.</p>}
      <LineeSerie descrizione={`Forecast, ${massima ? "rotta massima effettiva" : "rotte effettive"}, un anno fa e quanto mi aspetto, settimana per settimana`} stimaDa={oggiI >= 0 ? oggiI : null}
        periodi={settimane.map((x, i) => ({ chiave: x.domenica, etichetta: i % 2 === 0 ? sett(x.domenica) : "", stretta: i % 4 === 0 ? sett(x.domenica) : "", nome: `${sett(x.domenica)}, dal ${giorno(x.domenica)}`, nota: x.da === "storico" ? "Stima da un anno fa: le effettive di un anno fa, corrette con l'andamento di quest'anno. Il forecast non c'è ancora." : x.da === "forecast" ? "Dal forecast di Amazon." : x.da === "in corso" ? (massima ? "Settimana in corso: dal forecast." : "Settimana in corso: effettive fino a ieri + previste.") : undefined }))}
        serie={[{ nome: massima ? "Massima del forecast" : "Forecast di Amazon", colore: "#8a95a5", valori: settimane.map((x) => x.forecast) }, { nome: massima ? "Massima effettiva" : "Rotte effettive", colore: COLORI.blu, valori: settimane.map((x) => x.rotte) }, { nome: "Quanto mi aspetto", colore: COLORI.blu, valori: linea, tratteggio: true }, { nome: "Un anno fa", colore: COLORI.arancio, valori: settimane.map((x) => x.annoFaRotte) }]} />
      {/* sul telefono resta una griglia (titoli corti): a schede sarebbero undici riquadri da scorrere */}
      <div className="mt-3 overflow-x-auto"><table data-tabella="larga" className="table-base text-xs sm:text-sm max-sm:[&_td]:px-1.5 max-sm:[&_th]:px-1.5 max-sm:[&_th]:whitespace-normal max-sm:[&_th]:align-bottom max-sm:[&_th]:text-[11px] max-sm:[&_th]:normal-case max-sm:[&_th]:tracking-normal max-sm:[&_th>span]:flex-wrap max-sm:[&_th>span]:whitespace-normal max-sm:[&_th.text-right>span]:justify-end">
        <thead><tr>
          <ThSpiegato cosa="Settimana Amazon, da domenica a sabato." da="calendario"><span className="sm:hidden">Sett.</span><span className="hidden sm:inline">Settimana</span></ThSpiegato>
          <ThSpiegato className="text-right" cosa={massima ? "La rotta massima della settimana secondo l'ultimo forecast caricato: il giorno con più rotte che occupano un furgone. «non c'è ancora» = il forecast non copre tutta la settimana." : "Le rotte che Amazon prevede per quella settimana, nell'ultimo forecast caricato. «non c'è ancora» = il forecast non arriva fin lì; * = la copre solo in parte."} come={massima ? "Per ogni station il giorno più alto di: next day (senza cargo bike) + SWA/Micro + il giro same day più grande. Per più station si sommano le massime di ognuna. È la regola del Cruscotto." : undefined} da="file PROF del forecast caricati in Rotte previste"><span>Forecast<span className="hidden sm:inline"> di Amazon</span></span></ThSpiegato>
          <ThSpiegato className="text-right" cosa={massima ? "La rotta massima effettiva della stessa settimana di un anno fa: quella che abbiamo fatto davvero." : "Le rotte effettive della stessa settimana di un anno fa: quelle che abbiamo fatto davvero."} come={massima ? "52 settimane prima. Dalle fatture, con la stessa regola del forecast." : "52 settimane prima, così i giorni della settimana coincidono. Rotte fatturate, contate come in Fatturato."} da="fatture Amazon"><span>Un anno fa<span className="hidden sm:inline">{massima ? ": effettiva" : ": effettive"}</span></span></ThSpiegato>
          <ThSpiegato className="text-right" cosa={massima ? "La rotta massima del forecast che Amazon aveva dato per quella settimana di un anno fa, com'era la settimana prima." : "Il forecast che Amazon aveva dato per quella settimana di un anno fa, com'era la settimana prima."} da="file PROF del forecast caricati in Rotte previste (da gennaio 2026)"><span className="sm:hidden">Forecast un anno fa</span><span className="hidden sm:inline">Un anno fa: forecast</span></ThSpiegato>
          <ThSpiegato className="text-right" cosa={massima ? "La rotta massima che mi aspetto: quanti furgoni servono nel giorno più pieno. Con il forecast: quella del forecast, corretta se nelle prove la correzione sbaglia meno. Senza forecast: stima da un anno fa, cioè la massima effettiva di un anno fa corretta con l'andamento di quest'anno." : "Quante rotte mi aspetto. Con il forecast: il forecast, corretto come per la settimana prossima. Senza forecast: stima da un anno fa, cioè le rotte effettive di un anno fa corrette con l'andamento di quest'anno."} come="Sotto ogni numero c'è scritto da dove viene." da={massima ? "forecast e fatture" : "forecast, fatture e Harmony"}><span><span className="sm:hidden">Mi aspetto</span><span className="hidden sm:inline">Quanto mi aspetto</span></span></ThSpiegato>
        </tr></thead>
        <tbody>
          {future.map((x) => (
            <tr key={x.domenica}>
              <td className="whitespace-nowrap">{sett(x.domenica)} <span className="block text-[11px] text-ink-muted sm:inline sm:text-xs"><span className="hidden sm:inline">dal </span>{giorno(x.domenica)}</span></td>
              <td className="text-right tabular-nums">{x.forecast === null ? <span className="text-[11px] text-ink-muted sm:text-xs">non c&apos;è ancora</span> : <>{num(x.forecast)}{x.forecastCompleto ? "" : " *"}</>}</td>
              <td className="text-right tabular-nums">{num(x.annoFaRotte)}</td>
              <td className="text-right tabular-nums">{num(x.annoFaForecast)}</td>
              <td className="text-right tabular-nums"><b>{num(x.attese)}</b>{x.da && <span className="block text-[11px] text-ink-muted sm:text-xs">{daDove(x)}{x.diversi.length > 0 && " †"}</span>}</td>
            </tr>
          ))}
        </tbody>
        <tfoot><tr className="font-semibold">
          <td>{massima ? "La più alta" : "Totale"}<span className="block text-[11px] font-normal text-ink-muted sm:text-xs">{future.length} settimane</span></td>
          <td className="text-right tabular-nums">{totale("forecast")}</td><td className="text-right tabular-nums">{totale("annoFaRotte")}</td><td className="text-right tabular-nums">{totale("annoFaForecast")}</td><td className="text-right tabular-nums">{totale("attese")}</td>
        </tr></tfoot>
      </table></div>
      <p className="mt-2 text-xs text-ink-muted">
        {conForecast ? <>Il forecast di Amazon copre fino alla settimana {sett(conForecast.domenica)}. </> : <>Non c&apos;è ancora un forecast per le prossime settimane. </>}
        Dopo il forecast non c&apos;è ancora, e «quanto mi aspetto» è una <b>stima da un anno fa</b>: prendo {massima ? "la rotta massima effettiva" : "le rotte effettive"} della stessa settimana di un anno fa e {massima ? "la" : "le"} correggo con l&apos;andamento di quest&apos;anno, cioè di quanto stiamo facendo più (o meno) dell&apos;anno scorso{!massima && tipi.length > 1 ? ", tipo per tipo" : ""}
        {" "}({crescite.map((c, i) => <span key={i}>{i > 0 && ", "}{c.nome && `${c.nome} `}<b>{c.valore === null ? "non calcolabile" : pct(c.valore)}</b></span>)}; ultime 8 settimane contro le stesse di un anno fa, a parità di station).
        {mfnDaStorico && <> † = {tipi.length > 1 ? "nel totale " : ""}lo SWA/Micro è in parte una stima da un anno fa: Amazon dà i ritiri solo per le prime settimane, e nella colonna del forecast non c&apos;è.</>}
        {prova.errore !== null && <> Rifatta sulle ultime {prova.settimane} settimane con un mese di anticipo, questa stima ha sbagliato in media del <b>{prova.errore.toLocaleString("it-IT", { maximumFractionDigits: 1 })}%</b>.</>}
        {" "}«—» vuol dire che il dato non c&apos;è, non che è zero. * = {massima ? "manca qualche settimana" : "il forecast copre solo una parte, o manca qualche settimana"}.
      </p>

      <h3 className="mt-5 font-semibold">Station per station: {massima ? "la rotta massima che mi aspetto (i furgoni che servono)" : "le rotte che mi aspetto"}</h3>
      <p className="mt-1 text-xs text-ink-muted">{massima ? "Per ogni station il giorno più pieno della settimana. Il totale è la somma delle massime: ogni station ha i suoi furgoni." : "Le rotte di tutta la settimana, station per station."}{conFurgoni ? (confronta ? " «Furgoni che ho» sono quelli che possono uscire oggi; in rosso e con ▲ le settimane in cui la rotta massima li supera." : " «Furgoni che ho» sono quelli che possono uscire oggi; il confronto in rosso c'è solo con tutti i tipi di rotta insieme.") : ""} In corsivo le settimane dove il forecast non c&apos;è ancora: sono una stima da un anno fa ({massima ? "la massima effettiva" : "le rotte effettive"} di un anno fa, corrette con l&apos;andamento di quest&apos;anno).</p>
      <div className="mt-2 overflow-x-auto"><table data-tabella="larga" className={`table-base text-xs sm:text-sm ${conFurgoni ? "max-sm:[&_td]:px-1 max-sm:[&_th]:px-1" : "max-sm:[&_td]:px-1.5 max-sm:[&_th]:px-1.5"} max-sm:[&_th]:normal-case max-sm:[&_th]:tracking-normal`}>
        <thead><tr>
          <ThSpiegato cosa="La station. Toccandola tutto il riquadro passa a quella station." da="station Amazon">Station</ThSpiegato>
          {conFurgoni && <ThSpiegato className="text-right" cosa="I furgoni che possono uscire oggi: quelli in servizio. I furgoni in officina non contano e i sostitutivi coprono i guasti, non si sommano. È lo stesso numero del Cruscotto." come="Se la rotta massima di una settimana lo supera, quel giorno i furgoni non bastano." da="Elenco dei furgoni (le loro schede)"><span>Furgoni<span className="hidden sm:inline"> che ho</span></span></ThSpiegato>}
          {colonne.map((x, i) => <th key={x.domenica} scope="col" className={`text-right ${nascosta(i)}`}>{sett(x.domenica)}<span className="block text-[10px] font-normal normal-case tracking-normal text-ink-muted">{i === 0 ? "in corso" : giorno(x.domenica).slice(4)}</span></th>)}
        </tr></thead>
        <tbody>
          {dati.perDs.map((d) => (
            <tr key={d.ds} className={una === d.ds ? "font-semibold" : ""}>
              <td><Link className="text-brand hover:underline" href={linkDs(d.ds)}>{d.ds}</Link></td>
              {conFurgoni && <td className="text-right tabular-nums">{num(furgoni![d.ds])}</td>}
              {colonne.map((c, i) => { const x = d.righe[i], m = manca(d.ds, x?.attese); return <td key={c.domenica} className={`text-right tabular-nums ${nascosta(i)} ${m ? "font-semibold text-danger" : x?.da === "storico" ? "text-ink-muted" : ""} ${x?.da === "storico" ? "italic" : ""}`}>{num(x?.attese)}{m ? " ▲" : ""}</td>; })}
            </tr>
          ))}
        </tbody>
        <tfoot><tr className="font-semibold">
          <td><Link className="hover:underline" href={linkDs(null)}>Totale</Link></td>
          {conFurgoni && <td className="text-right tabular-nums">{num(totFurgoni)}</td>}
          {colonne.map((x, i) => { const m = manca(null, x.attese); return <td key={x.domenica} className={`text-right tabular-nums ${nascosta(i)} ${m ? "text-danger" : ""} ${x.da === "storico" ? "italic" : ""}`}>{num(x.attese)}{m ? " ▲" : ""}</td>; })}
        </tr></tfoot>
      </table></div>
      {scarto && <p className="mt-1 text-xs text-ink-muted">Il totale è {massima ? "la somma delle massime calcolata" : "calcolato"} sui numeri non arrotondati: può differire di una o due {misura === "rotte" ? "rotte" : "unità"} dalla somma delle righe.</p>}
    </>
  );
}

export async function RottePrevisione({ vista, ds, tipo, rotte, misura, furgoni }: { vista?: string; ds?: string; /** «barre»; senza, le linee */ tipo?: string; /** next, mfn o same; senza, tutte le rotte */ rotte?: string; /** «max» = la rotta massima della settimana (i furgoni); senza, le rotte della settimana (il personale) */ misura?: string; /** furgoni che possono uscire oggi per station, dal Cruscotto */ furgoni?: Record<string, number> | null }) {
  // se lo storico non si riesce a leggere il riquadro lo dice e il resto della pagina resta in piedi
  const st = await storicoRotte().catch(() => null);
  if (!st) return <Riquadro id="rotte-previsione" domanda="Quante rotte sto facendo rispetto al forecast, e quante ne farò?" risposta="In questo momento non riesco a leggere le rotte e il forecast: riprova tra poco."><span /></Riquadro>;
  const una = ds && (DS_FATTURATO as readonly string[]).includes(ds) ? ds : null, scelte = una ? [una] : [...DS_FATTURATO];
  // la misura: le rotte di tutta la settimana (il personale) oppure la rotta massima, il giorno più pieno (i furgoni).
  // La rotta massima è una per settimana: non ha la vista giorno per giorno.
  const massima = misura === "max";
  const ytd = vista === "ytd", avanti = vista === "avanti" || (massima && !ytd), barre = tipo === "barre" && !avanti;
  const vistaOra = avanti ? "avanti" : ytd ? "ytd" : "3s";
  // un tipo solo di rotta oppure tutte: ogni tipo si prevede con il suo forecast e le sue rotte vere, il totale è la somma dei tre
  const uno = (TIPI_ROTTA as readonly string[]).includes(rotte ?? "") ? (rotte as TipoRotta) : null, tipi: readonly TipoRotta[] = uno ? [uno] : TIPI_ROTTA;
  const base = uno ? storicoDiTipo(st.giorni, uno) : st.giorni;
  const chiusura = prevediTipi(st.giorni, st.oggi, "chiusura", scelte, DS_FATTURATO, tipi), dopo = prevediTipi(st.giorni, st.oggi, "dopo", scelte, DS_FATTURATO, tipi);
  const massime = massima ? storicoMassime(st.giorni, st.oggi, st.fatturatoFinoAl, uno) : null;
  // C e D: la previsione che si sta guardando (rotte della settimana, oppure rotta massima) per questa settimana e per la prossima
  const C: Previsione = massime ? prevedi(massime, st.oggi, "chiusura", scelte, DS_FATTURATO) : chiusura, D: Previsione = massime ? prevedi(massime, st.oggi, "dopo", scelte, DS_FATTURATO) : dopo;
  const giorni = serieGiorni(base, st.oggi, scelte, chiusura.giorni), settimane = serieSettimane(massime ?? base, st.oggi, scelte, C.settimana, D.settimana);
  const link = (v: string, d: string | null, t = barre, c: TipoRotta | null = uno, m = massima) => `/panoramica?rv=${v}${d ? `&rds=${d}` : ""}${c ? `&rc=${c}` : ""}${m ? "&rm=max" : ""}${t ? "&rt=barre" : ""}#rotte-previsione`;
  const nomeMetodo = (p: Previsione) => (p.metodo ? METODI.find((m) => m.id === p.metodo)!.nome : "il forecast di Amazon così com'è (non ci sono ancora abbastanza settimane per provare un metodo)");
  const chiStation = una ?? "tutte le station", quali = massima ? `la rotta massima${uno ? ` ${NOME_TIPO[uno]}` : ""}` : uno ? `le rotte ${NOME_TIPO[uno]}` : "tutte le rotte", chi = `${chiStation}, ${quali}`;
  const chiNodo = <><b>{chiStation}</b>, <b>{quali}</b></>;
  const VERE = massima ? "Massima effettiva" : "Rotte effettive", FC = massima ? "Massima del forecast" : "Forecast di Amazon";
  const serie = [{ nome: massima ? "Massima del forecast" : "Forecast", colore: COLORI.grigio }, { nome: VERE, colore: COLORI.blu }, { nome: "Previsione", colore: PREVISIONE }];
  // la riga dei totali dei numeri: le rotte si sommano (la differenza solo sulle righe confrontate), della rotta massima conta la più alta
  const totaleNumeri = (rr: { forecast: number | null; rotte: number | null; previsione: number | null; confronta: boolean }[]) => {
    const u = (xs: (number | null)[]) => { const v = xs.filter((x): x is number => x !== null); return v.length ? (massima ? Math.max(...v) : v.reduce((t, x) => t + x, 0)) : null; };
    const cf = rr.filter((x) => x.confronta && x.forecast !== null && x.rotte !== null), f = cf.reduce((t, x) => t + x.forecast!, 0), v = cf.reduce((t, x) => t + x.rotte!, 0);
    return [massima ? "La più alta" : "Totale", num(u(rr.map((x) => x.forecast))), num(u(rr.map((x) => (x.confronta ? x.rotte : null)))), massima || !cf.length ? "—" : `${num(v - f)} (${pct(f ? ((v - f) / f) * 100 : null)})`, num(u(rr.map((x) => x.previsione)))];
  };
  // linee: la previsione è la stessa linea blu delle rotte vere, tratteggiata, e parte dall'ultimo punto vero; un dato
  // provvisorio (oggi, o la settimana in corso a metà) non si disegna come rotte vere: sembrerebbe un crollo
  const punti = ytd
    ? settimane.map((x, i) => ({ chiave: x.domenica, etichetta: i % 4 === 0 ? sett(x.domenica) : "", stretta: i % 8 === 0 ? sett(x.domenica) : "", nome: `${sett(x.domenica)}, dal ${giorno(x.domenica)}`, forecast: x.forecast, rotte: x.previsione !== null ? null : x.rotte, previsione: x.previsione, nota: x.previsione !== null ? (x.rotte ? `Previsione del sito. Fatte finora: ${num(x.rotte)}.` : "Previsione del sito: non è un dato.") : !x.completa && x.rotte !== null ? "Qualche giorno senza rotte: si confrontano solo i giorni che le hanno." : undefined }))
    : giorni.map((g, i) => ({ chiave: g.data, etichetta: i % 7 === 0 ? `${g.data.slice(8, 10)}/${g.data.slice(5, 7)}` : g.data.slice(8, 10), stretta: i % 7 === 0 ? `${g.data.slice(8, 10)}/${g.data.slice(5, 7)}` : "", nome: giorno(g.data), forecast: g.forecast, rotte: g.provvisorio ? null : g.rotte, previsione: g.previsione, nota: g.provvisorio ? `Oggi: ${num(g.rotte)} rotte in programma, provvisorie.` : g.senza.length ? `Solo le station con le rotte: mancano ${g.senza.join(", ")}.` : g.previsione !== null ? "Previsione del sito: non è un dato." : undefined }));
  const primaStima = punti.findIndex((x) => x.previsione !== null);
  const previsioneLinea = punti.map((x, i) => (x.previsione !== null ? x.previsione : i === primaStima - 1 ? x.rotte : null));
  const breve = (p: Previsione) => (p.affidabilita ? <>affidabilità <b>{p.affidabilita}</b> (errore medio {p.errore!.toLocaleString("it-IT", { maximumFractionDigits: 1 })}%{una || uno ? ` su ${[una, uno && NOME_TIPO[uno]].filter(Boolean).join(", ")}` : ""})</> : <>non ancora provata</>);
  const affidabilita = (p: Previsione) => (p.affidabilita ? <>ha sbagliato in media del <b>{p.errore!.toLocaleString("it-IT", { maximumFractionDigits: 1 })}%</b> sul totale della settimana {una ? <>di <b>{una}</b></> : "di tutte le station"}{uno ? `, ${NOME_TIPO[uno]}` : ""}, in {p.settimaneProvate} settimane provate: affidabilità <b>{p.affidabilita}</b></> : <>non ancora provato</>);
  const err = (x: number | null) => (x === null ? "—" : `${x.toLocaleString("it-IT", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`);

  return (
    <Riquadro id="rotte-previsione" domanda={massima ? "Quanti furgoni mi servono? La rotta massima delle prossime settimane" : "Quante rotte sto facendo rispetto al forecast, e quante ne farò?"}
      risposta={massima ? <>La rotta massima è il giorno più pieno della settimana: le rotte che occupano un furgone nello stesso momento (next day senza cargo bike, SWA/Micro e il giro same day più grande). Qui per {chiNodo}: quella del forecast, quella effettiva di un anno fa e quella che mi aspetto. Per più station si sommano le massime di ognuna.</> : avanti ? <>Le prossime settimane, per {chiNodo}: quanto c&apos;è di forecast, quanto hai fatto un anno fa, quanto avevi di forecast un anno fa e quanto mi aspetto. Le rotte effettive arrivano fino al {st.rotteFinoAl ? giorno(st.rotteFinoAl) : "—"}.</> : <>Rotte effettive (quelle fatte davvero) contro il forecast di Amazon, per {chiNodo}, e la mia previsione di come chiude questa settimana e di quanto farai la prossima. Le rotte effettive arrivano fino al {st.rotteFinoAl ? giorno(st.rotteFinoAl) : "—"}.</>}
      guida={<Guida cosa="Il forecast di Amazon, le rotte effettive (quelle fatte davvero) e la previsione del sito per la settimana in corso e per la prossima." da={FONTE} come="La previsione parte dal forecast di Amazon e lo corregge con quanto, nello storico, il forecast è diventato rotte effettive. Il metodo è quello che ha sbagliato meno rifacendo la previsione su ogni settimana passata con il forecast com'era allora. La fascia «tra… e…» è dove sono cadute 8 settimane su 10." perche="Per organizzare persone e furgoni sul numero che farai davvero, non su quello promesso." />}
      approfondisci={[{ href: "/portale-amazon#rotte-forecast", testo: "Rotte contro forecast, giorno per giorno" }, { href: "/fatture-amazon/forecast", testo: "Rotte previste" }, ...(massima ? [{ href: "/cruscotto", testo: "Rotta massima contro i furgoni che ho" }] : [])]}>
      <div className="mb-3 flex flex-col gap-2 print:hidden">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <div className="flex gap-1" role="group" aria-label="Che cosa guardare">
            <Link href={link(vistaOra, una, barre, uno, false)} className={chip(!massima)} title="Le rotte di tutta la settimana: servono per il personale">Rotte<span className="hidden sm:inline">&nbsp;della settimana</span></Link>
            <Link href={link(ytd ? "ytd" : "avanti", una, false, uno, true)} className={chip(massima)} title="Il giorno più pieno della settimana: serve per i furgoni">Rotta massima<span className="hidden sm:inline">&nbsp;(furgoni)</span></Link>
          </div>
          <div className="flex gap-1" role="group" aria-label="Periodo">
            {!massima && <Link href={link("3s", una)} className={chip(!ytd && !avanti)}>Ultime 3 settimane</Link>}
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
        {/* mele con mele: next con next, MFN con MFN, same con same */}
        <div className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1 sm:flex-wrap sm:overflow-visible" role="group" aria-label="Tipo di rotta">
          <Link href={link(vistaOra, una, barre, null)} className={chip(!uno)}>Tutte le rotte</Link>
          {TIPI_ROTTA.map((t) => <Link key={t} href={link(vistaOra, una, barre, t)} className={chip(uno === t)}>{NOME_TIPO[t]}</Link>)}
        </div>
      </div>

      {!avanti && <div className="mb-3 grid gap-3 md:grid-cols-2">
        <Scheda titolo={massima ? `Rotta massima di questa settimana (${sett(C.settimana.domenica)})` : `Questa settimana (${sett(chiusura.settimana.domenica)}) chiude a`} p={C} perTipi={massima ? undefined : chiusura} unita={massima ? "furgoni nel giorno più pieno" : "rotte"} sotto={massima ? <>Dal forecast: le fatture di questa settimana non ci sono ancora.</> : <>Effettive finora <b className="tabular-nums text-ink">{num(chiusura.settimana.fatte)}</b>, previste nei giorni che mancano <b className="tabular-nums text-ink">{num(chiusura.settimana.previste)}</b>.</>} />
        <Scheda titolo={`${massima ? "Rotta massima della settimana prossima" : "La settimana prossima"} (${sett(dopo.settimana.domenica)}, dal ${giorno(dopo.settimana.domenica)})`} p={D} perTipi={massima ? undefined : dopo} unita={massima ? "furgoni nel giorno più pieno" : "rotte"} sotto={massima ? <>Dal forecast.</> : <>Tutta da fare.</>} />
      </div>}

      {avanti ? <Avanti dati={datiAvanti(st, scelte, tipi, massime)} chi={chiNodo} tipi={tipi} massima={massima} una={una} linkDs={(d) => link("avanti", d)} furgoni={furgoni} /> : (<>
      {!barre ? (
        <div>{/* le linee stanno tutte nello schermo anche sul telefono: niente scorrimento di lato */}<div>
          <LineeSerie descrizione={`Forecast, rotte effettive e previsione ${ytd ? "per settimana da inizio anno" : "giorno per giorno nelle ultime 3 settimane"}, ${chi}`} stimaDa={primaStima >= 0 ? primaStima : null} periodi={punti}
            serie={[{ nome: FC, colore: "#8a95a5", valori: punti.map((x) => x.forecast) }, { nome: VERE, colore: COLORI.blu, valori: punti.map((x) => x.rotte) }, { nome: "Previsione", colore: COLORI.blu, valori: previsioneLinea, tratteggio: true }]} />
        </div></div>
      ) : (<>
      {/* tante colonne: sul telefono il grafico scorre da solo dentro il riquadro, la pagina no */}
      <div className="overflow-x-auto"><div style={{ minWidth: (ytd ? settimane.length : giorni.length) * (ytd ? 24 : 16) }}>
      {ytd ? (
        <ColonneAffiancate descrizione={`Forecast, rotte effettive e previsione per settimana da inizio anno, ${chi}`} serie={serie} etichetteValori={false}
          periodi={settimane.map((s, i) => ({ chiave: s.domenica, etichetta: i % 4 === 0 || i === settimane.length - 1 ? sett(s.domenica) : "", nome: `${sett(s.domenica)}, dal ${giorno(s.domenica)}`, valori: [s.forecast, s.rotte, s.previsione], nota: s.previsione !== null ? "Previsione del sito: non è un dato." : !s.completa && s.rotte !== null ? "Settimana con qualche giorno senza rotte: si confrontano solo i giorni che le hanno." : undefined }))} />
      ) : (
        <ColonneAffiancate descrizione={`Forecast, rotte effettive e previsione giorno per giorno nelle ultime 3 settimane, ${chi}`} serie={serie} etichetteValori={false}
          periodi={giorni.map((g) => ({ chiave: g.data, etichetta: g.data.slice(8, 10), nome: giorno(g.data), valori: [g.forecast, g.rotte, g.previsione], nota: g.provvisorio ? "Oggi: rotte in programma, provvisorie." : g.senza.length ? `Solo le station con le rotte: mancano ${g.senza.join(", ")}.` : g.previsione !== null ? "Previsione del sito: non è un dato." : undefined }))} />
      )}
      </div></div>
      </>)}
      {ytd
        ? <VediNumeri colonne={["Settimana", massima ? "Massima del forecast" : "Forecast", VERE, "Differenza", "Previsione"]} totale={totaleNumeri(settimane.map((x) => ({ forecast: x.forecast, rotte: x.rotte, previsione: x.previsione, confronta: x.previsione === null })))} righe={[...settimane].reverse().map((s) => [`${sett(s.domenica)} (dal ${giorno(s.domenica)})${s.completa || s.previsione !== null ? "" : " *"}`, num(s.forecast), num(s.rotte), s.forecast !== null && s.rotte !== null && s.previsione === null ? `${num(s.rotte - s.forecast)} (${pct(s.forecast ? ((s.rotte - s.forecast) / s.forecast) * 100 : null)})` : "—", num(s.previsione)])} nota="* = settimana con qualche giorno senza rotte: forecast e rotte sono degli stessi giorni e station. Nella settimana in corso «Rotte effettive» sono quelle fatte finora." />
        : <VediNumeri colonne={["Giorno", "Forecast", "Rotte effettive", "Differenza", "Previsione"]} totale={totaleNumeri(giorni.map((x) => ({ forecast: x.forecast, rotte: x.rotte, previsione: x.previsione, confronta: !x.provvisorio })))} righe={giorni.map((g) => [`${giorno(g.data)}${g.provvisorio ? " (provvisorio)" : ""}`, num(g.forecast), num(g.rotte), g.forecast !== null && g.rotte !== null && !g.provvisorio ? `${num(g.rotte - g.forecast)} (${pct(g.forecast ? ((g.rotte - g.forecast) / g.forecast) * 100 : null)})` : "—", num(g.previsione)])} nota="Nei giorni chiusi forecast e rotte sono delle stesse station (quelle con le rotte scaricate)." />}

      </>)}
      <div className="mt-3 text-sm">
        <p><b>Quanto fidarsi.</b> {massima ? "Questa settimana" : "Chiusura della settimana"}: {breve(C)}. Settimana prossima: {breve(D)}.</p>
        {(C.prove.length > 0 || D.prove.length > 0) && (() => {
          // in più o in meno? lo scarto con il segno, in sintesi e settimana per settimana (le stesse prove dell'errore medio)
          const verso = (p: Previsione) => { const v = versoErrore(p.prove); return v.medio === null ? <>non ancora provata</> : <>in media <b>{pct(Math.round(v.medio * 10) / 10) || "0%"}</b> (troppo alta {v.alte} settimane su {p.prove.length}{v.medioAlte !== null ? <>, in media {pct(Math.round(v.medioAlte * 10) / 10)}</> : null}; troppo bassa {v.basse}{v.medioBasse !== null ? <>, in media {pct(Math.round(v.medioBasse * 10) / 10)}</> : null})</>; };
          const sett = [...new Set([...C.prove, ...D.prove].map((x) => x.settimana))].sort().reverse();
          const di = (p: Previsione, w: string) => p.prove.find((x) => x.settimana === w);
          const scarto = (x: { previsto: number; reale: number } | undefined) => (x && x.reale > 0 ? pct(Math.round(((x.previsto - x.reale) / x.reale) * 1000) / 10) || "0%" : "");
          const due = C.prove.length > 0 && D.prove.length > 0, comuni = sett.filter((w) => (!due ? true : di(C, w) && di(D, w)));
          const tot = (p: Previsione) => p.prove.filter((x) => comuni.includes(x.settimana)).reduce((t, x) => ({ previsto: t.previsto + x.previsto, reale: t.reale + x.reale }), { previsto: 0, reale: 0 });
          const cella = (x: { previsto: number; reale: number } | undefined) => <td className="text-right tabular-nums">{x ? <>{num(x.previsto)}<span className="block text-[11px] text-ink-muted sm:text-xs">{scarto(x)}</span></> : "—"}</td>;
          return (<>
            <p className="mt-1"><b>In più o in meno?</b> Rispetto alle rotte effettive, la previsione {massima ? "di questa settimana" : "della chiusura"} è stata {verso(C)}; quella della settimana prossima {verso(D)}. + = avevo previsto più di quanto abbiamo fatto.</p>
            <details className="mt-2">
              <summary className="cursor-pointer select-none text-xs font-semibold text-brand hover:underline">Vedi l&apos;errore settimana per settimana</summary>
              <p className="mt-2 text-xs text-ink-muted">Ogni settimana passata rifatta con il forecast che c&apos;era allora: quanto avevo previsto, le effettive (quanto abbiamo fatto davvero) e lo scarto con il segno (+ = avevo previsto di più, − = avevo previsto di meno). {massima ? "Rotta massima" : "Rotte"} di {chiStation}{uno ? `, ${NOME_TIPO[uno]}` : ""}. Solo le settimane {massima ? "tutte in fattura" : "complete"}.</p>
              <div className="mt-2 overflow-x-auto"><table data-tabella="larga" className="table-base text-xs sm:text-sm max-sm:[&_td]:px-1.5 max-sm:[&_th]:px-1.5 max-sm:[&_th]:whitespace-normal max-sm:[&_th]:align-bottom max-sm:[&_th]:text-[11px] max-sm:[&_th]:normal-case max-sm:[&_th]:tracking-normal max-sm:[&_th>span]:flex-wrap max-sm:[&_th>span]:whitespace-normal max-sm:[&_th.text-right>span]:justify-end">
                <thead><tr>
                  <ThSpiegato cosa="Settimana Amazon, da domenica a sabato." da="calendario"><span className="sm:hidden">Sett.</span><span className="hidden sm:inline">Settimana</span></ThSpiegato>
                  <ThSpiegato className="text-right" cosa={massima ? "La rotta massima effettiva di quella settimana: quella che abbiamo fatto davvero." : "Le rotte effettive di quella settimana: quelle che abbiamo fatto davvero."} da="fatture Amazon (poi Harmony e giro)">{massima ? "Effettiva" : "Effettive"}</ThSpiegato>
                  <ThSpiegato className="text-right" cosa={massima ? "Quanto avrei previsto con il forecast di quella settimana, e sotto lo scarto dalle effettive." : "Quanto avrei previsto a inizio settimana, con il forecast di quella settimana, e sotto lo scarto dalle effettive."} come="Scarto = (previsto − effettive) ÷ effettive." da="forecast com'era allora"><span>Previsto <span className="hidden sm:inline">{massima ? "nella settimana" : "per la chiusura"}</span><span className="sm:hidden">in settimana</span></span></ThSpiegato>
                  <ThSpiegato className="text-right" cosa="Quanto avrei previsto la settimana prima, con il forecast che c'era allora, e sotto lo scarto dalle effettive." come="Scarto = (previsto − effettive) ÷ effettive." da="forecast com'era la settimana prima"><span>Previsto <span className="hidden sm:inline">la settimana prima</span><span className="sm:hidden">prima</span></span></ThSpiegato>
                </tr></thead>
                <tbody>{sett.map((w) => { const a = di(C, w), b = di(D, w); return <tr key={w}><td className="whitespace-nowrap">{`W${String(numeroSettimana(w)).padStart(2, "0")}`} <span className="block text-[11px] text-ink-muted sm:inline sm:text-xs">{giorno(w)}</span></td><td className="text-right tabular-nums">{num((a ?? b)?.reale)}</td>{cella(a)}{cella(b)}</tr>; })}</tbody>
                <tfoot><tr className="font-semibold"><td>{massima ? "Somma" : "Totale"}<span className="block text-[11px] font-normal text-ink-muted sm:text-xs">{comuni.length} settimane</span></td><td className="text-right tabular-nums">{num(tot(C.prove.length ? C : D).reale)}</td>{cella(C.prove.length ? tot(C) : undefined)}{cella(D.prove.length ? tot(D) : undefined)}</tr></tfoot>
              </table></div>
              <p className="mt-1 text-xs text-ink-muted">Il totale conta le settimane che hanno tutte e due le previsioni: nella somma gli errori in più e in meno si compensano, per questo lo scarto del totale è più piccolo dell&apos;errore medio.</p>
            </details>
          </>);
        })()}
        <details className="mt-2">
          <summary className="cursor-pointer select-none text-xs font-semibold text-brand hover:underline">Come lo calcolo e i metodi provati</summary>
          {massima
            ? <p className="mt-2"><b>La rotta massima.</b> Per ogni station e settimana prendo il giorno con più rotte che occupano un furgone: next day (senza cargo bike) + SWA/Micro + il giro same day più grande (i giri same day sono in orari diversi). È la regola del Cruscotto, che però di questa settimana conta solo i giorni da oggi in avanti: qui la settimana si guarda intera, per confrontarla con quelle passate. La massima effettiva (quella fatta davvero) viene dalle fatture, con la stessa regola. Questa settimana: {nomeMetodo(C)}; {affidabilita(C)}. Settimana prossima: {nomeMetodo(D)}; {affidabilita(D)}.</p>
            : uno
            ? <p className="mt-2">Chiusura della settimana: {nomeMetodo(chiusura)}; {affidabilita(chiusura)}. Settimana prossima: {nomeMetodo(dopo)}; {affidabilita(dopo)}.</p>
            : <p className="mt-2"><b>Mele con mele.</b> Ogni tipo di rotta si prevede per conto suo, con il suo forecast e le sue rotte effettive (next day con next day, SWA/Micro con SWA/Micro, same day con same day), perché il forecast di Amazon non sbaglia allo stesso modo su tutti. Il totale è la somma dei tre: chiusura della settimana, {affidabilita(chiusura)}; settimana prossima, {affidabilita(dopo)}.</p>}
          <p className="mt-2 text-xs text-ink-muted">Qui l&apos;errore è in rotte, settimana per settimana. Quello in euro, sul mese, è in <Link className="text-brand hover:underline" href="/fatture-amazon/forecast#affidabilita">Rotte previste → Quanto ci si può fidare del forecast</Link>.</p>
          {!massima && <>
          <h3 className="mt-4 font-semibold">Errore tipo per tipo</h3>
          <p className="mt-1 text-xs text-ink-muted">Next day = le rotte del giorno dopo (Standard Parcel da 7h48, 8h24 e 9 ore e le altre voci next day a blocco pieno della fattura). SWA/Micro = i ritiri SWA di DER1 e la micro cargo di DLO4 (cargo bike, che vale mezza rotta a blocco, e Micro Oversize): hanno tariffe loro. Same day = giro del mattino più il maggiore dei due del pomeriggio. Sono gli stessi tre tipi di «Rotte contro forecast». SWA/Micro e same day sono poche rotte: in percentuale sbagliano di più, ma pesano poco sul totale.</p>
          <div className="mt-2 overflow-x-auto"><table className="table-base text-sm">
            <thead><tr><th scope="col">Tipo di rotta</th><th scope="col" className="text-right">Chiusura della settimana</th><th scope="col" className="text-right">Settimana prossima</th></tr></thead>
            <tbody>{TIPI_ROTTA.map((t) => { const a = chiusura.perTipo[t], b = dopo.perTipo[t]; const cella = (x: Previsione) => <td className="text-right tabular-nums">{err(x.errore)}<span className="block text-xs font-normal text-ink-muted">{x.metodo ? METODO_BREVE[x.metodo] : "non ancora provato"}</span></td>;
              return <tr key={t} className={uno === t ? "font-semibold" : ""}><td><Link className="text-brand hover:underline" href={link(vistaOra, una, barre, t)}>{NOME_TIPO[t]}</Link></td>{cella(a)}{cella(b)}</tr>; })}</tbody>
            {!uno && <tfoot><tr className="font-semibold"><td>Tutte le rotte</td><td className="text-right tabular-nums">{err(chiusura.errore)}</td><td className="text-right tabular-nums">{err(dopo.errore)}</td></tr></tfoot>}
          </table></div>
          </>}
          <h3 className="mt-4 font-semibold">I metodi provati{massima ? " (rotta massima)" : uno ? ` (${NOME_TIPO[uno]})` : " (next day, il grosso delle rotte)"}</h3>
          <p className="mt-2 text-xs text-ink-muted">Ogni metodo ha rifatto la previsione di ogni settimana passata con il forecast com&apos;era allora (per la settimana prossima: quello della settimana prima). Errore = scarto medio tra previsto ed effettivo sul totale della settimana, di tutte le station. Vince il più basso; a meno di un decimo di punto di distanza vince il più semplice. Ogni tipo di rotta sceglie il suo.</p>
          <div className="mt-2 overflow-x-auto"><table className="table-base text-sm">
            <thead><tr><th scope="col">Metodo</th><th scope="col" className="text-right">{massima ? "Questa settimana" : "Chiusura della settimana"}</th><th scope="col" className="text-right">Settimana prossima</th></tr></thead>
            <tbody>{METODI.map((m) => { const a = C.esiti.find((e) => e.metodo === m.id), b = D.esiti.find((e) => e.metodo === m.id); const e = (x: typeof a) => (x?.errore == null ? "—" : `${x.errore.toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}% (${x.settimane} sett.)`);
              return <tr key={m.id}><td>{m.nome}{m.id === C.metodo || m.id === D.metodo ? <span className="badge-ok ml-1">scelto</span> : null}</td><td className={`text-right tabular-nums ${m.id === C.metodo ? "font-semibold" : ""}`}>{e(a)}</td><td className={`text-right tabular-nums ${m.id === D.metodo ? "font-semibold" : ""}`}>{e(b)}</td></tr>; })}</tbody>
          </table></div>
          <h3 className="mt-4 font-semibold">Errore station per station</h3>
          <p className="mt-1 text-xs text-ink-muted">L&apos;errore medio {massima ? "sulla rotta massima" : uno ? `sulle rotte ${NOME_TIPO[uno]}` : "su tutte le rotte"}, per ogni station da sola. È più alto che sul totale perché, sommando le station, gli scarti in parte si compensano: una fa un po&apos; più del previsto, un&apos;altra un po&apos; meno.</p>
          <div className="mt-2 overflow-x-auto"><table className="table-base text-sm">
            <thead><tr><th scope="col">Station</th><th scope="col" className="text-right">Chiusura della settimana</th><th scope="col" className="text-right">Settimana prossima</th></tr></thead>
            <tbody>{C.erroriDs.map((c) => { const d = D.erroriDs.find((x) => x.ds === c.ds); return <tr key={c.ds} className={una === c.ds ? "font-semibold" : ""}><td><Link className="text-brand hover:underline" href={link(vistaOra, c.ds)}>{c.ds}</Link></td><td className="text-right tabular-nums">{err(c.errore)}</td><td className="text-right tabular-nums">{err(d?.errore ?? null)}</td></tr>; })}</tbody>
            <tfoot><tr className="font-semibold"><td>Tutte insieme</td><td className="text-right tabular-nums">{err(C.erroreTotale)}</td><td className="text-right tabular-nums">{err(D.erroreTotale)}</td></tr></tfoot>
          </table></div>
          <p className="mt-2 text-xs text-ink-muted">La previsione non manda avvisi e non cambia altri numeri del sito. Le feste senza rotte nel forecast (per esempio Natale) contano zero.</p>
        </details>
      </div>
    </Riquadro>
  );
}
