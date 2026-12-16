import Link from "next/link";
import { PageHeader } from "@/components/ui";
import { Guida } from "@/components/Guida";
import { ThSpiegato } from "@/components/ThSpiegato";
import { oggiRoma, requireGiro } from "@/lib/portale-sync/server";
import { incentiviPeak } from "@/lib/incentivi/peak";
import { STATI_RICORSO } from "@/domain/incentivi/stati";
import { FormCrCorrezione, FormRegole, FormRicorso } from "./Moduli";
import { addGiorni } from "@/lib/costo-pacco/periods";

export const dynamic = "force-dynamic";
export const metadata = { title: "Incentivi Peak — FleetDSP" };

const eur = (n: number | null | undefined) => (n === null || n === undefined ? "—" : `${Math.round(n).toLocaleString("it-IT")} €`);
const segno = (n: number | null | undefined) => (n === null || n === undefined ? "—" : `${n > 0 ? "+" : ""}${Math.round(n).toLocaleString("it-IT")} €`);
const gm = (d: string | null | undefined) => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)}` : "—");
const gma = (d: string | null | undefined) => (d ? d.split("-").reverse().join("/") : "—");
const COLORE: Record<string, string> = {
  OK: "text-ok", "Pagato in meno: valuta ricorso": "text-danger font-semibold", "Fattura mancante": "text-danger", "Pagato in più: controlla rotte": "text-warn",
  "P1 non ancora pagato": "text-warn", "Dati rotte provvisori": "text-warn", "In attesa di fattura": "text-ink-muted", "Stima: rotte non fatturate": "text-ink-muted",
};

export default async function IncentiviPeakPage({ searchParams }: { searchParams: Promise<{ ds?: string; ordine?: string }> }) {
  const user = await requireGiro();
  const { ds, ordine: ordineQ } = await searchParams;
  const oggi = oggiRoma();
  const x = await incentiviPeak(oggi);
  const p = x.parametri, k = x.kpi;
  const righe = x.righe.filter((r) => !ds || r.ds === ds);
  const dsTutte = [...new Set(x.righe.map((r) => r.ds))].sort();
  // recap per DS: ordine scelto (titolare 16/12/2026: anagrafico o dal più grande) e il perché
  const ORDINI = { stima: "Stimato a fine Peak", pagato: "Pagato finora", anagrafico: "Anagrafico (A-Z)" } as const;
  const ordine = (ordineQ && ordineQ in ORDINI ? ordineQ : "stima") as keyof typeof ORDINI;
  const recapDs = [...x.recapDs].sort((a, b) => ordine === "anagrafico" ? a.ds.localeCompare(b.ds) : ordine === "pagato" ? b.pagato - a.pagato || a.ds.localeCompare(b.ds) : b.stagione - a.stagione || a.ds.localeCompare(b.ds));
  const perche = new Map(x.perche.map((q) => [q.ds, q]));
  const fattureDi = (d: string) => x.fattureIncentivo.filter((f) => f.ds === d);
  // il registro si apre dalla prima settimana pagata di questo Peak: le fatture «Incentivo stagionale» dei Peak passati restano fuori
  const daPeak = x.fattureIncentivo.reduce((m, f) => (!m || f.settimana < m ? f.settimana : m), "");
  const base = x.stress.find((s) => s.nome === "Base");
  const meno = x.stressStima.find((s) => s.nome === "Rotte -10%"), piu = x.stressStima.find((s) => s.nome === "Rotte +10%"), baseStima = x.stressStima.find((s) => s.nome === "Base");
  return (
    <div className="flex flex-col gap-5">
      <PageHeader eyebrow="Soldi · Amazon" title="Incentivi Peak" subtitle={`${p.nome}: P1 (rotte idonee) dal ${gma(p.p1.da)} al ${gma(p.p1.a)}, P2 (rotte incrementali) dal ${gma(p.p2.da)} al ${gma(p.p2.a)}. Il sito li calcola da solo con fatture, Harmony, giro del portale e forecast, li confronta con quanto ha pagato Amazon e dice cosa contestare ed entro quando.`} />

      <section className="card p-4 text-sm md:p-5">
        <h2 className="mb-3 text-[19px] font-semibold">La stagione in breve<Guida
          cosa="Quanto vale il Peak per il sito, quanto ha già pagato Amazon e cosa resta da guardare."
          da="Righe delle fatture settimanali (rotte), fatture «Incentivo stagionale» (pagato), Harmony e giro (giorni non fatturati), forecast in uso (settimane future), CR e correzioni inserite qui."
          come={`Calcolo P1 + P2 per settimana Amazon (domenica–sabato), DS e linea, con le regole della stagione (libreria del kit). Il confronto con il pagato si fa solo sulle settimane già fatturate; «OK» se la differenza è entro ${p.sogliaEsitoEuro} €. Ricorso entro ${p.giorniRicorso} giorni dall'emissione della fattura incentivo.`}
          perche="Per sapere se Amazon ci ha pagato tutto, quanto vale ancora il Peak e dove contestare prima che scada il termine." /></h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <a href="#verifica" className="rounded-control border border-line p-3 hover:bg-surface-2"><span className="block text-xs text-ink-muted">Incentivo della stagione</span><b className="text-xl tabular-nums">{eur(k.stagione)}</b><span className="block text-xs text-ink-muted">{eur(k.consuntivo)} da fatture + {eur(k.stima)} stima</span></a>
          <a href="#verifica" className="rounded-control border border-line p-3 hover:bg-surface-2"><span className="block text-xs text-ink-muted">Pagato da Amazon</span><b className="text-xl tabular-nums">{eur(k.pagato)}</b><span className="block text-xs text-ink-muted">calcolato sulle stesse settimane {eur(k.calcolatoFatturato)} · fino alla settimana del {gm(k.settimanaPagataFinoA)}</span></a>
          <a href="#verifica" className="rounded-control border border-line p-3 hover:bg-surface-2"><span className="block text-xs text-ink-muted">Pagato − calcolato</span><b className={`text-xl tabular-nums ${k.deltaFatturato < -p.sogliaEsitoEuro ? "text-danger" : ""}`}>{segno(k.deltaFatturato)}</b><span className="block text-xs text-ink-muted">sulle settimane già fatturate</span></a>
          <a href="#verifica" className="rounded-control border border-line p-3 hover:bg-surface-2"><span className="block text-xs text-ink-muted">Da contestare</span><b className={`text-xl tabular-nums ${k.daContestare ? "text-danger" : "text-ok"}`}>{k.righeDaContestare ? eur(k.daContestare) : "niente"}</b><span className="block text-xs text-ink-muted">{k.primaScadenza ? `prima scadenza ${gma(k.primaScadenza)} (${k.giorniAllaScadenza === 0 ? "oggi" : `tra ${k.giorniAllaScadenza} giorni`})` : k.senzaScadenza ? `${k.senzaScadenza} senza data di emissione` : "nessun ricorso aperto"}{k.righeScadute ? ` · scaduti ${eur(k.scaduti)} (${k.righeScadute})` : ""}</span></a>
          <a href="#verifica" className="rounded-control border border-line p-3 hover:bg-surface-2"><span className="block text-xs text-ink-muted">Fatture incentivo</span><b className={`text-xl tabular-nums ${k.fattureMancanti ? "text-danger" : ""}`}>{k.fattureMancanti ? `${k.fattureMancanti} mancanti` : "nessuna mancante"}</b><span className="block text-xs text-ink-muted">{k.inAttesa} in attesa (arrivano 2 settimane dopo){k.provvisorie ? ` · ${k.provvisorie} con rotte provvisorie` : ""}</span></a>
        </div>
        {x.avvisi.length > 0 && (
          <ul className="mt-3 flex flex-col gap-1">{x.avvisi.slice(0, 12).map((a, i) => (
            <li key={i} className={a.livello === "alto" ? "text-danger" : a.livello === "medio" ? "text-warn" : "text-ink-muted"}>{a.testo}</li>
          ))}</ul>
        )}
        <p className="mt-3"><a className="btn-secondary" href="/api/incentivi-peak/excel">Scarica Excel con le formule</a></p>
      </section>

      <section id="per-ds" className="card scroll-mt-20 p-4 text-sm md:p-5">
        <h2 className="mb-2 text-[19px] font-semibold">Incentivo per DS<Guida
          cosa="Quanto incentivo Peak ha preso ogni DS da Amazon, quanto ne avrebbe dovuto prendere secondo il calcolo e quanto vale ancora."
          da="Fatture «Incentivo stagionale» (pagato) e calcolo del sito (P1 + P2) sulle rotte di fatture, Harmony, giro e forecast."
          come={`Pagato = somma delle fatture incentivo della DS. Differenza = pagato − calcolato sulle stesse settimane. Stima = calcolato delle settimane non ancora pagate. % = pagato sul fatturato della DS nelle settimane già pagate${x.periodoPagato ? ` (dal ${gm(x.periodoPagato.da)} al ${gm(addGiorni(x.periodoPagato.a, 6))})` : ""}, incentivi esclusi.`}
          perche="Per vedere chi porta più incentivo e dove Amazon ha pagato meno del dovuto." /></h2>
        <p className="mb-2 flex flex-wrap gap-2 text-xs">In ordine di: {Object.entries(ORDINI).map(([k, v]) => <Link key={k} href={`/incentivi-peak?ordine=${k}#per-ds`} className={ordine === k ? "font-semibold" : "underline"} scroll={false}>{v}</Link>)}</p>
        <div className="overflow-x-auto">
          <table className="table-base text-sm">
            <thead><tr>
              <ThSpiegato cosa="DS della fattura (DVN5, DVN6 e DLZ3 separate).">DS</ThSpiegato>
              <ThSpiegato cosa="Incentivo pagato da Amazon finora." da="fatture «Incentivo stagionale»" come="% = pagato ÷ fatturato della DS nelle stesse settimane, senza incentivi.">Pagato</ThSpiegato>
              <ThSpiegato cosa="Calcolato dal sito sulle settimane già pagate." come="P1 + P2 con le regole della stagione.">Calcolato</ThSpiegato>
              <ThSpiegato cosa="Pagato − calcolato sulle stesse settimane." come="Negativo = Amazon ha pagato meno.">Differenza</ThSpiegato>
              <ThSpiegato cosa="Incentivo delle settimane non ancora pagate (fatturate in attesa, giro, forecast)." come="Calcolo del sito: è una stima.">Stima</ThSpiegato>
              <ThSpiegato cosa="Incentivo calcolato di tutta la stagione, settimane pagate e no." come="Calcolato delle settimane pagate + stima.">Stagione</ThSpiegato>
              <ThSpiegato cosa="Di cui P1 (rotte idonee) e P2 (rotte incrementali), calcolati.">P1 · P2</ThSpiegato>
              <ThSpiegato cosa="Perché la DS prende tanto o poco: baseline alta o poche rotte." come="Linea next day, giorni del P2: rotte al giorno, baseline e rotte in più al giorno. Sotto la mediana delle DS, il motivo principale è il più lontano dalla mediana tra rapporto rotte ÷ baseline (baseline alta) e rotte al giorno (poche rotte)." da="calcolo del sito">Perché</ThSpiegato>
            </tr></thead>
            <tbody>{recapDs.map((r) => (
              <tr key={r.ds}>
                <td><Link className="underline" href={`/incentivi-peak?ds=${r.ds}#verifica`}>{r.ds}</Link></td>
                <td className="tabular-nums"><Link href={`/fatture-amazon/registro?incentivi=1&ds=${r.ds}${daPeak ? `&da=${daPeak}` : ""}`} className="font-bold hover:underline" title={fattureDi(r.ds).length ? `${fattureDi(r.ds).length} fatture «Incentivo stagionale»:\n${fattureDi(r.ds).map((f) => `${f.numero.replace("INV-IT3JDBF-", "")} · settimana dal ${gm(f.settimana)} · ${eur(f.importo)}`).join("\n")}\nClic: apri il registro filtrato` : "Nessuna fattura incentivo"}>{eur(r.pagato)}</Link><span className="block text-xs text-ink-muted">{fattureDi(r.ds).length} fatture</span>{x.fatturatoDs[r.ds] ? <span className="block text-xs text-ink-muted">{(r.pagato / x.fatturatoDs[r.ds] * 100).toLocaleString("it-IT", { maximumFractionDigits: 1 })}% del fatturato</span> : null}<span className="block text-xs text-ink-muted">{r.settimanePagate} {r.settimanePagate === 1 ? "settimana" : "settimane"}</span></td>
                <td className="tabular-nums">{eur(r.calcolatoPagato)}</td>
                <td className={`tabular-nums ${r.delta < -p.sogliaEsitoEuro ? "text-danger" : r.delta > p.sogliaEsitoEuro ? "text-warn" : ""}`}>{segno(r.delta)}{r.daContestare ? <span className="block text-xs text-danger">{eur(r.daContestare)} da contestare</span> : null}</td>
                <td className="tabular-nums text-ink-muted">{r.stima ? eur(r.stima) : "—"}{r.settimaneAperte ? <span className="block text-xs">{r.settimaneAperte} {r.settimaneAperte === 1 ? "settimana" : "settimane"}</span> : null}</td>
                <td className="tabular-nums">{eur(r.stagione)}</td>
                <td className="tabular-nums text-xs">{eur(r.p1)} · {eur(r.p2)}</td>
                <td className={`text-xs ${perche.get(r.ds)?.motivo === "baseline" || perche.get(r.ds)?.motivo === "rotte" ? "text-warn" : "text-ink-muted"}`}>{perche.get(r.ds)?.frase ?? "—"}</td>
              </tr>
            ))}</tbody>
            <tfoot><tr className="font-semibold">
              <td>Totale</td>
              <td className="tabular-nums">{eur(x.recapDs.reduce((t, r) => t + r.pagato, 0))}</td>
              <td className="tabular-nums">{eur(x.recapDs.reduce((t, r) => t + r.calcolatoPagato, 0))}</td>
              <td className="tabular-nums">{segno(x.recapDs.reduce((t, r) => t + r.delta, 0))}</td>
              <td className="tabular-nums">{eur(x.recapDs.reduce((t, r) => t + r.stima, 0))}</td>
              <td className="tabular-nums">{eur(x.recapDs.reduce((t, r) => t + r.stagione, 0))}</td>
              <td className="tabular-nums text-xs">{eur(x.recapDs.reduce((t, r) => t + r.p1, 0))} · {eur(x.recapDs.reduce((t, r) => t + r.p2, 0))}</td>
              <td></td>
            </tr></tfoot>
          </table>
        </div>
      </section>

      {x.livelli.length > 0 && (
        <section className="card p-4 text-sm md:p-5">
          <h2 className="mb-2 text-[19px] font-semibold">Settimane a poche rotte da un cambio di livello<Guida
            cosa="Le settimane da oggi in avanti in cui poche rotte in più fanno salire di livello il P2, o poche in meno lo fanno scendere."
            da="Calcolo del P2 sulle rotte della settimana: fatture, Harmony e giro fino a ieri, forecast per i giorni dopo."
            come="Il livello dipende dalla media di rotte al giorno sopra la baseline, arrotondata. «Rotte per salire» = rotte da aggiungere nella settimana; il valore è circa incrementali × prezzo del livello nuovo − P2 di oggi (CR 100%)."
            perche="È il punto in cui accettare o rifiutare rotte extra, o coprire un buco, vale migliaia di euro." /></h2>
          <div className="overflow-x-auto">
            <table className="table-base text-sm">
              <thead><tr>
                <ThSpiegato cosa="Settimana Amazon (domenica–sabato) e DS con la linea (ND next day, SD same day).">Settimana</ThSpiegato>
                <ThSpiegato cosa="Livello del P2 con le rotte di oggi." come="Ultima soglia raggiunta dal fattore (media − baseline, arrotondata).">Livello</ThSpiegato>
                <ThSpiegato cosa="Rotte in più nella settimana per salire di un livello, e quanto vale (circa)." come="Valore = P2 al livello sopra − P2 di oggi.">Per salire</ThSpiegato>
                <ThSpiegato cosa="Rotte che basta perdere per scendere di un livello, e quanto si perde (circa).">Per scendere</ThSpiegato>
                <ThSpiegato cosa="Da dove vengono le rotte della settimana." da="fattura, portale (Harmony o giro), forecast, o misto">Fonte</ThSpiegato>
              </tr></thead>
              <tbody>{x.livelli.map((l) => (
                <tr key={`${l.inizio}${l.chiave}`}>
                  <td>{l.settimana.replace("2026-", "")} dal {gm(l.inizio)} · {l.chiave}</td><td className="tabular-nums">{l.livello}</td>
                  <td className="tabular-nums">{l.su !== null && l.su <= 10 ? <b>{l.su} rotte → {segno(l.valoreSu)}</b> : l.su ?? "—"}</td>
                  <td className="tabular-nums">{l.giu !== null && l.giu <= 10 ? <b className="text-warn">{l.giu} rotte → {segno(l.valoreGiu)}</b> : l.giu ?? "—"}</td>
                  <td>{l.fonte}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        </section>
      )}

      <section id="verifica" className="card scroll-mt-20 p-4 text-sm md:p-5">
        <h2 className="mb-2 text-[19px] font-semibold">Pagato contro calcolato, settimana per settimana<Guida
          cosa="Per ogni settimana di servizio e DS: incentivo calcolato dal sito, pagato da Amazon, differenza, cosa fare e lo stato del ricorso."
          da="Fatture «Incentivo stagionale» (la riga porta la domenica della settimana servita); rotte dalle fatture settimanali e, per le settimane non fatturate, da Harmony, giro e forecast."
          come={`Si sommano tutte le fatture incentivo della settimana e della DS (P1 e P2 possono arrivare separati). Esiti: OK entro ${p.sogliaEsitoEuro} €; pagato in meno → ricorso entro ${p.giorniRicorso} giorni dall'emissione; pagato in più → mancano rotte nelle fatture settimanali (anche ricavo!); fattura mancante se non arriva entro 3 settimane dalla fine della settimana. DVN5, DVN6 e DLZ3 sono separate (DS della fattura).`}
          perche="Per non perdere soldi: un pagato in meno va contestato entro 14 giorni." /></h2>
        <p className="mb-2 flex flex-wrap gap-2 text-xs">DS: <Link className={!ds ? "font-semibold" : "underline"} href="/incentivi-peak#verifica">tutte</Link>{dsTutte.map((d) => <Link key={d} className={ds === d ? "font-semibold" : "underline"} href={`/incentivi-peak?ds=${d}#verifica`}>{d}</Link>)}</p>
        <div className="overflow-x-auto">
          <table className="table-base text-sm">
            <thead><tr>
              <ThSpiegato cosa="Settimana Amazon di servizio (domenica–sabato) e DS della fattura.">Settimana</ThSpiegato>
              <ThSpiegato cosa="P1: 12 € per rotta next day, 7 € same day, nei giorni del P1 con CR 100%." come="Rotte idonee × importo.">P1</ThSpiegato>
              <ThSpiegato cosa="P2: rotte sopra la baseline × prezzo del livello." come="Incrementali (rotte − baseline × giorni lavorati) × € del livello; metà prezzo nei giorni con CR sotto 100%.">P2</ThSpiegato>
              <ThSpiegato cosa="Pagato da Amazon nelle fatture incentivo della settimana." da="righe «Incentivo stagionale»">Pagato</ThSpiegato>
              <ThSpiegato cosa="Pagato − calcolato." come="Negativo = Amazon ha pagato meno del calcolo.">Δ</ThSpiegato>
              <ThSpiegato cosa="Cosa fare.">Esito</ThSpiegato>
              <ThSpiegato cosa="Fatture incentivo della settimana e scadenza del ricorso (emissione + 14 giorni)." come="Senza data di emissione (fatture dello storico) la scadenza non si calcola.">Fatture · scadenza</ThSpiegato>
              <ThSpiegato cosa="Cosa si è deciso: contestata, non contestata, chiusa." da="segnato qui da titolare o ufficio">Ricorso</ThSpiegato>
            </tr></thead>
            <tbody>{righe.map((r) => (
              <tr key={`${r.inizio}${r.ds}`}>
                <td>{r.settimana.replace("2026-", "")} dal {gm(r.inizio)} · <b>{r.ds}</b></td>
                <td className="tabular-nums">{eur(r.calcolatoP1)}</td><td className="tabular-nums">{eur(r.calcolatoP2)}</td>
                <td className="tabular-nums">{eur(r.pagato)}</td>
                <td className={`tabular-nums ${r.delta !== null && Math.abs(r.delta) > p.sogliaEsitoEuro ? (r.delta < 0 ? "text-danger" : "text-warn") : ""}`}>{segno(r.delta)}{r.rotteEquivalentiDelta !== null && Math.abs(r.delta ?? 0) > p.sogliaEsitoEuro ? <span className="block text-xs text-ink-muted">≈ {Math.abs(r.rotteEquivalentiDelta).toLocaleString("it-IT", { maximumFractionDigits: 1 })} rotte</span> : null}</td>
                <td className={r.scaduto ? "text-ink-muted" : COLORE[r.esito] ?? ""}>{r.stato && r.stato !== "aperta" && r.esito !== "OK" ? <span className="text-ink-muted line-through">{r.esito}</span> : r.scaduto ? "Pagato in meno: ricorso scaduto" : r.esito}{r.note.length > 0 && <span className="block text-xs text-ink-muted">{r.note.join(" ")}</span>}</td>
                <td className="text-xs">{r.fatture.length ? r.fatture.map((f, i) => <span key={f}>{i ? ", " : ""}<Link className="underline" href={`/fatture-amazon/registro/${encodeURIComponent(f)}`}>{f.replace("INV-IT3JDBF-", "")}</Link></span>) : "—"}{r.scadenzaRicorso ? <span className="block">ricorso entro {gma(r.scadenzaRicorso)}</span> : r.pagato !== null ? <span className="block text-ink-muted">emissione non nota</span> : <span className="block text-ink-muted">attesa entro {gma(r.dataFatturaAttesa)}</span>}</td>
                <td>{r.pagato !== null && (r.esito !== "OK" || r.stato) ? <FormRicorso inizio={r.inizio} ds={r.ds} stato={r.stato} note={r.notaStato} /> : <span className="text-xs text-ink-muted">{r.stato ? STATI_RICORSO[r.stato] : "—"}</span>}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      </section>

      <section id="previsione" className="card scroll-mt-20 p-4 text-sm md:p-5">
        <h2 className="mb-2 text-[19px] font-semibold">Quanto vale ancora il Peak<Guida
          cosa="Le settimane non ancora pagate da Amazon: incentivo stimato, con la fascia se le rotte fossero il 10% in meno o in più."
          da="Fatture già arrivate, poi Harmony e giro per i giorni non fatturati, poi l'ultimo forecast PROF next e same."
          come="Stesso calcolo P1 + P2; la fascia rifà il calcolo con tutte le rotte giornaliere −10% e +10%. Le soglie a gradino fanno muovere l'incentivo molto più delle rotte."
          perche="La stima va letta come fascia, non come numero secco." /></h2>
        {baseStima && meno && piu && <p className="mb-2">Stima delle settimane non fatturate: <b>{eur(baseStima.totale)}</b>, tra <b>{eur(meno.totale)}</b> (rotte −10%, {meno.deltaPct}%) e <b>{eur(piu.totale)}</b> (rotte +10%, +{piu.deltaPct}%).</p>}
        <div className="overflow-x-auto">
          <table className="table-base text-sm">
            <thead><tr>
              <ThSpiegato cosa="Settimana Amazon non ancora pagata.">Settimana</ThSpiegato>
              <ThSpiegato cosa="Incentivo stimato con le rotte previste." da="fatture, Harmony, giro, forecast">Stima</ThSpiegato>
              <ThSpiegato cosa="Con tutte le rotte −10%." come="Stesso calcolo, rotte × 0,9.">Rotte −10%</ThSpiegato>
              <ThSpiegato cosa="Con tutte le rotte +10%." come="Stesso calcolo, rotte × 1,1.">Rotte +10%</ThSpiegato>
            </tr></thead>
            <tbody>{x.previsione.map((s) => <tr key={s.inizio}><td>dal {gma(s.inizio)}</td><td className="tabular-nums">{eur(s.base)}</td><td className="tabular-nums">{eur(s.meno10)}</td><td className="tabular-nums">{eur(s.piu10)}</td></tr>)}</tbody>
          </table>
        </div>
      </section>

      <details id="calcolo" className="card scroll-mt-20 p-4 text-sm md:p-5">
        <summary className="cursor-pointer font-semibold">Il calcolo passo per passo ({x.calcolo.length} righe)</summary>
        <div className="mt-2 overflow-x-auto">
          <table className="table-base text-xs">
            <thead><tr>
              <ThSpiegato cosa="Settimana, DS e linea.">Riga</ThSpiegato>
              <ThSpiegato cosa="Giorni del P2 con rotte e rotte della settimana.">Giorni · rotte</ThSpiegato>
              <ThSpiegato cosa="Media al giorno, baseline, fattore (media − baseline) e livello.">Media · base · fattore · livello</ThSpiegato>
              <ThSpiegato cosa="Rotte sopra la baseline nei giorni con CR 100% e sotto.">Incrementali</ThSpiegato>
              <ThSpiegato cosa="P1 e P2 della riga.">P1 · P2</ThSpiegato>
              <ThSpiegato cosa="Da dove vengono le rotte.">Fonte</ThSpiegato>
            </tr></thead>
            <tbody>{x.calcolo.filter((c) => !ds || c.ds === ds).map((c) => (
              <tr key={`${c.inizio}${c.chiave}`}>
                <td>{c.settimana.replace("2026-", "")} {c.chiave}</td><td className="tabular-nums">{c.giorniLavorati} · {c.rotteSettimana}</td>
                <td className="tabular-nums">{c.media} · {c.baseline ?? "—"} · {c.fattore ?? "—"} · L{c.livello}</td>
                <td className="tabular-nums">{c.incrementaliCr100}{c.incrementaliCrSotto ? ` + ${c.incrementaliCrSotto} (CR sotto)` : ""}</td>
                <td className="tabular-nums">{eur(c.p1)} · {eur(c.p2)}</td><td>{c.fonte}{c.avvisi.length ? <span className="block text-ink-muted">{c.avvisi.join(" ")}</span> : null}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      </details>

      <section id="stress" className="card scroll-mt-20 p-4 text-sm md:p-5">
        <h2 className="mb-2 text-[19px] font-semibold">Stress test, controlli e dati mancanti<Guida
          cosa="Quanto si muove l'incentivo della stagione se cambiano rotte, CR o regole non ancora confermate; i controlli automatici; cosa manca al sito."
          da="Stesse rotte e regole della pagina."
          come="Ogni scenario rifà tutto il calcolo cambiando una cosa sola. Delta e % sono sul caso base."
          perche="Per capire quanto fidarsi del numero e cosa ci fa perdere soldi (CR sotto 100%, settimane vicine a un cambio di livello)." /></h2>
        <div className="overflow-x-auto">
          <table className="table-base text-sm">
            <thead><tr>
              <ThSpiegato cosa="Lo scenario e cosa cambia.">Scenario</ThSpiegato>
              <ThSpiegato cosa="Incentivo della stagione nello scenario (P1 + P2)." come="Tutte le settimane, fatturate e stimate.">Totale</ThSpiegato>
              <ThSpiegato cosa="Differenza dal caso base." come={`Totale − base (${eur(base?.totale)}).`}>Δ</ThSpiegato>
            </tr></thead>
            <tbody>{x.stress.map((s) => <tr key={s.nome}><td>{s.nome}<span className="block text-xs text-ink-muted">{s.descrizione}</span></td><td className="tabular-nums">{eur(s.totale)}</td><td className="tabular-nums">{s.nome === "Base" ? "—" : `${segno(s.delta)} (${s.deltaPct > 0 ? "+" : ""}${s.deltaPct}%)`}</td></tr>)}</tbody>
          </table>
        </div>
        <h3 className="mt-4 font-semibold">Controlli</h3>
        <ul className="list-disc pl-5">
          <li className={x.nonRiconosciute.length ? "text-danger" : "text-ok"}>Servizi in fattura o in Harmony non riconosciuti: {x.nonRiconosciute.length ? x.nonRiconosciute.join(", ") : "nessuno"}.</li>
          <li className={x.scartate.length ? "text-warn" : "text-ok"}>Righe del forecast fuori perimetro: {x.scartate.length ? x.scartate.join(", ") : "nessuna"}.</li>
          <li className={x.settimaneProvvisorie.length ? "text-warn" : "text-ok"}>Fatture settimanali in revisione: {x.settimaneProvvisorie.length ? x.settimaneProvvisorie.map((s) => `${s.ds} dal ${gm(s.inizio)}`).join(", ") : "nessuna"}.</li>
          <li>Fonti dei giorni nel calcolo: {x.fonti.fattura} da fattura, {x.fonti.portale} da Harmony o giro, {x.fonti.forecast} da forecast, {x.fonti.manuale} corretti a mano. Fatture complete per tutte le DS fino al {gma(x.consuntivoFinoA)}.</li>
          <li>Regole: {x.regoleDalDb ? "quelle salvate nel sito" : "quelle del kit (non ancora salvate)"}; fine P2 {gma(p.p2.a)}, CR del P1 {p.regolaCrP1}, arrotondamento per {p.arrotondamento}. CR inserite: {x.crInseriti}.</li>
        </ul>
        <h3 className="mt-4 font-semibold">Dati mancanti</h3>
        <ul className="list-disc pl-5">{x.datiMancanti.map((m) => <li key={m}>{m}</li>)}</ul>
      </section>

      {user.superAdmin && (
        <details id="impostazioni" className="card scroll-mt-20 p-4 text-sm md:p-5">
          <summary className="cursor-pointer font-semibold">Impostazioni: regole, CR e correzioni (solo super admin)</summary>
          <p className="my-2 text-ink-muted">Ogni modifica resta: le regole di prima vanno nello storico, CR e correzioni sono righe nuove (vince l&apos;ultima). Fine del P2 e regola della CR del P1 aspettano la conferma del DPM.</p>
          <FormRegole p2Fine={p.p2.a} regolaCrP1={p.regolaCrP1} arrotondamento={p.arrotondamento} soglia={p.sogliaEsitoEuro} baseline={p.baseline} />
          <div className="mt-4"><FormCrCorrezione /></div>
        </details>
      )}
    </div>
  );
}
