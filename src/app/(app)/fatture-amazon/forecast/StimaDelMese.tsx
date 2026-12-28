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
const LIV_T = { alta: "molto", media: "abbastanza", bassa: "poco", nd: "non si sa" } as const;
const mBreve = (m: string) => `${["gen", "feb", "mar", "apr", "mag", "giu", "lug", "ago", "set", "ott", "nov", "dic"][Number(m.slice(5, 7)) - 1]} ${m.slice(2, 4)}`;
const segno = (x: number) => `${x > 0 ? "+" : ""}${x.toLocaleString("it-IT", { maximumFractionDigits: 1, useGrouping: "always" })}`;

const MESI = ["", "gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];
const eur = (x: number) => (Math.round(x) || 0).toLocaleString("it-IT", { useGrouping: "always" });
const pct = (x: number) => `${(x * 100).toLocaleString("it-IT", { maximumFractionDigits: 0, useGrouping: "always" })} %`;

/** Stima del fatturato del mese: fatturato già arrivato + previsto dal forecast per il resto, per DS. */
/** `solo` = la station scelta in testa: numeri, mesi, intervallo ed errore sono i suoi (titolare 28/12/2026). */
export function StimaDelMese({ stima: tutte, affidabilita = [], erroriMese = [], scostamento: scostamentoTutte, solo = null }: { solo?: string | null; stima: RigaStimaMese[]; affidabilita?: Affidabilita[]; erroriMese?: ErroreMese[]; scostamento?: DatiForecast["scostamento"] }) {
  const stima = solo ? tutte.filter((x) => x.ds === solo) : tutte, chi = solo ?? "Totale", affMostrate = solo ? affidabilita.filter((a) => a.ds === solo) : affidabilita;
  const scostamento = scostamentoTutte && solo ? { ...scostamentoTutte, righe: scostamentoTutte.righe.filter((x) => x.ds === solo) } : scostamentoTutte;
  const aff = (d: string) => affidabilita.find((a) => a.ds === d);
  const meseCorrente = new Date().toISOString().slice(0, 7);
  const mesi = [...new Set(stima.map((x) => x.mese))];
  const ds = [...new Set(stima.map((x) => x.ds))];
  const nessunFatturato = !stima.some((x) => x.fatturato);
  // la sintesi in testa: un numero per mese, il resto si apre (titolare 18/12/2026: prima il recap, poi «esplodere»)
  const sintesi = mesi.map((m) => {
    const del = stima.filter((x) => x.mese === m), s = (k: "fatturato" | "previsto" | "previstoPagato" | "totale") => del.reduce((a, x) => a + x[k], 0);
    const T = s("totale"), F = s("fatturato"), PP = s("previstoPagato");
    const fascia = affidabilita.length && m >= meseCorrente ? intervallo(F + PP, s("previsto") - PP, aff(chi)?.mae ?? null) : null;
    const prima = del.some((x) => x.annoPrima !== null) ? del.reduce((a, x) => a + (x.annoPrima ?? 0), 0) : null;
    return { m, nome: `${MESI[Number(m.slice(5))][0].toUpperCase()}${MESI[Number(m.slice(5))].slice(1)} ${m.slice(0, 4)}`, T, F, fascia, prima, senza: del.reduce((a, x) => a + x.giorniSenza, 0), buchi: { station: del.filter((x) => x.giorniSenza > 0).length, su: del.length, giorni: Math.max(0, ...del.map((x) => x.giorniSenza)) } };
  });
  // in testa il mese in corso e quello dopo: il mese passato è già quasi tutto in fattura e sta nell'elenco sotto
  const testa = sintesi.filter((s) => s.m >= meseCorrente).slice(0, 2), resto = sintesi.filter((s) => !testa.includes(s)), primo = testa[0] ?? sintesi[0];
  // `senza` somma i giorni di tutte le station: «77 giorni» su un mese di 31 sembrava un errore, quindi si dice quanti per station
  const buchi = (b: { station: number; su: number; giorni: number }) => { const g = b.giorni === 1 ? "manca un giorno" : `mancano ${b.station > 1 ? "fino a " : ""}${b.giorni} giorni`; return b.su === 1 ? g : `${b.station === b.su ? "a ogni station" : b.station === 1 ? "a una station" : `a ${b.station} station`} ${g}`; };
  return (
    <section className="card p-4 md:p-5" aria-label="Stima del fatturato del mese">
      <h2 className="mb-1 text-[19px] font-semibold">Stima del fatturato del mese{solo ? `, ${solo}` : ""}<Guida cosa={"Per ogni station quanto dovresti fatturare nel mese: la parte già in fattura più quella prevista per i giorni che mancano."} da={"le fatture Amazon arrivate e l'ultimo file di Amazon con le rotte previste"} come={"Totale stimato = fatturato + previsto. Il previsto vale solo per le settimane non ancora in fattura; una settimana a cavallo di due mesi si divide per giorni."} perche={"Per sapere prima della fine del mese dove chiuderà il fatturato."} /></h2>
      <p className="mb-3 text-sm"><a className="text-brand underline" href="#rotte-mese">Quante rotte faremo e quanti furgoni servono, mese per mese ↓</a></p>
      <div className="mb-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
        {testa.map((s) => (
          <a key={s.m} href={`#mese-${s.m}`} className="min-w-0 rounded-control border border-line bg-surface p-4 hover:bg-surface-sunken">
            <span className="block text-sm text-ink-muted">{s.nome}, mese intero (stima)</span>
            <span className="block text-[32px] font-semibold leading-tight tracking-tight">{eur(s.T)} €</span>
            <span className="block text-sm">{s.T && s.F > 0 ? <><b>{pct(s.F / s.T)}</b> già in fattura</> : "ancora niente in fattura"}{s.fascia ? <> · tra {eur(s.fascia.basso)} e {eur(s.fascia.alto)} €</> : null}</span>
            {s.prima ? <span className="block text-xs text-ink-muted">Un anno prima {eur(s.prima)} € ({((s.T - s.prima) / s.prima * 100).toLocaleString("it-IT", { maximumFractionDigits: 1, signDisplay: "always", useGrouping: "always" })} %)</span> : null}
            {s.senza > 0 && <span className="mt-1 block text-xs text-warn">Stima incompleta: {buchi(s.buchi)}, lì non ci sono né fatture né rotte previste.</span>}
          </a>
        ))}
      </div>
      {resto.length > 0 && (
        <ul className="mb-4 flex flex-col text-sm">
          {resto.map((s) => (
            <li key={s.m} className="border-t border-line first:border-t-0"><a href={`#mese-${s.m}`} className="flex flex-wrap items-baseline gap-x-3 py-2 hover:bg-surface">
              <span className="w-32 text-ink-muted">{s.nome}</span><b className="font-mono">{eur(s.T)} €</b>
              {s.senza > 0 && <span className="text-xs text-warn">incompleta: {buchi(s.buchi)}</span>}
            </a></li>
          ))}
        </ul>
      )}
      {primo && primo.T > 0 && (
        <figure className="mb-4">
          <figcaption className="mb-2 text-sm font-semibold">{solo ? `${solo}, mese per mese` : `${primo.nome}, station per station`}</figcaption>
          <BarrePezzi formato="euro" largoNome={solo ? 72 : 56} descrizione={solo ? `Stima di ${solo} mese per mese: già in fattura e previsto.` : `Stima di ${primo.nome} per station: già in fattura e previsto.`} serie={[{ nome: "Già in fattura", colore: COLORI.blu }, { nome: "Previsto", colore: COLORI.grigio }]}
            righe={solo ? sintesi.filter((s) => !s.senza).map((s) => ({ nome: mBreve(s.m), parti: [s.F, s.T - s.F] })) : ds.map((d) => { const x = stima.find((y) => y.mese === primo.m && y.ds === d); return { nome: d, parti: [x?.fatturato ?? null, x?.previsto ?? null] }; })} />
        </figure>
      )}
      {nessunFatturato && <p className="mb-3 rounded-control bg-warn-soft px-4 py-3 text-sm text-warn">Manca lo storico delle fatture, quindi la stima è solo il previsto. Si carica in <Link className="underline" href="/fatture-amazon/allinea#storico">Controllo con il tuo file</Link>.</p>}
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
            ["Già in fattura", (d) => pct(r(d).quotaCerta), T ? pct(F / T) : "—"],
            ["Giorni senza dati", (d) => String(r(d).giorniSenza), ""],
            ...(affidabilita.length && m >= meseCorrente ? [
              ["Tra quanto e quanto (± errore medio)", (d: string) => { const i = intervallo(r(d).fatturato + r(d).previstoPagato, r(d).previsto - r(d).previstoPagato, aff(d)?.mae ?? null); return i ? `${eur(i.basso)}–${eur(i.alto)}` : "—"; }, (() => { const i = intervallo(F + tot("previstoPagato"), tot("previsto") - tot("previstoPagato"), aff(chi)?.mae ?? null); return i ? `${eur(i.basso)}–${eur(i.alto)}` : "—"; })()] as [string, (d: string) => string, string],
              ["Quanto fidarsi delle rotte previste", (d: string) => LIV_T[aff(d)?.livello ?? "nd"], LIV_T[aff(chi)?.livello ?? "nd"]] as [string, (d: string) => string, string],
            ] : []),
            ...(apTot !== null ? [["Stesso mese, un anno prima", (d: string) => eur(r(d).annoPrima ?? 0), eur(apTot)] as [string, (d: string) => string, string],
              ["In più o in meno di un anno prima", (d: string) => { const a = r(d).annoPrima; return a ? `${((r(d).totale - a) / a * 100).toLocaleString("it-IT", { maximumFractionDigits: 1, signDisplay: "always", useGrouping: "always" })} %` : "—"; }, apTot ? `${((T - apTot) / apTot * 100).toLocaleString("it-IT", { maximumFractionDigits: 1, signDisplay: "always", useGrouping: "always" })} %` : "—"] as [string, (d: string) => string, string]] : []),
          ];
          return (
            <Esplodi key={m} dentro id={`mese-${m}`} titolo={`${sintesi.find((s) => s.m === m)?.nome ?? m}: voce per voce${solo ? "" : " e station per station"}`} riassunto={<>{eur(T)} € stimati{T ? <> · {pct(F / T)} già in fattura</> : null}</>}>
              <p className="mb-2 text-sm"><BadgeDato info={{ stato: "stima", periodo: `${MESI[Number(m.slice(5))]} ${m.slice(0, 4)}`, fonte: "fatture arrivate più rotte previste da Amazon per i giorni che mancano", nota: "Non è il fatturato: è la stima del mese intero." }} /></p>
              <div className="overflow-x-auto"><table className="table-base text-sm">
                <thead><tr><th>Voce</th>{ds.map((d) => <th key={d} className="text-right">{d}</th>)}{!solo && <th className="text-right">Totale</th>}</tr></thead>
                <tbody>{righe.map(([l, f, t]) => <tr key={l} className={l === "Totale stimato" ? "font-semibold" : ""}><td>{l}</td>{ds.map((d) => <td key={d} className={`text-right font-mono ${l === "Giorni senza dati" && r(d).giorniSenza ? "bg-warn-soft text-warn" : ""}`}>{f(d)}</td>)}{!solo && <td className="text-right font-mono">{t}</td>}</tr>)}</tbody>
              </table></div>
            </Esplodi>
          );
        })}
        <Esplodi dentro titolo="Come si calcola la stima" riassunto="Fatture arrivate, più il previsto per i giorni che mancano">
      <p className="text-sm text-ink-muted">
        <b>Fatturato</b>: tutte le voci delle fatture arrivate. <b>Previsto</b>: le rotte previste da Amazon per le settimane che la station non ha ancora in fattura, senza premi e voci una tantum.
        Per i giorni già passati valgono le <b>rotte che Amazon paga (Harmony)</b>: quella parte è già quasi certa.{" "}
        <b>Giorni senza dati</b>: né fatture né rotte Next previste. Lì la stima è incompleta.
      </p>
        </Esplodi>
      </div>
      {affidabilita.length > 0 && (
        <div className="mt-2"><Esplodi dentro id="affidabilita" titolo="Quanto ci si può fidare di questa stima" riassunto={<><b>{aff(chi)?.livello === undefined || aff(chi)?.livello === "nd" ? "Non si sa ancora" : LIV_T[aff(chi)!.livello][0].toUpperCase() + LIV_T[aff(chi)!.livello].slice(1)}</b>{aff(chi)?.mae != null ? <>: errore medio nei mesi passati {aff(chi)!.mae!.toLocaleString("it-IT", { maximumFractionDigits: 1, useGrouping: "always" })}%</> : null}</>}>
          <h3 className="font-semibold">Quanto ci abbiamo preso nei mesi passati<Guida cosa={"Di quanto si è sbagliato nei mesi chiusi, station per station."} da={"le rotte previste da Amazon il giorno prima che il mese cominciasse e le fatture del mese"} come={`Errore % = (previsto − fatturato) ÷ fatturato, su rotte ed extra (senza premi e voci una tantum). Ci si può fidare molto fino al ${SOGLIE_AFFIDABILITA.alta}% di errore medio, abbastanza fino al ${SOGLIE_AFFIDABILITA.media}%, poco oltre; servono almeno ${MESI_MINIMI} mesi.`} perche={"Un numero senza il suo errore sembra più preciso di quello che è."} /></h3>
          <div className="mt-2 overflow-x-auto"><table className="table-base text-sm">
            <thead><tr>
              <ThSpiegato cosa="La station; Totale = tutte insieme.">Station</ThSpiegato>
              {[...new Set(erroriMese.map((e) => e.mese))].sort().map((m) => <ThSpiegato key={m} className="text-right" cosa={`Di quanto si è sbagliato a ${mBreve(m)}.`} come="+ = si era previsto troppo; − = troppo poco.">{mBreve(m)}</ThSpiegato>)}
              <ThSpiegato className="text-right" cosa="Di quanto si sbaglia in media, in più o in meno.">Errore medio</ThSpiegato>
              <ThSpiegato className="text-right" cosa="Se di solito si prevede troppo (+) o troppo poco (−)." come="Media degli errori con il loro segno.">Di solito</ThSpiegato>
              <ThSpiegato cosa="Molto, abbastanza o poco, secondo l'errore medio.">Fidarsi</ThSpiegato>
            </tr></thead>
            <tbody>{affMostrate.map((a) => (
              <tr key={a.ds} className={a.ds === "Totale" ? "font-semibold" : ""}>
                <td>{a.ds}</td>
                {[...new Set(erroriMese.map((e) => e.mese))].sort().map((m) => {
                  const xs = a.ds === "Totale" ? erroriMese.filter((e) => e.mese === m) : erroriMese.filter((e) => e.mese === m && e.ds === a.ds);
                  const e = xs.length ? erroreMese({ mese: m, ds: a.ds, previsto: xs.reduce((t, x) => t + x.previsto, 0), reale: xs.reduce((t, x) => t + x.reale, 0) }) : null;
                  return <td key={m} className={`text-right font-mono ${e !== null && Math.abs(e) > SOGLIE_AFFIDABILITA.media ? "text-warn" : ""}`} title={xs.length ? `previsto ${eur(xs.reduce((t, x) => t + x.previsto, 0))} €, fatturato ${eur(xs.reduce((t, x) => t + x.reale, 0))} €` : "mese non misurato"}>{e === null ? "—" : `${segno(Math.round(e * 10) / 10)}%`}</td>;
                })}
                <td className="text-right font-mono">{a.mae === null ? "—" : `${a.mae.toLocaleString("it-IT", { useGrouping: "always" })}%`}</td>
                <td className="text-right font-mono">{a.scarto === null ? "—" : `${segno(a.scarto)}%`}</td>
                <td><span className={LIV[a.livello]} title={a.perche}>{LIV_T[a.livello]}</span></td>
              </tr>
            ))}</tbody>
          </table></div>
          <p className="mt-1 text-xs text-ink-muted">In arancione i mesi con un errore oltre il {SOGLIE_AFFIDABILITA.media}%. Settimana per settimana è in <Link className="underline" href="/fatture-amazon/forecast?scheda=confronto">Previsto e fatturato</Link>.</p>
        </Esplodi></div>
      )}
      {scostamento && scostamento.righe.length > 0 && (
        <div className="mt-2"><Esplodi dentro id="scostamento" titolo={`${MESI[Number(scostamento.mese.slice(5))][0].toUpperCase()}${MESI[Number(scostamento.mese.slice(5))].slice(1)}: perché si fattura più o meno del previsto`} riassunto={(() => { const s = scostamento.righe.reduce((a, x) => a + x.scostamento, 0); return <>Nelle settimane già in fattura: <b>{eur(Math.abs(s))} € {s < 0 ? "in meno" : "in più"}</b> del previsto</>; })()}>
          <h3 className="font-semibold">Per il numero di rotte o per il prezzo?<Guida cosa={"Nelle settimane già in fattura, di quanto si è fatturato in più o in meno del previsto e perché."} da={"le rotte previste il giorno prima del mese e le fatture arrivate"} come={"Per le rotte = (rotte fatturate − previste) × € per rotta previsto. Per il prezzo = (€ per rotta fatturato − previsto) × rotte fatturate. Le due parti sommate danno la differenza."} perche={"Per sapere se il mese va diverso dal previsto perché si fanno più o meno rotte o perché Amazon paga di più o di meno ogni rotta."} /></h3>
          <p className="text-xs text-ink-muted">Settimane in fattura dal {scostamento.dal ? scostamento.dal.split("-").reverse().join("/") : "—"}; la settimana a cavallo con il mese prima conta per intero.</p>
          <div className="mt-2 overflow-x-auto"><table className="table-base text-sm">
            <thead><tr>
              <ThSpiegato cosa="La station.">Station</ThSpiegato>
              <ThSpiegato className="text-right" cosa="Rotte previste da Amazon nelle settimane già in fattura.">Rotte previste</ThSpiegato>
              <ThSpiegato className="text-right" cosa="Rotte in fattura nelle stesse settimane.">Rotte fatturate</ThSpiegato>
              <ThSpiegato className="text-right" cosa="Fatturato − previsto." come="+ = si è fatturato più del previsto.">Differenza €</ThSpiegato>
              <ThSpiegato className="text-right" cosa="La parte dovuta al numero di rotte." come="(rotte fatturate − previste) × € per rotta previsto.">Per le rotte €</ThSpiegato>
              <ThSpiegato className="text-right" cosa="La parte dovuta al prezzo per rotta, extra compresi." come="(€ per rotta fatturato − previsto) × rotte fatturate.">Per il prezzo €</ThSpiegato>
            </tr></thead>
            <tbody>
              {scostamento.righe.map((x) => <tr key={x.ds}><td>{x.ds}</td><td className="text-right font-mono">{eur(x.rotteP)}</td><td className="text-right font-mono">{eur(x.rotteR)}</td><td className="text-right font-mono">{segno(x.scostamento)}</td><td className="text-right font-mono">{segno(x.effettoRotte)}</td><td className="text-right font-mono">{segno(x.effettoPrezzo)}</td></tr>)}
              {!solo && (() => { const t = (k: "rotteP" | "rotteR" | "scostamento" | "effettoRotte" | "effettoPrezzo") => scostamento.righe.reduce((a, x) => a + x[k], 0); return <tr className="font-semibold"><td>Totale</td><td className="text-right font-mono">{eur(t("rotteP"))}</td><td className="text-right font-mono">{eur(t("rotteR"))}</td><td className="text-right font-mono">{segno(t("scostamento"))}</td><td className="text-right font-mono">{segno(t("effettoRotte"))}</td><td className="text-right font-mono">{segno(t("effettoPrezzo"))}</td></tr>; })()}
            </tbody>
          </table></div>
        </Esplodi></div>
      )}
    </section>
  );
}
