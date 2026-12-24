import { Guida } from "@/components/Guida";
import { BadgeDato } from "@/components/BadgeDato";
import Link from "next/link";
import type { RigaStimaMese } from "@/domain/forecast/stimaMese";
import { erroreMese, intervallo, SOGLIE_AFFIDABILITA, MESI_MINIMI, type Affidabilita, type ErroreMese } from "@/domain/forecast/affidabilita";
import type { DatiForecast } from "./dati";
import { ThSpiegato } from "@/components/ThSpiegato";
import { Esplodi } from "@/components/Esplodi";
import { BarrePezzi } from "@/components/panoramica/Grafici";
import { COLORI } from "@/components/panoramica/colori";

const LIV = { alta: "badge-ok", media: "badge-info", bassa: "badge-warn", nd: "badge-neutral" } as const;
const LIV_T = { alta: "alta", media: "media", bassa: "bassa", nd: "non misurabile" } as const;
const mBreve = (m: string) => `${["gen", "feb", "mar", "apr", "mag", "giu", "lug", "ago", "set", "ott", "nov", "dic"][Number(m.slice(5, 7)) - 1]} ${m.slice(2, 4)}`;
const segno = (x: number) => `${x > 0 ? "+" : ""}${x.toLocaleString("it-IT", { maximumFractionDigits: 1 })}`;

const MESI = ["", "gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];
const eur = (x: number) => (Math.round(x) || 0).toLocaleString("it-IT");
const pct = (x: number) => `${(x * 100).toLocaleString("it-IT", { maximumFractionDigits: 0 })} %`;

/** Stima del fatturato del mese: fatturato già arrivato + previsto dal forecast per il resto, per DS. */
export function StimaDelMese({ stima, affidabilita = [], erroriMese = [], scostamento }: { stima: RigaStimaMese[]; affidabilita?: Affidabilita[]; erroriMese?: ErroreMese[]; scostamento?: DatiForecast["scostamento"] }) {
  const aff = (d: string) => affidabilita.find((a) => a.ds === d);
  const meseCorrente = new Date().toISOString().slice(0, 7);
  const mesi = [...new Set(stima.map((x) => x.mese))];
  const ds = [...new Set(stima.map((x) => x.ds))];
  const nessunFatturato = !stima.some((x) => x.fatturato);
  // la sintesi in testa: un numero per mese, il resto si apre (titolare 18/12/2026: prima il recap, poi «esplodere»)
  const sintesi = mesi.map((m) => {
    const del = stima.filter((x) => x.mese === m), s = (k: "fatturato" | "previsto" | "previstoPagato" | "totale") => del.reduce((a, x) => a + x[k], 0);
    const T = s("totale"), F = s("fatturato"), PP = s("previstoPagato");
    const fascia = affidabilita.length && m >= meseCorrente ? intervallo(F + PP, s("previsto") - PP, aff("Totale")?.mae ?? null) : null;
    const prima = del.some((x) => x.annoPrima !== null) ? del.reduce((a, x) => a + (x.annoPrima ?? 0), 0) : null;
    return { m, nome: `${MESI[Number(m.slice(5))][0].toUpperCase()}${MESI[Number(m.slice(5))].slice(1)} ${m.slice(0, 4)}`, T, F, fascia, prima, senza: del.reduce((a, x) => a + x.giorniSenza, 0) };
  });
  const primo = sintesi[0];
  return (
    <section className="card p-4 md:p-5" aria-label="Stima del fatturato del mese">
      <h2 className="mb-1 text-[19px] font-semibold">Stima del fatturato del mese<Guida cosa={"Per ogni station quanto dovresti fatturare nel mese: la parte già in fattura più quella prevista per i giorni che mancano."} da={"le fatture Amazon già sul sito e il file di forecast di Amazon in uso"} come={"Totale stimato = fatturato + previsto. Il previsto vale solo per le settimane non ancora in fattura; le settimane a cavallo di due mesi si dividono per giorni. Quota già fatturata = fatturato ÷ totale stimato."} perche={"Per sapere prima della fine del mese dove chiuderà il fatturato."} /></h2>
      <div className="mb-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
        {sintesi.slice(0, 2).map((s) => (
          <a key={s.m} href={`#mese-${s.m}`} className="min-w-0 rounded-control border border-line bg-surface p-4 hover:bg-surface-sunken">
            <span className="block text-sm text-ink-muted">{s.nome} · stima del mese intero</span>
            <span className="block text-[32px] font-semibold leading-tight tracking-tight">{eur(s.T)} €</span>
            <span className="block text-sm">{s.T ? <><b>{pct(s.F / s.T)}</b> già in fattura</> : "ancora niente in fattura"}{s.fascia ? <> · tra {eur(s.fascia.basso)} e {eur(s.fascia.alto)} €</> : null}</span>
            {s.prima ? <span className="block text-xs text-ink-muted">Un anno prima {eur(s.prima)} € ({((s.T - s.prima) / s.prima * 100).toLocaleString("it-IT", { maximumFractionDigits: 1, signDisplay: "always" })} %)</span> : null}
            {s.senza > 0 && <span className="mt-1 block text-xs text-warn">Stima incompleta: {s.senza} giorni senza fatture né forecast.</span>}
          </a>
        ))}
      </div>
      {sintesi.length > 2 && (
        <ul className="mb-4 flex flex-col text-sm">
          {sintesi.slice(2).map((s) => (
            <li key={s.m} className="border-t border-line first:border-t-0"><a href={`#mese-${s.m}`} className="flex flex-wrap items-baseline gap-x-3 py-2 hover:bg-surface">
              <span className="w-32 text-ink-muted">{s.nome}</span><b className="font-mono">{eur(s.T)} €</b>
              {s.senza > 0 && <span className="text-xs text-warn">incompleta: {s.senza} giorni senza dati</span>}
            </a></li>
          ))}
        </ul>
      )}
      {primo && primo.T > 0 && (
        <figure className="mb-4">
          <figcaption className="mb-2 text-sm font-semibold">{primo.nome}, station per station</figcaption>
          <BarrePezzi formato="euro" descrizione={`Stima di ${primo.nome} per station: già in fattura e previsto.`} serie={[{ nome: "Già in fattura", colore: COLORI.blu }, { nome: "Previsto", colore: COLORI.grigio }]}
            righe={ds.map((d) => { const x = stima.find((y) => y.mese === primo.m && y.ds === d); return { nome: d, parti: [x?.fatturato ?? null, x?.previsto ?? null] }; })} />
        </figure>
      )}
      {nessunFatturato && <p className="mb-3 rounded-control bg-warn-soft px-4 py-3 text-sm text-warn">Sul sito non ci sono ancora righe di fatturato: carica lo storico in <Link className="underline" href="/fatture-amazon/allinea#storico">Controllo con il tuo file → Carica lo storico</Link> (file AGGREGATO), altrimenti la stima è solo il previsto.</p>}
      <div className="flex flex-col gap-2">
        {mesi.map((m) => {
          const r = (d: string) => stima.find((x) => x.mese === m && x.ds === d)!;
          const tot = (k: "fatturato" | "previsto" | "previstoPagato" | "totale") => stima.filter((x) => x.mese === m).reduce((t, x) => t + x[k], 0);
          const ap = stima.filter((x) => x.mese === m);
          const apTot = ap.some((x) => x.annoPrima !== null) ? ap.reduce((t, x) => t + (x.annoPrima ?? 0), 0) : null;
          const T = tot("totale"), F = tot("fatturato");
          const righe: [string, (d: string) => string, string][] = [
            ["Fatturato", (d) => eur(r(d).fatturato), eur(F)],
            ["Previsto", (d) => eur(r(d).previsto), eur(tot("previsto"))],
            ...(tot("previstoPagato") > 0 ? [["di cui rotte già pagate (Harmony)", (d: string) => (r(d).previstoPagato ? eur(r(d).previstoPagato) : "—"), eur(tot("previstoPagato"))] as [string, (d: string) => string, string]] : []),
            ["Totale stimato", (d) => eur(r(d).totale), eur(T)],
            ["Quota già fatturata", (d) => pct(r(d).quotaCerta), T ? pct(F / T) : "—"],
            ["Giorni senza dati", (d) => String(r(d).giorniSenza), ""],
            ...(affidabilita.length && m >= meseCorrente ? [
              ["Intervallo (± errore medio del forecast)", (d: string) => { const i = intervallo(r(d).fatturato + r(d).previstoPagato, r(d).previsto - r(d).previstoPagato, aff(d)?.mae ?? null); return i ? `${eur(i.basso)}–${eur(i.alto)}` : "—"; }, (() => { const i = intervallo(F + tot("previstoPagato"), tot("previsto") - tot("previstoPagato"), aff("Totale")?.mae ?? null); return i ? `${eur(i.basso)}–${eur(i.alto)}` : "—"; })()] as [string, (d: string) => string, string],
              ["Affidabilità del forecast", (d: string) => LIV_T[aff(d)?.livello ?? "nd"], LIV_T[aff("Totale")?.livello ?? "nd"]] as [string, (d: string) => string, string],
            ] : []),
            ...(apTot !== null ? [["Stesso mese anno prima", (d: string) => eur(r(d).annoPrima ?? 0), eur(apTot)] as [string, (d: string) => string, string],
              ["Variazione sull'anno prima", (d: string) => { const a = r(d).annoPrima; return a ? `${((r(d).totale - a) / a * 100).toLocaleString("it-IT", { maximumFractionDigits: 1, signDisplay: "always" })} %` : "—"; }, apTot ? `${((T - apTot) / apTot * 100).toLocaleString("it-IT", { maximumFractionDigits: 1, signDisplay: "always" })} %` : "—"] as [string, (d: string) => string, string]] : []),
          ];
          return (
            <Esplodi key={m} dentro id={`mese-${m}`} titolo={`${sintesi.find((s) => s.m === m)?.nome ?? m}: voce per voce e station per station`} riassunto={<>{eur(T)} € stimati{T ? <> · {pct(F / T)} già in fattura</> : null}</>}>
              <p className="mb-2 text-sm"><BadgeDato info={{ stato: "stima", periodo: `${MESI[Number(m.slice(5))]} ${m.slice(0, 4)}`, fonte: "fatture già sul sito + forecast di Amazon per i giorni che mancano", nota: "Non è un fatturato: è la previsione del mese intero. L'affidabilità storica del forecast arriva con la fase 3." }} /></p>
              <div className="overflow-x-auto"><table className="table-base text-sm">
                <thead><tr><th>Voce</th>{ds.map((d) => <th key={d} className="text-right">{d}</th>)}<th className="text-right">Totale</th></tr></thead>
                <tbody>{righe.map(([l, f, t]) => <tr key={l} className={l === "Totale stimato" ? "font-semibold" : ""}><td>{l}</td>{ds.map((d) => <td key={d} className={`text-right font-mono ${l === "Giorni senza dati" && r(d).giorniSenza ? "bg-warn-soft text-warn" : ""}`}>{f(d)}</td>)}<td className="text-right font-mono">{t}</td></tr>)}</tbody>
              </table></div>
            </Esplodi>
          );
        })}
        <Esplodi dentro titolo="Come si calcola la stima" riassunto="Fatturato già arrivato più previsto per i giorni che mancano.">
      <p className="text-sm text-ink-muted">
        <b>Fatturato</b> = righe delle fatture già sul sito (tutte le voci). <b>Previsto</b> = forecast in uso per le settimane che quella DS non ha ancora in fattura (rotte + extra previsti, niente incentivi una tantum).
        Nei giorni già passati e non ancora in fattura il previsto non viene dal forecast ma dalle <b>rotte che Amazon paga secondo Harmony</b> (stesse tariffe): quella parte non ha più l&apos;incertezza del forecast ed è fuori dall&apos;intervallo.
        Le settimane a cavallo di due mesi si dividono per giorni. <b>Giorni senza dati</b> = né fatture né forecast next (con solo il same day il previsto è parziale): lì la stima è incompleta.
      </p>
        </Esplodi>
      </div>
      {affidabilita.length > 0 && (
        <div className="mt-2"><Esplodi dentro id="affidabilita" titolo="Quanto ci si può fidare del forecast" riassunto={<>Affidabilità sul totale: <b>{LIV_T[aff("Totale")?.livello ?? "nd"]}</b>{aff("Totale")?.mae != null ? <> · errore medio {aff("Totale")!.mae!.toLocaleString("it-IT", { maximumFractionDigits: 1 })}%</> : null}</>}>
          <h3 className="font-semibold">Backtest dei mesi chiusi<Guida cosa={"Quanto ha sbagliato il forecast nei mesi chiusi, station per station, e il giudizio che ne viene."} da={"il forecast di Amazon com'era il giorno prima che il mese cominciasse (mai una versione arrivata dopo) e le fatture Amazon del mese"} come={`Errore % = (previsto − fatturato) ÷ fatturato, sul fatturato confrontabile: rotte ed extra previsti (non incentivi né voci una tantum). Si giudicano solo i mesi che il forecast di allora copriva tutti. Affidabilità sull'errore medio assoluto: alta fino al ${SOGLIE_AFFIDABILITA.alta}%, media fino al ${SOGLIE_AFFIDABILITA.media}%, bassa oltre (soglie proposte); servono almeno ${MESI_MINIMI} mesi. L'intervallo del mese = fatturato già arrivato + previsto ± previsto × errore medio della station.`} perche={"Per sapere quanto fidarsi della stima del mese: un numero senza margine d'errore sembra più preciso di quello che è."} /></h3>
          <div className="mt-2 overflow-x-auto"><table className="table-base text-sm">
            <thead><tr>
              <ThSpiegato cosa="La station; Totale = somma delle station mese per mese.">DS</ThSpiegato>
              {[...new Set(erroriMese.map((e) => e.mese))].sort().map((m) => <ThSpiegato key={m} className="text-right" cosa={`Errore del forecast per ${mBreve(m)}.`} come="(previsto − fatturato) ÷ fatturato: + = il forecast stava sopra.">{mBreve(m)}</ThSpiegato>)}
              <ThSpiegato className="text-right" cosa="Errore medio assoluto sui mesi misurati." come="Media dei valori assoluti degli errori.">Errore medio</ThSpiegato>
              <ThSpiegato className="text-right" cosa="Scarto medio con il segno: se il forecast tende a stare sopra (+) o sotto (−)." come="Media degli errori con il segno.">Tende a</ThSpiegato>
              <ThSpiegato cosa="Alta, media o bassa secondo le soglie dichiarate qui sopra.">Affidabilità</ThSpiegato>
            </tr></thead>
            <tbody>{affidabilita.map((a) => (
              <tr key={a.ds} className={a.ds === "Totale" ? "font-semibold" : ""}>
                <td>{a.ds}</td>
                {[...new Set(erroriMese.map((e) => e.mese))].sort().map((m) => {
                  const xs = a.ds === "Totale" ? erroriMese.filter((e) => e.mese === m) : erroriMese.filter((e) => e.mese === m && e.ds === a.ds);
                  const e = xs.length ? erroreMese({ mese: m, ds: a.ds, previsto: xs.reduce((t, x) => t + x.previsto, 0), reale: xs.reduce((t, x) => t + x.reale, 0) }) : null;
                  return <td key={m} className={`text-right font-mono ${e !== null && Math.abs(e) > SOGLIE_AFFIDABILITA.media ? "text-warn" : ""}`} title={xs.length ? `previsto ${eur(xs.reduce((t, x) => t + x.previsto, 0))} €, fatturato ${eur(xs.reduce((t, x) => t + x.reale, 0))} €` : "mese non misurato"}>{e === null ? "—" : `${segno(Math.round(e * 10) / 10)}%`}</td>;
                })}
                <td className="text-right font-mono">{a.mae === null ? "—" : `${a.mae.toLocaleString("it-IT")}%`}</td>
                <td className="text-right font-mono">{a.scarto === null ? "—" : `${segno(a.scarto)}%`}</td>
                <td><span className={LIV[a.livello]} title={a.perche}>{LIV_T[a.livello]}</span></td>
              </tr>
            ))}</tbody>
          </table></div>
          <p className="mt-1 text-xs text-ink-muted">Il perché di ogni giudizio è nel riquadro che compare passandoci sopra. In arancione i mesi con un errore oltre il {SOGLIE_AFFIDABILITA.media}%. Qui si guarda mese per mese, in euro: l&apos;errore di ogni settimana è in <Link className="underline" href="/fatture-amazon/forecast?scheda=confronto">Previsto e fatturato</Link>, quello con 1, 2 o 3 settimane di anticipo nello <Link className="underline" href="/fatture-amazon/forecast/storico#precisione">Storico forecast</Link>.</p>
        </Esplodi></div>
      )}
      {scostamento && scostamento.righe.length > 0 && (
        <div className="mt-2"><Esplodi dentro id="scostamento" titolo={`${MESI[Number(scostamento.mese.slice(5))][0].toUpperCase()}${MESI[Number(scostamento.mese.slice(5))].slice(1)}: perché il fatturato si scosta dal forecast`} riassunto={(() => { const s = scostamento.righe.reduce((a, x) => a + x.scostamento, 0); return <>Nelle settimane già fatturate: <b>{s > 0 ? "+" : ""}{eur(s)} €</b> rispetto al previsto.</>; })()}>
          <h3 className="font-semibold">Effetto rotte ed effetto prezzo<Guida cosa={"Nelle settimane del mese già fatturate, quanto il fatturato si scosta dal forecast di inizio mese e da cosa viene."} da={"il forecast com'era il giorno prima del mese e le fatture già arrivate"} come={"Scostamento = fatturato − previsto (rotte ed extra previsti). Effetto rotte = (rotte fatturate − rotte previste) × € per rotta previsto. Effetto prezzo = (€ per rotta fatturato − € per rotta previsto) × rotte fatturate. € per rotta con gli extra. I due effetti sommati fanno lo scostamento."} perche={"Per sapere se il mese va diverso dal previsto perché si fanno più o meno rotte o perché Amazon paga di più o di meno ogni rotta."} /></h3>
          <p className="text-xs text-ink-muted">Settimane fatturate dal {scostamento.dal ? scostamento.dal.split("-").reverse().join("/") : "—"}; la settimana a cavallo con il mese prima conta per intero.</p>
          <div className="mt-2 overflow-x-auto"><table className="table-base text-sm">
            <thead><tr>
              <ThSpiegato cosa="La station.">DS</ThSpiegato>
              <ThSpiegato className="text-right" cosa="Rotte del forecast nelle settimane già fatturate.">Rotte previste</ThSpiegato>
              <ThSpiegato className="text-right" cosa="Rotte in fattura nelle stesse settimane.">Rotte fatturate</ThSpiegato>
              <ThSpiegato className="text-right" cosa="Fatturato − previsto, rotte ed extra previsti." come="+ = si è fatturato più del previsto.">Scostamento €</ThSpiegato>
              <ThSpiegato className="text-right" cosa="La parte dovuta al numero di rotte." come="(rotte fatturate − previste) × € per rotta previsto.">Effetto rotte €</ThSpiegato>
              <ThSpiegato className="text-right" cosa="La parte dovuta al prezzo per rotta (extra compresi)." come="(€ per rotta fatturato − previsto) × rotte fatturate.">Effetto prezzo €</ThSpiegato>
            </tr></thead>
            <tbody>
              {scostamento.righe.map((x) => <tr key={x.ds}><td>{x.ds}</td><td className="text-right font-mono">{eur(x.rotteP)}</td><td className="text-right font-mono">{eur(x.rotteR)}</td><td className="text-right font-mono">{segno(x.scostamento)}</td><td className="text-right font-mono">{segno(x.effettoRotte)}</td><td className="text-right font-mono">{segno(x.effettoPrezzo)}</td></tr>)}
              {(() => { const t = (k: "rotteP" | "rotteR" | "scostamento" | "effettoRotte" | "effettoPrezzo") => scostamento.righe.reduce((a, x) => a + x[k], 0); return <tr className="font-semibold"><td>Totale</td><td className="text-right font-mono">{eur(t("rotteP"))}</td><td className="text-right font-mono">{eur(t("rotteR"))}</td><td className="text-right font-mono">{segno(t("scostamento"))}</td><td className="text-right font-mono">{segno(t("effettoRotte"))}</td><td className="text-right font-mono">{segno(t("effettoPrezzo"))}</td></tr>; })()}
            </tbody>
          </table></div>
        </Esplodi></div>
      )}
    </section>
  );
}
