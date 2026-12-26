import Link from "next/link";
import { PageHeader } from "@/components/ui";
import { Guida } from "@/components/Guida";
import { ThSpiegato } from "@/components/ThSpiegato";
import { Esplodi } from "@/components/Esplodi";
import { BarrePezzi } from "@/components/panoramica/Grafici";
import { COLORI } from "@/components/panoramica/colori";
import { oggiRoma, requireGiro } from "@/lib/portale-sync/server";
import { incentiviPeak } from "@/lib/incentivi/peak";
import { STATI_RICORSO } from "@/domain/incentivi/stati";
import { inParole, kpi, nomeFonte, nomeLinea } from "@/domain/incentivi/vista";
import { settimanaScritta } from "@/lib/mesi";
import { FormCrCorrezione, FormRegole, FormRicorso } from "./Moduli";
import { addGiorni } from "@/lib/costo-pacco/periods";

export const dynamic = "force-dynamic";
export const metadata = { title: "Premi di Natale da Amazon — FleetDSP" };

const eur = (n: number | null | undefined) => (n === null || n === undefined ? "—" : `${Math.round(n).toLocaleString("it-IT", { useGrouping: "always" })} €`);
const segno = (n: number | null | undefined) => (n === null || n === undefined ? "—" : `${n > 0 ? "+" : ""}${Math.round(n).toLocaleString("it-IT", { useGrouping: "always" })} €`);
const gm = (d: string | null | undefined) => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)}` : "—");
const gma = (d: string | null | undefined) => (d ? d.split("-").reverse().join("/") : "—");
const COLORE: Record<string, string> = {
  OK: "text-ok", "Pagato in meno: valuta ricorso": "text-danger font-semibold", "Fattura mancante": "text-danger", "Pagato in più: controlla rotte": "text-warn",
  "P1 non ancora pagato": "text-warn", "Dati rotte provvisori": "text-warn", "In attesa di fattura": "text-ink-muted", "Stima: rotte non fatturate": "text-ink-muted",
};
/** Una fila di collegamenti che sul telefono sta su una riga e scorre, senza allargare la pagina. */
const FILA = "flex items-center gap-1.5 overflow-x-auto py-1 [scrollbar-width:none] print:hidden max-sm:flex-nowrap sm:flex-wrap [&::-webkit-scrollbar]:hidden";
const pill = (attivo: boolean) => `inline-flex min-h-10 shrink-0 items-center whitespace-nowrap rounded-full border px-3.5 py-1 text-sm font-semibold ${attivo ? "border-brand bg-brand-light text-brand" : "border-[#d5dbe3] bg-surface-raised text-ink hover:border-brand hover:text-brand"}`;

/** Un numero grande della testa: tutto il riquadro porta alla sezione che lo spiega (un collegamento a una sezione chiusa la apre). */
function Numero({ etichetta, valore, sotto, href, tono = "" }: { etichetta: string; valore: string; sotto?: React.ReactNode; href: string; tono?: string }) {
  return (
    <a href={href} className="min-w-0 break-words rounded-control border border-line bg-surface p-3 hover:bg-surface-sunken">
      <span className="block text-xs font-semibold leading-snug text-ink-muted">{etichetta}</span>
      <span className={`block text-[26px] font-semibold leading-tight tracking-tight tabular-nums ${tono}`}>{valore}</span>
      {sotto && <span className="block text-xs text-ink-muted">{sotto}</span>}
    </a>
  );
}

export default async function IncentiviPeakPage({ searchParams }: { searchParams: Promise<{ ds?: string; ordine?: string }> }) {
  const user = await requireGiro();
  const { ds: dsQ, ordine: ordineQ } = await searchParams;
  const oggi = oggiRoma();
  const x = await incentiviPeak(oggi);
  const p = x.parametri, k = x.kpi;
  const dsTutte = [...new Set(x.righe.map((r) => r.ds))].sort();
  const ds = dsQ && dsTutte.includes(dsQ) ? dsQ : undefined;
  const righe = x.righe.filter((r) => !ds || r.ds === ds);
  // recap per DS: ordine scelto (titolare 16/12/2026: anagrafico o dal più grande) e il perché
  const ORDINI = { stima: "Stima a fine stagione", pagato: "Pagato finora", anagrafico: "Dalla A alla Z" } as const;
  const ordine = (ordineQ && ordineQ in ORDINI ? ordineQ : "stima") as keyof typeof ORDINI;
  const recapDs = [...x.recapDs].sort((a, b) => ordine === "anagrafico" ? a.ds.localeCompare(b.ds) : ordine === "pagato" ? b.pagato - a.pagato || a.ds.localeCompare(b.ds) : b.stagione - a.stagione || a.ds.localeCompare(b.ds));
  const perche = new Map(x.perche.map((q) => [q.ds, q]));
  const fattureDi = (d: string) => x.fattureIncentivo.filter((f) => f.ds === d);
  // il registro si apre dalla prima settimana pagata di questo Peak: le fatture «Incentivo stagionale» dei Peak passati restano fuori
  const daPeak = x.fattureIncentivo.reduce((m, f) => (!m || f.settimana < m ? f.settimana : m), "");
  const base = x.stress.find((s) => s.nome === "Base");
  const meno = x.stressStima.find((s) => s.nome === "Rotte -10%"), piu = x.stressStima.find((s) => s.nome === "Rotte +10%"), baseStima = x.stressStima.find((s) => s.nome === "Base");
  // la fascia della stagione intera: gli stessi due scenari dello stress test (e della Dashboard dell'Excel)
  const stagMeno = x.stress.find((s) => s.nome === "Rotte -10%"), stagPiu = x.stress.find((s) => s.nome === "Rotte +10%");
  const url = (o: { ds?: string; ordine?: string }, ancora = "") => { const q = new URLSearchParams(Object.entries({ ds: ds ?? "", ordine: ordineQ && ordineQ in ORDINI ? ordineQ : "", ...o }).filter(([, v]) => v)).toString(); return `/incentivi-peak${q ? `?${q}` : ""}${ancora}`; };
  // totali del recap per DS: servono alla riga dei totali, ai riassunti delle sezioni e ai totali della verifica
  const T = x.recapDs.reduce((t, r) => ({ pagato: t.pagato + r.pagato, calcolatoPagato: t.calcolatoPagato + r.calcolatoPagato, delta: t.delta + r.delta, stima: t.stima + r.stima, stagione: t.stagione + r.stagione, p1: t.p1 + r.p1, p2: t.p2 + r.p2 }), { pagato: 0, calcolatoPagato: 0, delta: 0, stima: 0, stagione: 0, p1: 0, p2: 0 });
  // con una DS scelta il riassunto della verifica conta solo le sue righe (stessa funzione dei numeri in testa)
  const kVista = ds ? kpi(righe, oggi) : k;
  const nRighe = (n: number) => `${n} ${n === 1 ? "riga" : "righe"}`;
  const totVerifica = ds ? x.recapDs.find((r) => r.ds === ds) ?? null : T;
  const calcolo = x.calcolo.filter((c) => !ds || c.ds === ds);
  const nessunPagato = k.settimanaPagataFinoA === null, nessunaFattura = !x.righe.some((r) => r.fonte === "fattura");
  const settimane = (n: number) => `${n} ${n === 1 ? "settimana" : "settimane"}`;
  const avvisiAlti = x.avvisi.filter((a) => a.livello === "alto").length, avvisiMedi = x.avvisi.filter((a) => a.livello === "medio").length;
  const controlliDaGuardare = [x.nonRiconosciute.length, x.scartate.length, x.settimaneProvvisorie.length].filter(Boolean).length;
  const scadenza = k.primaScadenza ? `prima scadenza ${gma(k.primaScadenza)} (${k.giorniAllaScadenza === 0 ? "oggi" : `tra ${k.giorniAllaScadenza} giorni`})` : k.senzaScadenza ? "della fattura manca la data, quindi non so entro quando" : "nessun ricorso aperto";
  return (
    <div className="flex flex-col gap-5">
      <PageHeader pagina="/incentivi-peak" title="Premi di Natale da Amazon" subtitle="Quanto ci spetta per le rotte in più di Natale, quanto Amazon ha pagato e cosa contestare." />

      {(k.righeDaContestare > 0 || k.fattureMancanti > 0) && (
        <a href="#verifica" className="rounded-control bg-danger-soft px-4 py-2.5 text-sm text-danger hover:underline">
          {k.righeDaContestare > 0 && <>Da contestare <b>{eur(k.daContestare)}</b> in {settimane(k.righeDaContestare)}: {scadenza}. </>}
          {k.fattureMancanti > 0 && <>{k.fattureMancanti === 1 ? "Una fattura incentivo non è arrivata" : `${k.fattureMancanti} fatture incentivo non sono arrivate`}. </>}
          <b>Vedi quali</b>{" "}
          <span aria-hidden>›</span>
        </a>
      )}

      <section className="card p-4 text-sm md:p-5" aria-label="La stagione in breve">
        <h2 className="mb-2 text-[19px] font-semibold">La stagione in breve<Guida
          cosa="Quanto vale la stagione, quanto Amazon ha già pagato e cosa resta da guardare."
          da="Le rotte: dalle fatture settimanali, poi da Harmony e dal giro del portale, poi dalle rotte previste. Il pagato: dalle fatture «Incentivo stagionale»."
          come={`P1 + P2 per settimana (da domenica a sabato), station e tipo di rotta, con le regole di Amazon. Il pagato si confronta solo con le settimane già pagate; «OK» se la differenza è entro ${p.sogliaEsitoEuro} €. Il ricorso va fatto entro ${p.giorniRicorso} giorni dalla data della fattura. La stima rifà il conto anche con il 10% di rotte in meno e in più.`}
          perche="Per sapere se Amazon ci ha pagato tutto e contestare prima che scada il termine." /></h2>
        <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
          <Numero href="#verifica" etichetta="Pagato da Amazon finora" valore={nessunPagato ? "—" : eur(k.pagato)}
            sotto={nessunPagato ? "ancora nessuna fattura incentivo" : <>fino alla settimana dal {gm(k.settimanaPagataFinoA)} · doveva pagare {eur(k.calcolatoFatturato)} · differenza <b className={k.deltaFatturato < -p.sogliaEsitoEuro ? "text-danger" : ""}>{segno(k.deltaFatturato)}</b></>} />
          <Numero href="#calcolo" etichetta="Ci spetta per le rotte già in fattura" valore={nessunaFattura ? "—" : eur(k.consuntivo)}
            sotto={nessunaFattura ? "nessuna settimana tutta in fattura" : "calcolato dal sito, pagato e no"} />
          <Numero href="#stress" etichetta="Stima a fine stagione" valore={eur(k.stagione)}
            sotto={<>{stagMeno && stagPiu ? <>tra <b>{eur(stagMeno.totale)}</b> e <b>{eur(stagPiu.totale)}</b> con il 10% di rotte in meno o in più · </> : null}{eur(k.stima)} su rotte non ancora in fattura</>} />
          <Numero href="#verifica" etichetta="Da contestare" valore={k.righeDaContestare ? eur(k.daContestare) : "niente"} tono={k.righeDaContestare ? "text-danger" : "text-ok"}
            sotto={<>{scadenza}{k.righeScadute ? ` · scaduti ${eur(k.scaduti)} (${k.righeScadute})` : ""}</>} />
        </div>
        <a href="#verifica" className="mt-2 block rounded-control py-1 text-sm text-ink-muted hover:bg-surface-sunken">
          Fatture incentivo: <b className={k.fattureMancanti ? "text-danger" : "text-ink"}>{k.fattureMancanti ? (k.fattureMancanti === 1 ? "1 mancante" : `${k.fattureMancanti} mancanti`) : "nessuna mancante"}</b> · {k.inAttesa} in attesa{k.provvisorie ? ` · ${k.provvisorie} con rotte provvisorie` : ""}
          <span aria-hidden className="ml-1">›</span>
        </a>

        {recapDs.length > 0 && (
          <figure className="mt-4">
            <figcaption className="mb-2 text-sm font-semibold">Stima a fine stagione, station per station</figcaption>
            <BarrePezzi formato="euro" descrizione="Premio stimato a fine stagione per station: la parte delle settimane già pagate e quella non ancora pagata."
              serie={[{ nome: "Settimane già pagate", colore: COLORI.blu }, { nome: "Non ancora pagato", colore: COLORI.grigio }]}
              righe={recapDs.map((r) => ({ nome: r.ds, parti: [r.stagione - r.stima, r.stima], href: url({ ds: r.ds }, "#verifica"), dopo: r.settimanePagate ? `pagato ${eur(r.pagato)}` : "niente pagato", nota: `${r.ds}: stima a fine stagione ${eur(r.stagione)}, di cui ${eur(r.stima)} non ancora pagato. Pagato da Amazon finora ${eur(r.pagato)}. Tocca per vedere le sue settimane.` }))} />
          </figure>
        )}
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line pt-3 text-xs text-ink-muted">
          <a className="btn-secondary" href="/api/incentivi-peak/excel">Scarica in Excel</a>
          <span>Importi senza IVA. Ordine delle station: {ORDINI[ordine]} (<a className="underline" href="#per-ds">cambia</a>).</span>
        </div>
      </section>

      {x.avvisi.length > 0 && (
        <Esplodi id="avvisi" titolo={`Avvisi (${x.avvisi.length})`} riassunto={<>{avvisiAlti} {avvisiAlti === 1 ? "importante" : "importanti"} · {avvisiMedi} da guardare · {x.avvisi.length - avvisiAlti - avvisiMedi} sui cambi di livello vicini</>}>
          <ul className="flex flex-col gap-1 text-sm">{x.avvisi.map((a, i) => (
            <li key={i} className={a.livello === "alto" ? "text-danger" : a.livello === "medio" ? "text-warn" : "text-ink-muted"}>{inParole(a.testo)}</li>
          ))}</ul>
        </Esplodi>
      )}

      <Esplodi id="per-ds" titolo="Station per station" riassunto={<>Pagato <b>{eur(T.pagato)}</b> · doveva essere {eur(T.calcolatoPagato)} · non ancora pagato {eur(T.stima)}</>}>
        <p className="mb-1 text-sm text-ink-muted">Quanto ha preso ogni station, quanto doveva prendere e quanto vale ancora.<Guida
          cosa="Il premio che Amazon ha già pagato a ogni station, quello che avrebbe dovuto pagare e quello che manca."
          da="Fatture «Incentivo stagionale» per il pagato; calcolo del sito per il resto."
          come={`Differenza = pagato − calcolato sulle stesse settimane. Non ancora pagato = settimane che Amazon deve ancora pagare, anche se le rotte sono già in fattura. % = pagato sul fatturato della station nelle stesse settimane${x.periodoPagato ? ` (dal ${gm(x.periodoPagato.da)} al ${gm(addGiorni(x.periodoPagato.a, 6))})` : ""}, premi esclusi.`}
          perche="Per vedere chi porta di più e dove Amazon ha pagato meno del dovuto." /></p>
        <nav aria-label="Ordine delle station" className={`mb-2 ${FILA}`}>
          <span className="mr-1 shrink-0 text-xs font-semibold uppercase tracking-wide text-ink-muted">Ordine</span>
          {Object.entries(ORDINI).map(([o, v]) => <Link key={o} href={url({ ordine: o }, "#per-ds")} className={pill(ordine === o)} aria-current={ordine === o ? "true" : undefined} scroll={false}>{v}</Link>)}
        </nav>
        <div className="overflow-x-auto">
          <table className="table-base text-sm">
            <thead><tr>
              <ThSpiegato cosa="La station scritta in fattura (qui DVN5, DVN6 e DLZ3 sono separate).">Station</ThSpiegato>
              <ThSpiegato cosa="Pagato da Amazon finora." da="fatture «Incentivo stagionale»" come="% = pagato ÷ fatturato della station nelle stesse settimane, senza premi.">Pagato</ThSpiegato>
              <ThSpiegato cosa="Calcolato dal sito sulle settimane già pagate." come="P1 + P2 con le regole della stagione.">Calcolato</ThSpiegato>
              <ThSpiegato cosa="Pagato − calcolato sulle stesse settimane." come="Negativo = Amazon ha pagato meno.">Differenza</ThSpiegato>
              <ThSpiegato cosa="Il premio delle settimane che Amazon non ha ancora pagato." come="Calcolo del sito, non è un importo di Amazon.">Non ancora pagato</ThSpiegato>
              <ThSpiegato cosa="Il premio di tutta la stagione, settimane pagate e no." come="Calcolato delle settimane pagate + non ancora pagato.">Stagione</ThSpiegato>
              <ThSpiegato cosa="Le due parti del premio: P1 su tutte le rotte valide, P2 sulle rotte in più di quelle di partenza.">P1 · P2</ThSpiegato>
              <ThSpiegato cosa="Perché la station prende tanto o poco: rotte di partenza (baseline) alte, o poche rotte." come="Si guardano le Next nei giorni del P2: rotte al giorno contro rotte di partenza. Vale il motivo più lontano dalla station a metà classifica." da="calcolo del sito">Perché</ThSpiegato>
            </tr></thead>
            <tbody>{recapDs.map((r) => (
              <tr key={r.ds}>
                <td><Link className="underline" href={url({ ds: r.ds }, "#verifica")}>{r.ds}</Link></td>
                <td className="tabular-nums"><Link href={`/fatture-amazon/registro?incentivi=1&ds=${r.ds}${daPeak ? `&da=${daPeak}` : ""}`} className="font-bold hover:underline" title={fattureDi(r.ds).length ? `${fattureDi(r.ds).length} fatture «Incentivo stagionale»:\n${fattureDi(r.ds).map((f) => `${f.numero.replace("INV-IT3JDBF-", "")} · settimana dal ${gm(f.settimana)} · ${eur(f.importo)}`).join("\n")}` : "Ancora nessuna fattura incentivo"}>{eur(r.pagato)}</Link><span className="block text-xs text-ink-muted">{fattureDi(r.ds).length} fatture</span>{x.fatturatoDs[r.ds] ? <span className="block text-xs text-ink-muted">{(r.pagato / x.fatturatoDs[r.ds] * 100).toLocaleString("it-IT", { maximumFractionDigits: 1, useGrouping: "always" })}% del fatturato</span> : null}<span className="block text-xs text-ink-muted">{settimane(r.settimanePagate)}</span></td>
                <td className="tabular-nums">{eur(r.calcolatoPagato)}</td>
                <td className={`tabular-nums ${r.delta < -p.sogliaEsitoEuro ? "text-danger" : r.delta > p.sogliaEsitoEuro ? "text-warn" : ""}`}>{segno(r.delta)}{r.daContestare ? <span className="block text-xs text-danger">{eur(r.daContestare)} da contestare</span> : null}</td>
                <td className="tabular-nums text-ink-muted">{r.stima ? eur(r.stima) : "—"}{r.settimaneAperte ? <span className="block text-xs">{settimane(r.settimaneAperte)}</span> : null}</td>
                <td className="tabular-nums">{eur(r.stagione)}</td>
                <td className="tabular-nums text-xs">{eur(r.p1)} · {eur(r.p2)}</td>
                <td className={`text-xs ${perche.get(r.ds)?.motivo === "baseline" || perche.get(r.ds)?.motivo === "rotte" ? "text-warn" : "text-ink-muted"}`}>{perche.get(r.ds)?.frase ?? "—"}</td>
              </tr>
            ))}</tbody>
            <tfoot><tr className="font-semibold">
              <td>Totale</td>
              <td className="tabular-nums">{eur(T.pagato)}</td>
              <td className="tabular-nums">{eur(T.calcolatoPagato)}</td>
              <td className="tabular-nums">{segno(T.delta)}</td>
              <td className="tabular-nums">{eur(T.stima)}</td>
              <td className="tabular-nums">{eur(T.stagione)}</td>
              <td className="tabular-nums text-xs">{eur(T.p1)} · {eur(T.p2)}</td>
              <td></td>
            </tr></tfoot>
          </table>
        </div>
      </Esplodi>

      <Esplodi id="verifica" titolo="Amazon ha pagato il giusto? Settimana per settimana" riassunto={<>{ds ? `${ds}: ` : ""}{nRighe(righe.length)} · {kVista.righeDaContestare ? <b>{eur(kVista.daContestare)} da contestare in {settimane(kVista.righeDaContestare)}</b> : "niente da contestare"} · {kVista.fattureMancanti ? (kVista.fattureMancanti === 1 ? "1 fattura mancante" : `${kVista.fattureMancanti} fatture mancanti`) : "nessuna fattura mancante"} · {kVista.inAttesa} in attesa</>}>
        <p className="mb-1 text-sm text-ink-muted">Quanto doveva pagare Amazon, quanto ha pagato e cosa fare.<Guida
          cosa="Per ogni settimana e station: il premio calcolato dal sito, quello pagato da Amazon, la differenza, cosa fare e a che punto è il ricorso."
          da="Fatture «Incentivo stagionale» e fatture settimanali; per le settimane non ancora in fattura Harmony, giro del portale e rotte previste."
          come={`P1 e P2 possono arrivare con due fatture: si sommano. OK entro ${p.sogliaEsitoEuro} €. Pagato in meno: ricorso entro ${p.giorniRicorso} giorni dalla data della fattura. Pagato in più: forse mancano rotte nelle fatture settimanali. Fattura mancante: non è arrivata entro 3 settimane.`}
          perche={`Un pagato in meno va contestato entro ${p.giorniRicorso} giorni.`} /></p>
        <nav aria-label="Scegli la station" className={`mb-2 ${FILA}`}>
          <span className="mr-1 shrink-0 text-xs font-semibold uppercase tracking-wide text-ink-muted">Station</span>
          <Link className={pill(!ds)} aria-current={!ds ? "true" : undefined} href={url({ ds: "" }, "#verifica")} scroll={false}>Tutte</Link>
          {dsTutte.map((d) => <Link key={d} className={pill(ds === d)} aria-current={ds === d ? "true" : undefined} href={url({ ds: d }, "#verifica")} scroll={false}>{d}</Link>)}
        </nav>
        <div className="overflow-x-auto">
          <table className="table-base text-sm">
            <thead><tr>
              <ThSpiegato cosa="Settimana di Amazon (da domenica a sabato) e station della fattura.">Settimana</ThSpiegato>
              <ThSpiegato cosa="P1: 12 € per ogni rotta Next e 7 € per ogni Same day, nei giorni del P1 con l'affidabilità (CR) al 100%.">P1</ThSpiegato>
              <ThSpiegato cosa="P2: le rotte in più di quelle di partenza (baseline), pagate secondo il livello." come="Rotte in più × € del livello; metà prezzo nei giorni con l'affidabilità (CR) sotto il 100%.">P2</ThSpiegato>
              <ThSpiegato cosa="Pagato da Amazon nelle fatture incentivo della settimana." da="righe «Incentivo stagionale»">Pagato</ThSpiegato>
              <ThSpiegato cosa="Pagato − calcolato." come="Negativo = Amazon ha pagato meno del dovuto.">Differenza</ThSpiegato>
              <ThSpiegato cosa="Com'è andata e cosa fare.">Esito</ThSpiegato>
              <ThSpiegato cosa="Le fatture della settimana ed entro quando si può fare ricorso." come="Se della fattura manca la data, la scadenza non si sa.">Fatture · scadenza</ThSpiegato>
              <ThSpiegato cosa="Cosa si è deciso: contestata, non contestata, chiusa.">Ricorso</ThSpiegato>
            </tr></thead>
            <tbody>{righe.map((r) => (
              <tr key={`${r.inizio}${r.ds}`}>
                <td>{settimanaScritta(r.settimana)}, dal {gm(r.inizio)} · <b>{r.ds}</b></td>
                <td className="tabular-nums">{eur(r.calcolatoP1)}</td><td className="tabular-nums">{eur(r.calcolatoP2)}</td>
                <td className="tabular-nums">{eur(r.pagato)}</td>
                <td className={`tabular-nums ${r.delta !== null && Math.abs(r.delta) > p.sogliaEsitoEuro ? (r.delta < 0 ? "text-danger" : "text-warn") : ""}`}>{segno(r.delta)}{r.rotteEquivalentiDelta !== null && Math.abs(r.delta ?? 0) > p.sogliaEsitoEuro ? <span className="block text-xs text-ink-muted">≈ {Math.abs(r.rotteEquivalentiDelta).toLocaleString("it-IT", { maximumFractionDigits: 1, useGrouping: "always" })} rotte</span> : null}</td>
                <td className={r.scaduto ? "text-ink-muted" : COLORE[r.esito] ?? ""}>{r.stato && r.stato !== "aperta" && r.esito !== "OK" ? <span className="text-ink-muted line-through">{r.esito}</span> : r.scaduto ? "Pagato in meno: ricorso scaduto" : r.esito}{r.note.length > 0 && <span className="block text-xs text-ink-muted">{inParole(r.note.join(". "))}</span>}</td>
                <td className="text-xs">{r.fatture.length ? r.fatture.map((f, i) => <span key={f}>{i ? ", " : ""}<Link className="underline" href={`/fatture-amazon/registro/${encodeURIComponent(f)}`}>{f.replace("INV-IT3JDBF-", "")}</Link></span>) : "—"}{r.scadenzaRicorso ? <span className="block">ricorso entro {gma(r.scadenzaRicorso)}</span> : r.pagato !== null ? <span className="block text-ink-muted">data non nota</span> : <span className="block text-ink-muted">attesa entro {gma(r.dataFatturaAttesa)}</span>}</td>
                <td>{r.pagato !== null && (r.esito !== "OK" || r.stato) ? <FormRicorso inizio={r.inizio} ds={r.ds} stato={r.stato} note={r.notaStato} /> : <span className="text-xs text-ink-muted">{r.stato ? STATI_RICORSO[r.stato] : "—"}</span>}</td>
              </tr>
            ))}</tbody>
            {totVerifica && (
              <tfoot><tr className="font-semibold">
                <td>Totale{ds ? ` ${ds}` : ""}</td>
                <td className="tabular-nums">{eur(totVerifica.p1)}</td><td className="tabular-nums">{eur(totVerifica.p2)}</td>
                <td className="tabular-nums">{eur(totVerifica.pagato)}</td>
                <td className="tabular-nums">{segno(totVerifica.delta)}<span className="block text-xs font-normal text-ink-muted">sulle settimane pagate</span></td>
                <td colSpan={3} className="text-xs font-normal text-ink-muted">P1 e P2 di tutte le settimane; pagato e differenza solo di quelle già pagate.</td>
              </tr></tfoot>
            )}
          </table>
        </div>
      </Esplodi>

      {x.livelli.length > 0 && (
        <Esplodi id="livelli" titolo="Settimane a poche rotte da un cambio di livello" riassunto={<>{x.livelli.filter((l) => l.su !== null && l.su <= 10).length} a 10 rotte o meno dal livello sopra · {x.livelli.filter((l) => l.giu !== null && l.giu <= 10).length} a 10 rotte o meno dal livello sotto</>}>
          <p className="mb-2 text-sm text-ink-muted">Da questa settimana in avanti: dove poche rotte in più o in meno cambiano il premio.<Guida
            cosa="Le settimane in cui poche rotte in più fanno salire di livello il P2, o poche in meno lo fanno scendere."
            da="Rotte fatte fino a ieri e rotte previste per i giorni dopo."
            come="Il livello dipende da quante rotte al giorno si fanno sopra quelle di partenza (baseline). Gli euro sono indicativi: valgono con l'affidabilità (CR) al 100%."
            perche="Qui accettare o rifiutare qualche rotta in più può valere migliaia di euro." /></p>
          <div className="overflow-x-auto">
            <table className="table-base text-sm">
              <thead><tr>
                <ThSpiegato cosa="Settimana di Amazon (da domenica a sabato), station e tipo di rotta.">Settimana</ThSpiegato>
                <ThSpiegato cosa="Il livello del P2 con le rotte di adesso.">Livello</ThSpiegato>
                <ThSpiegato cosa="Rotte in più nella settimana per salire di un livello, e quanto vale (circa).">Per salire</ThSpiegato>
                <ThSpiegato cosa="Rotte che basta perdere per scendere di un livello, e quanto si perde (circa).">Per scendere</ThSpiegato>
                <ThSpiegato cosa="Da dove vengono le rotte della settimana.">Rotte</ThSpiegato>
              </tr></thead>
              <tbody>{x.livelli.map((l) => (
                <tr key={`${l.inizio}${l.chiave}`}>
                  <td>{settimanaScritta(l.settimana)}, dal {gm(l.inizio)} · {nomeLinea(l.chiave)}</td><td className="tabular-nums">{l.livello}</td>
                  <td className="tabular-nums">{l.su !== null && l.su <= 10 ? <b>{l.su} rotte → {segno(l.valoreSu)}</b> : l.su ?? "—"}</td>
                  <td className="tabular-nums">{l.giu !== null && l.giu <= 10 ? <b className="text-warn">{l.giu} rotte → {segno(l.valoreGiu)}</b> : l.giu ?? "—"}</td>
                  <td>{nomeFonte(l.fonte)}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>

        </Esplodi>
      )}

      <Esplodi id="previsione" titolo="Quanto deve ancora arrivare" riassunto={baseStima && meno && piu ? <>Su rotte non ancora in fattura: <b>{eur(baseStima.totale)}</b>, tra {eur(meno.totale)} e {eur(piu.totale)} con il 10% di rotte in meno o in più</> : <>{settimane(x.previsione.length)} non ancora pagate</>}>
        <p className="mb-2 text-sm text-ink-muted">Le settimane che Amazon non ha ancora pagato. È una stima.<Guida
          cosa="Le settimane non ancora pagate da Amazon: quanto valgono, e quanto se le rotte fossero il 10% in meno o in più."
          da="Fatture già arrivate, poi Harmony e giro del portale, poi le rotte previste da Amazon."
          come="Stesso calcolo P1 + P2, rifatto con il 10% di rotte in meno e in più. Il premio va a gradini: si muove molto più delle rotte."
          perche="Per sapere tra quanto e quanto può andare." /></p>
        {baseStima && meno && piu && <p className="mb-2">Su rotte non ancora in fattura: <b>{eur(baseStima.totale)}</b>, tra <b>{eur(meno.totale)}</b> (10% di rotte in meno) e <b>{eur(piu.totale)}</b> (10% in più).</p>}
        <div className="overflow-x-auto">
          <table className="table-base text-sm">
            <thead><tr>
              <ThSpiegato cosa="Settimana che Amazon non ha ancora pagato.">Settimana</ThSpiegato>
              <ThSpiegato cosa="Il premio stimato con le rotte fatte e quelle previste.">Stima</ThSpiegato>
              <ThSpiegato cosa="Lo stesso conto con il 10% di rotte in meno.">Rotte −10%</ThSpiegato>
              <ThSpiegato cosa="Lo stesso conto con il 10% di rotte in più.">Rotte +10%</ThSpiegato>
            </tr></thead>
            <tbody>{x.previsione.map((s) => <tr key={s.inizio}><td>dal {gma(s.inizio)}</td><td className="tabular-nums">{eur(s.base)}</td><td className="tabular-nums">{eur(s.meno10)}</td><td className="tabular-nums">{eur(s.piu10)}</td></tr>)}</tbody>
            {x.previsione.length > 0 && (
              <tfoot><tr className="font-semibold">
                <td>Totale</td>
                <td className="tabular-nums">{eur(x.previsione.reduce((t, s) => t + s.base, 0))}</td>
                <td className="tabular-nums">{eur(x.previsione.reduce((t, s) => t + s.meno10, 0))}</td>
                <td className="tabular-nums">{eur(x.previsione.reduce((t, s) => t + s.piu10, 0))}</td>
              </tr></tfoot>
            )}
          </table>
        </div>
        <p className="mt-2 text-xs text-ink-muted">Il totale è più alto della frase sopra: conta anche le settimane già in fattura che Amazon non ha ancora pagato.</p>
      </Esplodi>

      <Esplodi id="calcolo" titolo="Il calcolo passo per passo" riassunto={<>{ds ? `${ds}: ` : ""}{nRighe(calcolo.length)} · P1 {eur(calcolo.reduce((t, c) => t + c.p1, 0))} · P2 {eur(calcolo.reduce((t, c) => t + c.p2, 0))}</>}>
        <p className="mb-2 text-sm text-ink-muted">Da quali rotte nasce ogni euro.<Guida
          cosa="Per ogni settimana, station e tipo di rotta: giorni lavorati, rotte, media al giorno, rotte di partenza, livello, rotte in più, P1 e P2."
          da="Rotte dalle fatture settimanali; dove mancano da Harmony e dal giro del portale; per i giorni futuri le rotte previste."
          come="P1 = rotte valide × importo, nei giorni del P1. P2 = rotte in più di quelle di partenza (baseline) × prezzo del livello. Il livello viene dal fattore: media al giorno − rotte di partenza, arrotondata."
          perche="Per rifare a mano il conto di una settimana quando il pagato non torna." /></p>
        <div className="overflow-x-auto">
          <table className="table-base text-xs">
            <thead><tr>
              <ThSpiegato cosa="Settimana, station e tipo di rotta.">Settimana</ThSpiegato>
              <ThSpiegato cosa="Giorni del P2 con rotte, e rotte della settimana.">Giorni · rotte</ThSpiegato>
              <ThSpiegato cosa="Media al giorno, rotte di partenza (baseline), fattore (media − rotte di partenza) e livello.">Media · partenza · fattore · livello</ThSpiegato>
              <ThSpiegato cosa="Rotte in più di quelle di partenza, nei giorni con l'affidabilità (CR) al 100% e sotto.">Rotte in più</ThSpiegato>
              <ThSpiegato cosa="P1 e P2 della riga.">P1 · P2</ThSpiegato>
              <ThSpiegato cosa="Da dove vengono le rotte.">Rotte</ThSpiegato>
            </tr></thead>
            <tbody>{calcolo.map((c) => (
              <tr key={`${c.inizio}${c.chiave}`}>
                <td>{settimanaScritta(c.settimana)} · {nomeLinea(c.chiave)}</td><td className="tabular-nums">{c.giorniLavorati} · {c.rotteSettimana}</td>
                <td className="tabular-nums">{c.media} · {c.baseline ?? "—"} · {c.fattore ?? "—"} · L{c.livello}</td>
                <td className="tabular-nums">{c.incrementaliCr100}{c.incrementaliCrSotto ? ` + ${c.incrementaliCrSotto} (CR sotto)` : ""}</td>
                <td className="tabular-nums">{eur(c.p1)} · {eur(c.p2)}</td><td>{nomeFonte(c.fonte)}{c.avvisi.length ? <span className="block text-ink-muted">{inParole(c.avvisi.join(". "))}</span> : null}</td>
              </tr>
            ))}</tbody>
            {calcolo.length > 0 && (
              <tfoot><tr className="font-semibold">
                <td>Totale{ds ? ` ${ds}` : ""}</td>
                <td className="tabular-nums">{calcolo.reduce((t, c) => t + c.giorniLavorati, 0)} · {calcolo.reduce((t, c) => t + c.rotteSettimana, 0).toLocaleString("it-IT", { useGrouping: "always" })}</td>
                <td></td>
                <td className="tabular-nums">{calcolo.reduce((t, c) => t + c.incrementaliCr100, 0).toLocaleString("it-IT", { useGrouping: "always" })}{calcolo.some((c) => c.incrementaliCrSotto) ? ` + ${calcolo.reduce((t, c) => t + c.incrementaliCrSotto, 0).toLocaleString("it-IT", { useGrouping: "always" })} (CR sotto)` : ""}</td>
                <td className="tabular-nums">{eur(calcolo.reduce((t, c) => t + c.p1, 0))} · {eur(calcolo.reduce((t, c) => t + c.p2, 0))}</td>
                <td></td>
              </tr></tfoot>
            )}
          </table>
        </div>
      </Esplodi>

      <Esplodi id="stress" titolo="E se le rotte cambiano del 10%? Controlli e dati che mancano" riassunto={<>{stagMeno && stagPiu ? <>10% in meno: {eur(stagMeno.totale)} · 10% in più: {eur(stagPiu.totale)} · </> : null}{controlliDaGuardare ? `${controlliDaGuardare} ${controlliDaGuardare === 1 ? "controllo" : "controlli"} da guardare` : "controlli a posto"} · {x.datiMancanti.length === 1 ? "manca un dato" : x.datiMancanti.length ? `mancano ${x.datiMancanti.length} dati` : "nessun dato che manca"}</>}>
        <p className="mb-2 text-sm text-ink-muted">Quanto cambia il premio se cambia una cosa sola.<Guida
          cosa="Il premio della stagione rifatto con ipotesi diverse: rotte, affidabilità (CR), regole non ancora confermate."
          da="Stesse rotte e regole della pagina."
          come="Ogni riga rifà tutto il calcolo cambiando una cosa sola. Differenza e % sono rispetto alla prima riga."
          perche="Per capire quanto fidarsi del numero e cosa ci fa perdere soldi." /></p>
        <div className="overflow-x-auto">
          <table className="table-base text-sm" data-tabella-intera>
            <thead><tr>
              <ThSpiegato cosa="L'ipotesi, e cosa cambia.">Ipotesi</ThSpiegato>
              <ThSpiegato cosa="Il premio di tutta la stagione con quell'ipotesi (P1 + P2).">Totale</ThSpiegato>
              <ThSpiegato cosa="Quanto cambia rispetto alla prima riga." come={`Totale − ${eur(base?.totale)}.`}>Differenza</ThSpiegato>
            </tr></thead>
            <tbody>{x.stress.map((s) => <tr key={s.nome}><td>{s.nome}<span className="block text-xs text-ink-muted">{s.descrizione}</span></td><td className="tabular-nums">{eur(s.totale)}</td><td className="tabular-nums">{s.nome === "Base" ? "—" : `${segno(s.delta)} (${s.deltaPct > 0 ? "+" : ""}${s.deltaPct}%)`}</td></tr>)}</tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-ink-muted">Senza totale: ogni riga è la stessa stagione con un&apos;ipotesi diversa.</p>
        <h3 className="mt-4 font-semibold">Controlli</h3>
        <ul className="list-disc pl-5 text-sm">
          <li className={x.nonRiconosciute.length ? "text-danger" : "text-ok"}>Tipi di rotta che il sito non conosce: {x.nonRiconosciute.length ? x.nonRiconosciute.join(", ") : "nessuno"}.</li>
          <li className={x.scartate.length ? "text-warn" : "text-ok"}>Righe delle rotte previste lasciate fuori: {x.scartate.length ? x.scartate.join(", ") : "nessuna"}.</li>
          <li className={x.settimaneProvvisorie.length ? "text-warn" : "text-ok"}>Fatture settimanali in revisione: {x.settimaneProvvisorie.length ? x.settimaneProvvisorie.map((s) => `${s.ds} dal ${gm(s.inizio)}`).join(", ") : "nessuna"}.</li>
          <li>Giorni nel calcolo: {x.fonti.fattura} da fattura, {x.fonti.portale} da Harmony o dal giro del portale, {x.fonti.forecast} previsti, {x.fonti.manuale} corretti a mano. Fatture complete per tutte le station fino al {gma(x.consuntivoFinoA)}.</li>
          <li>Regole{x.regoleDalDb ? "" : " non ancora salvate nel sito"}: fine del P2 {gma(p.p2.a)}, affidabilità (CR) del P1 {p.regolaCrP1}, arrotondamento {p.arrotondamento === "matematico" ? "matematico" : `per ${p.arrotondamento}`}. Giorni di CR inseriti: {x.crInseriti}.</li>
        </ul>
        <h3 className="mt-4 font-semibold">Dati che mancano</h3>
        {x.datiMancanti.length ? <ul className="list-disc pl-5 text-sm">{x.datiMancanti.map((m) => <li key={m}>{inParole(m)}</li>)}</ul> : <p className="text-sm text-ok">✓ Nessuno.</p>}
      </Esplodi>

      <Esplodi id="regole" titolo="Come funziona il premio, in breve" riassunto={<>P1 dal {gma(p.p1.da)} al {gma(p.p1.a)} · P2 dal {gma(p.p2.da)} al {gma(p.p2.a)}</>}>
        <p className="text-sm">{p.nome}. <b>P1</b>, dal {gma(p.p1.da)} al {gma(p.p1.a)}: una cifra fissa per ogni rotta valida. <b>P2</b>, dal {gma(p.p2.da)} al {gma(p.p2.a)}: le rotte in più di quelle di partenza (baseline), diverse per ogni station. Più ne facciamo in un giorno, più Amazon paga ognuna.</p>
        <p className="mt-2 text-sm text-ink-muted">Le fatture incentivo arrivano circa due settimane dopo. Se Amazon paga oltre {p.sogliaEsitoEuro} € in meno si può fare ricorso, entro {p.giorniRicorso} giorni dalla data della fattura.</p>
      </Esplodi>

      {user.superAdmin && (
        <Esplodi id="impostazioni" titolo="Impostazioni: regole, affidabilità (CR) e correzioni" riassunto={<>Fine del P2 {gma(p.p2.a)} · «OK» entro {p.sogliaEsitoEuro} € · giorni di CR inseriti: {x.crInseriti}</>}>
          <p className="mb-2 text-sm text-ink-muted">Vale l&apos;ultima modifica; quelle di prima restano. Fine del P2 e regola della CR del P1 aspettano la conferma di Amazon.</p>
          <div className="text-sm"><FormRegole p2Fine={p.p2.a} regolaCrP1={p.regolaCrP1} arrotondamento={p.arrotondamento} soglia={p.sogliaEsitoEuro} baseline={p.baseline} /></div>
          <div className="mt-4 text-sm"><FormCrCorrezione /></div>
        </Esplodi>
      )}
    </div>
  );
}
