import { ricavoMese, ricaviPerDsMese } from "@/lib/fatture/ricaviMese";
import { Guida } from "@/components/Guida";
import Link from "next/link";
import { can } from "@/lib/rbac";
import { bloccato, puoAprire } from "@/components/navModel";
import { PageHeader } from "@/components/ui";
import { coefficientiMese, mediaMobile, riconciliaSic, riconciliaStd, type Colore } from "@/domain/costi/riconciliazione";
import { parametriAlla, PARAMETRI, SIC_MOLT_ONERI_RISERVA } from "@/domain/costi/parametri";
import { aditConfronto, anagraficaRighe, mesePrec, meseSucc, mesiAdit, mesiPayroll, parametri, payrollEuro, payrollPerStation, stimaSalvata, stimaSicPagataNel, utenteCosti, versioniCDL } from "../dati";
import { AggiornaParametri, ConsuntivoClient, SalvaRiconciliazione } from "./ConsuntivoClient";
import { dsAmazon } from "@/domain/fatture/fatturato";
import { Quota } from "@/components/Quota";
import { Fornitori } from "./Fornitori";
import { SezioneMog } from "./SezioneMog";
import { Esplodi } from "@/components/Esplodi";
import { BadgeDato } from "@/components/BadgeDato";
import { LineeMese } from "@/components/panoramica/Grafici";
import { COLORI } from "@/components/panoramica/colori";

export const dynamic = "force-dynamic";
export const metadata = { title: "Consuntivo del costo del personale — FleetDSP" };

const eur = (v: number) => (Math.round(v) || 0).toLocaleString("it-IT");
const it = (m: string) => m.split("-").reverse().join("/");
const pct = (s: number, c: number) => (c ? `${(((s - c) / c) * 100).toLocaleString("it-IT", { maximumFractionDigits: 1, signDisplay: "always" })} %` : "—");
const BG: Record<Colore, string> = { verde: "bg-ok-soft text-ok", giallo: "bg-warn-soft text-warn", rosso: "bg-danger-soft text-danger", neutro: "" };
const pl = (n: number, uno: string, piu: string) => `${n.toLocaleString("it-IT")} ${n === 1 ? uno : piu}`;
const MESI_CORTI = ["gen", "feb", "mar", "apr", "mag", "giu", "lug", "ago", "set", "ott", "nov", "dic"];
const MESI_LUNGHI = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];
/** Mesi disegnati nel grafico in testa: gli ultimi, il resto è nella tabella «Consuntivi caricati». */
const MESI_GRAFICO = 12;

/** Un numero di sintesi in testa alla pagina: porta alla sezione che lo spiega (un collegamento a una sezione chiusa la apre). */
function Numero({ href, etichetta, valore, children, className = "" }: { href: string; etichetta: string; valore: string | null; children?: React.ReactNode; className?: string }) {
  return (
    <a href={href} className={`flex flex-col gap-0.5 rounded-control border border-line bg-surface p-3 hover:bg-surface-sunken md:p-4 ${className}`}>
      <span className="text-sm text-ink-muted">{etichetta}</span>
      <span className="whitespace-nowrap text-[22px] font-semibold leading-tight tracking-tight tabular-nums md:text-[32px]">{valore ?? <span className="text-ink-faint">—</span>}</span>
      {children}
    </a>
  );
}

export default async function ConsuntivoPage({ searchParams }: { searchParams: Promise<{ mese?: string; cerca?: string; f?: string; cdc?: string; fornitori?: string }> }) {
  const user = await utenteCosti("costi.view");
  const [adit, pay, versioni, par] = await Promise.all([mesiAdit(), mesiPayroll(), versioniCDL(), parametri()]);
  const sp = await searchParams;
  const q = sp.mese;
  const mesi = [...new Set([...adit.map((a) => a.mese), ...pay.map((p) => mesePrec(p.mese))])].sort().reverse();
  const mese = q && /^\d{4}-\d{2}$/.test(q) ? q : mesi[0] ?? null;
  // fatturato Amazon per mese e DS: imponibile delle righe di fattura, come i ricavi del Conto economico (src/lib/conto/dati.ts)
  const anniF = [...new Set([...mesi, ...pay.map((p) => p.mese)].map((m) => Number(m.slice(0, 4))))];
  const rm = anniF.length ? await ricaviPerDsMese(anniF).catch(() => null) : null;
  /** Fatturato del mese della station (DLZ3 sta in DLZ2, DVN5 e DVN6 in DVN1) o, senza station, di tutte le DS; solo mesi fatturati fino alla fine. */
  const fattDi = (m: string, station?: string) => (rm ? ricavoMese(rm, m, station ? dsAmazon(station) : null) ?? undefined : undefined);
  const righeCdl = versioni[0] ? (await anagraficaRighe(versioni[0].mese)).map((r) => ({ cognome: r.cognome, nome: r.nome, station: r.station, contratto: r.contratto })) : [];

  let std = null, sic = null, stimaStd = null, stimaSic = null, agg = null;
  if (mese) {
    const pagaM1 = meseSucc(mese);
    // SIC: la stima della busta pagata il mese dopo (con la regola nuova è la stima SIC di M+1)
    const [sS, sC, a, p] = await Promise.all([stimaSalvata(mese, "STD"), stimaSicPagataNel(pagaM1), aditConfronto(mese), payrollPerStation(pagaM1)]);
    stimaStd = sS; stimaSic = sC;
    if (sS && a.length) std = riconciliaStd(sS.righe, a);
    const molt = parametriAlla(par, `${mese}-28`).SIC_MOLT_ONERI ?? SIC_MOLT_ONERI_RISERVA;
    if (sC && Object.keys(p).length) sic = riconciliaSic(sC.righe, p, molt);
    // "Aggiorna parametri": payroll degli ultimi 3 mesi fino a M+1, ore dalla stima SIC del mese prima di ciascuno
    const paghe = pay.map((x) => x.mese).filter((m) => m <= pagaM1).sort().slice(-3);
    if (paghe.length) {
      const perMese = await Promise.all(paghe.map(async (pm) => {
        const [e, s] = await Promise.all([payrollEuro(pm), stimaSicPagataNel(pm)]);
        const q = (v: string) => s ? s.righe.filter((r) => r.voce === v).reduce((t, r) => t + (r.quantita ?? 0), 0) : 0;
        const c = e.componenti, i = e.istituti;
        const imponibile = (c.BASE ?? 0) + (c.ASSENZE ?? 0) + (c.STR_SUPP_MAGG ?? 0) + (c.FESTIVITA ?? 0) + (c.CARENZA_INTEGR ?? 0) + (c.INDENNITA_FISSE ?? 0);
        const ore = s && s.righe.some((r) => r.voce === "ORE_SUPP") ? { strFt: q("ORE_STR_FT"), strPt: q("ORE_STR_PT"), supp: q("ORE_SUPP"), domFest: q("ORE_DOMFEST"), malattia: q("ORE_MALATTIA") } : null;
        return { pm, ore: !!ore, coeff: coefficientiMese({ strFt: i.STR_FT ?? 0, strPt: i.STR_PT ?? 0, supp: i.SUPP ?? 0, magg: i.MAGG ?? 0, malattia: i.MALATTIA ?? 0, carenza: i.CARENZA_INTEGR ?? 0, oneri: c.ONERI ?? 0, tfr: c.TFR ?? 0, imponibile }, ore) };
      }));
      const dopo = mediaMobile(perMese.map((x) => x.coeff));
      const validaDal = `${meseSucc(paghe[paghe.length - 1])}-01`;
      const prima = parametriAlla(par, validaDal);
      agg = { validaDal, perMese, dopo, prima, fonte: `payroll ${paghe.map(it).join(", ")} (media mobile)` };
    }
  }

  // ── la sintesi in testa (titolare 18/12/2026: prima i numeri, il resto si apre): solo numeri che la pagina ha già ──
  // costo vero del mese scelto: ADIT del mese (STD) e paga del mese dopo (SIC), gli stessi di «Consuntivi caricati»
  const aditM = mese ? adit.find((a) => a.mese === mese) ?? null : null;
  const payM = mese ? pay.find((p) => p.mese === meseSucc(mese)) ?? null : null;
  // totali delle due riconciliazioni: le righe «Totale» delle tabelle
  const stdS = std ? std.sintesi.reduce((a, s) => a + s.stima, 0) : null, stdC = std ? std.sintesi.reduce((a, s) => a + s.consuntivo, 0) : null;
  const sicTot = sic && sic.length ? sic[0].righe.map((v) => { const xs = sic.flatMap((s) => s.righe.filter((r) => r.voce === v.voce)); return { voce: v.voce, stima: xs.reduce((a, r) => a + r.stima, 0), consuntivo: xs.reduce((a, r) => a + r.consuntivo, 0) }; }) : null;
  const sicT = sicTot?.find((v) => v.voce === "TOTALE") ?? null;
  const sicTeste = sic && sic.some((s) => s.teste !== null) ? sic.reduce((a, s) => a + (s.teste ?? 0), 0) : null;
  // grafico: gli ultimi mesi di competenza, dal più vecchio e senza buchi: dove un file manca il punto non c'è (mai zero)
  const mesiDiFila: string[] = [];
  for (let m = mesi[mesi.length - 1]; m && m <= mesi[0] && mesiDiFila.length < 240; m = meseSucc(m)) mesiDiFila.push(m);
  const mesiGrafico = mesiDiFila.slice(-MESI_GRAFICO);
  const costoStd = (m: string) => adit.find((a) => a.mese === m)?.costo ?? null, costoSic = (m: string) => pay.find((p) => p.mese === meseSucc(m))?.importo ?? null;
  const nomeMese = (m: string) => `${MESI_LUNGHI[Number(m.slice(5)) - 1]} ${m.slice(0, 4)}`;
  const coeffSic = Object.keys(PARAMETRI).filter((k) => k.startsWith("SIC_"));

  return (
    <div className="flex flex-col gap-6">
      <PageHeader pagina="/costi/consuntivo" title="Consuntivo e riconciliazione"
        subtitle="Quanto è costato davvero il personale, mese per mese, e di quanto si è sbagliata la stima." />

      <section className="card p-4 md:p-5" aria-label="Costo vero del personale">
        <h2 className="mb-1 text-[19px] font-semibold">Quanto è costato il personale{mese ? <span className="font-normal text-ink-muted"> · {nomeMese(mese)}</span> : null}<Guida
          cosa={"Il costo vero del personale Amazon nel mese scelto: i somministrati (STD) dalla fattura dell'agenzia e i dipendenti (SIC) dalla paga. Sotto, lo stesso costo mese per mese e fino a che mese ci sono i file."}
          da={"l'ADIT (fattura dell'agenzia) e il report payroll \"Costi del personale PS\", solo la parte Amazon (CDC 5569), caricati in fondo a questa pagina"}
          come={"STD = somma della fattura ADIT del mese. SIC = somma della paga del 27 del mese dopo, che è la busta con cui la pagina confronta la stima del mese. In piccolo il peso sul fatturato Amazon di tutte le DS dello stesso mese (imponibile delle fatture, come i ricavi del Conto economico); se il mese non è fatturato fino alla fine la percentuale non c'è. Un file non ancora caricato è un dato che manca, non uno zero."}
          perche={"Per vedere subito il costo vero e quanto era giusta la stima, senza aprire le tabelle."} /></h2>
        <nav aria-label="Mese di competenza" className="mb-3 flex items-center gap-1.5 overflow-x-auto py-1 text-sm [scrollbar-width:none] print:hidden max-sm:flex-nowrap sm:flex-wrap [&::-webkit-scrollbar]:hidden">
          <span className="shrink-0 text-ink-muted">Mese:</span>
          {mesi.map((m) => <Link key={m} href={`?mese=${m}`} aria-current={m === mese ? "page" : undefined} className={`inline-flex min-h-10 shrink-0 items-center whitespace-nowrap rounded-full border px-3 py-1 ${m === mese ? "border-brand bg-brand text-white" : "border-[#d5dbe3] bg-surface-raised hover:border-brand hover:text-brand"}`}>{it(m)}</Link>)}
          {!mesi.length && <span className="text-ink-muted">nessun consuntivo caricato{can(user, "costi.run") ? <>: <a className="text-brand underline" href="#carica">carica il primo file</a></> : null}</span>}
        </nav>
        <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-3">
          <Numero href="#std" etichetta="Somministrati (STD)" valore={aditM ? `${eur(aditM.costo)} €` : null}>
            <span><BadgeDato info={{ stato: aditM ? "definitivo" : "mancante", periodo: mese ? it(mese) : undefined, fonte: "fattura ADIT dell'agenzia, CDC 5569" }} /></span>
            {aditM && mese ? <Quota valore={aditM.costo} base={fattDi(mese)} su="del fatturato" className="block" /> : null}
            <span className="text-xs text-ink-muted">{!mese ? "Nessun file caricato." : !aditM ? "Fattura ADIT non ancora caricata." : stdS !== null && stdC !== null ? <>La stima era {eur(stdS)} € ({pct(stdS, stdC)}).</> : "Nessuna stima salvata da confrontare."}</span>
          </Numero>
          <Numero href="#sic" etichetta="Dipendenti (SIC)" valore={payM ? `${eur(payM.importo)} €` : null}>
            <span><BadgeDato info={{ stato: payM ? "definitivo" : "mancante", periodo: mese ? `paga ${it(meseSucc(mese))}` : undefined, fonte: "report payroll Costi del personale PS, CDC 5569: la paga del 27 del mese dopo" }} /></span>
            {payM && mese ? <Quota valore={payM.importo} base={fattDi(mese)} su="del fatturato" className="block" /> : null}
            <span className="text-xs text-ink-muted">{!mese ? "Nessun file caricato." : !payM ? `Paga di ${it(meseSucc(mese))} non ancora caricata.` : sicT ? <>La stima era {eur(sicT.stima)} € ({pct(sicT.stima, sicT.consuntivo)}).</> : "Nessuna stima salvata da confrontare."}</span>
          </Numero>
          <a href="#caricati" className="col-span-2 flex flex-col gap-0.5 rounded-control border border-line bg-surface p-3 hover:bg-surface-sunken md:col-span-1 md:p-4">
            <span className="text-sm text-ink-muted">Fino a che mese ci sono i dati</span>
            <span className="flex flex-wrap items-baseline gap-x-4 gap-y-0.5 md:flex-col">
              <span className="text-sm">STD, fattura ADIT: <b className="text-[17px] tabular-nums md:text-[19px]">{adit[0] ? it(adit[0].mese) : <span className="text-ink-faint">—</span>}</b></span>
              <span className="text-sm">SIC, paga: <b className="text-[17px] tabular-nums md:text-[19px]">{pay[0] ? it(pay[0].mese) : <span className="text-ink-faint">—</span>}</b></span>
            </span>
            {mese && mesi[0] && mese !== mesi[0] ? <span className="text-xs text-ink-muted">Stai guardando {it(mese)}: l&apos;ultimo mese con un file è {it(mesi[0])}.</span> : null}
          </a>
        </div>
        <figure className="m-0">
          <figcaption className="mb-2 text-sm font-semibold">Costo vero mese per mese</figcaption>
          <LineeMese formato="euro" altezza={200} descrizione="Costo vero del personale mese per mese: somministrati dalla fattura ADIT e dipendenti dalla paga del mese dopo."
            vaiA="/costi/consuntivo?mese={mese}" scelto={mese}
            mesi={mesiGrafico.map((m) => { const a = costoStd(m), p = costoSic(m); return { chiave: m, etichetta: `${MESI_CORTI[Number(m.slice(5)) - 1]}${m.endsWith("-01") ? ` ${m.slice(2, 4)}` : ""}`, nome: nomeMese(m), pieno: a !== null && p !== null, nota: a === null && p === null ? "Nessun file caricato per questo mese." : a === null ? "Manca la fattura ADIT del mese." : p === null ? "Manca la paga del mese dopo." : undefined }; })}
            serie={[{ nome: "Somministrati (STD), fattura ADIT", colore: COLORI.blu, valori: mesiGrafico.map(costoStd) }, { nome: "Dipendenti (SIC), paga del mese dopo", colore: COLORI.arancio, valori: mesiGrafico.map(costoSic) }]} />
          {mesi.length > 0 && <p className="mt-2 text-xs text-ink-muted">Tocca un mese per vederlo in tutta la pagina. I numeri di ogni mese sono in <a className="text-brand underline" href="#caricati">Consuntivi caricati</a>{mesiDiFila.length > MESI_GRAFICO ? <>, che ha anche i mesi prima degli ultimi {MESI_GRAFICO}</> : null}.{can(user, "costi.run") ? <> Hai un file nuovo? <a className="text-brand underline" href="#carica">Caricalo in fondo alla pagina</a>.</> : null}</p>}
        </figure>
      </section>

      {mese && (
        <Esplodi id="std" titolo={`Somministrati (STD) ${it(mese)}: stima contro ADIT`}
          riassunto={std && stdS !== null && stdC !== null ? <>Stima {eur(stdS)} € · ADIT {eur(stdC)} € · scarto <b>{pct(stdS, stdC)}</b> · {std.sintesi.length} station</> : !stimaStd ? "Manca la stima salvata in Fine mese." : "Fattura ADIT non ancora caricata."}>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-semibold">Station per station<Guida cosa={"Per station la stima del costo dei somministrati contro la fattura vera dell'agenzia, con le cause dello scarto."} da={"La stima salvata in Fine mese (i tracking delle presenze) e l'ADIT (fattura dell'agenzia) dello stesso mese."} come={"Scarto = stima − ADIT. Le colonne a destra dicono da cosa viene: tariffe, ore, trasferte, voci che il tracking non ha, voci non previste, residui di altri mesi. Sotto stima e ADIT, in piccolo, il peso sul fatturato Amazon della stessa station e dello stesso mese (imponibile delle fatture, come i ricavi del Conto economico; DLZ3 conta con DLZ2, DVN5 e DVN6 con DVN1); nel totale, sul fatturato di tutte le DS. Nel dettaglio station × voce, sotto gli euro, la quota della voce sul costo totale della station. Se il mese non è fatturato la percentuale non c'è."} perche={"Per capire se la stima sbaglia sulle ore o sui prezzi, e correggere il mese dopo."} /></h3>
            {std && can(user, "costi.run") && <SalvaRiconciliazione mese={mese} popolazione="STD" righe={[...std.righe.map((r) => ({ station: r.station, voce: r.voce, stima: r.stima, consuntivo: r.consuntivo, delta: r.delta })), ...std.sintesi.map((s) => ({ station: s.station, voce: "TOTALE", stima: s.stima, consuntivo: s.consuntivo, delta: s.delta }))]} />}
          </div>
          {!std ? <p className="text-sm text-ink-muted">{!stimaStd ? <>Nessuna stima STD salvata per {it(mese)} (<Link className="underline" href={`/costi/fine-mese?mese=${mese}`}>Fine mese</Link>).</> : `ADIT ${it(mese)} non ancora caricato.`}</p> : (
            <>
              <div className="overflow-x-auto"><table className="table-base text-sm">
                <thead><tr><th>Station</th><th className="text-right">Stima €</th><th className="text-right">ADIT €</th><th className="text-right">Δ €</th><th className="whitespace-nowrap text-right">Δ %</th><th className="text-right">di cui tariffe</th><th className="text-right">ore</th><th className="text-right">trasferte</th><th className="text-right">voci non da tracking</th><th className="text-right">voci non modellate</th><th className="text-right">residui altri mesi</th></tr></thead>
                <tbody>{std.sintesi.map((s) => <tr key={s.station}><td className="font-semibold">{s.station}</td><td className="text-right font-mono">{eur(s.stima)}<Quota valore={s.stima} base={fattDi(mese, s.station)} su="del fatturato" className="block" /></td><td className="text-right font-mono">{eur(s.consuntivo)}<Quota valore={s.consuntivo} base={fattDi(mese, s.station)} su="del fatturato" className="block" /></td><td className="text-right font-mono">{eur(s.delta)}</td><td className={`text-right font-mono ${BG[s.colore]}`}>{pct(s.stima, s.consuntivo)}</td>
                  {[s.tariffe, s.ore, s.trasferte, s.nonTracking, s.nonModellate, s.residui].map((v, i) => <td key={i} className="text-right font-mono">{eur(v)}</td>)}</tr>)}
                  {(() => { const S = std.sintesi.reduce((a, s) => a + s.stima, 0), C = std.sintesi.reduce((a, s) => a + s.consuntivo, 0); return <tr className="font-semibold"><td>Totale</td><td className="text-right font-mono">{eur(S)}<Quota valore={S} base={fattDi(mese)} su="del fatturato" className="block" /></td><td className="text-right font-mono">{eur(C)}<Quota valore={C} base={fattDi(mese)} su="del fatturato" className="block" /></td><td className="text-right font-mono">{eur(S - C)}</td><td className="text-right font-mono">{pct(S, C)}</td>{(["tariffe", "ore", "trasferte", "nonTracking", "nonModellate", "residui"] as const).map((k) => <td key={k} className="text-right font-mono">{eur(std.sintesi.reduce((a, s) => a + s[k], 0))}</td>)}</tr>; })()}
                </tbody>
              </table></div>
              <div className="mt-3"><Esplodi dentro id="std-voci" titolo="Dettaglio station × voce" riassunto={<>{pl(std.righe.length, "riga", "righe")} · in piccolo la % del costo della station</>}>
                <div className="overflow-x-auto"><table className="table-base text-xs">
                  <thead><tr><th>Station</th><th>Voce</th><th className="text-right">Ore stima</th><th className="text-right">Ore ADIT</th><th className="text-right">€ stima</th><th className="text-right">€ ADIT</th><th className="text-right">Δ €</th><th className="text-right">Δ %</th></tr></thead>
                  <tbody>{std.righe.map((r) => <tr key={r.station + r.voce}><td>{r.station}</td><td>{r.voce}</td><td className="text-right font-mono">{r.oreStima?.toLocaleString("it-IT", { maximumFractionDigits: 1 }) ?? ""}</td><td className="text-right font-mono">{r.oreCons?.toLocaleString("it-IT", { maximumFractionDigits: 1 }) ?? ""}</td><td className="text-right font-mono">{eur(r.stima)}<Quota valore={r.stima || null} base={std.sintesi.find((x) => x.station === r.station)?.stima} su="del costo" className="block" /></td><td className="text-right font-mono">{eur(r.consuntivo)}<Quota valore={r.consuntivo || null} base={std.sintesi.find((x) => x.station === r.station)?.consuntivo} su="del costo" className="block" /></td><td className="text-right font-mono">{eur(r.delta)}</td><td className={`text-right font-mono ${BG[r.colore]}`}>{pct(r.stima, r.consuntivo)}</td></tr>)}</tbody>
                </table></div>
              </Esplodi></div>
            </>
          )}
        </Esplodi>
      )}

      <SezioneMog mese={q && /^\d{4}-\d{2}$/.test(q) ? q : null} />

      {mese && (
        <Esplodi id="sic" titolo={`Dipendenti (SIC) ${it(mese)}: stima della busta contro la paga del 27/${it(meseSucc(mese))}`}
          riassunto={sic && sicT ? <>Stima {eur(sicT.stima)} € · paga {eur(sicT.consuntivo)} € · scarto <b>{pct(sicT.stima, sicT.consuntivo)}</b> · {sic.length} station</> : !stimaSic ? "Manca la stima salvata in Fine mese." : `Paga di ${it(meseSucc(mese))} non ancora caricata.`}>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-semibold">Station per station, voce per voce<Guida cosa={"Per station la stima della busta dei dipendenti contro la paga vera, voce per voce."} da={"La stima salvata in Fine mese e il report payroll \"Costi del personale PS\" del mese dopo."} come={"In ogni cella: stima · paga · scarto in percentuale. Verde entro ±5 %, giallo entro ±15 %, rosso oltre. Sotto, in piccolo: nel TOTALE la paga in % del fatturato Amazon della stessa station nel mese di competenza (imponibile delle fatture, come i ricavi del Conto economico; DLZ3 con DLZ2, DVN5 e DVN6 con DVN1); nelle altre voci la quota della voce sulla paga totale della station. Se il mese non è fatturato, o la station non è una DS, la percentuale sul fatturato non c'è. La riga Totale somma le station; lì la percentuale è sul fatturato di tutte le DS."} perche={"Per vedere dove la stima dei dipendenti si allontana dalla paga vera."} /></h3>
            {sic && can(user, "costi.run") && <SalvaRiconciliazione mese={mese} popolazione="SIC" righe={sic.flatMap((s) => s.righe.map((r) => ({ station: s.station, voce: r.voce, stima: r.stima, consuntivo: r.consuntivo, delta: r.delta })))} />}
          </div>
          {!sic ? <p className="text-sm text-ink-muted">{!stimaSic ? <>Nessuna stima SIC salvata della busta del 27/{it(meseSucc(mese))} (<Link className="underline" href={`/costi/fine-mese?mese=${meseSucc(mese)}`}>Fine mese di {it(meseSucc(mese))}</Link>).</> : `Costi del personale ${it(meseSucc(mese))} non ancora caricati.`}</p> : (
            <div className="overflow-x-auto"><table className="table-base text-sm">
              <thead><tr><th>Station</th><th className="text-right">Teste / dip.</th>{sic[0].righe.map((r) => <th key={r.voce} className="text-right">{r.voce}<br /><span className="font-normal normal-case">stima · paga · Δ %</span></th>)}</tr></thead>
              <tbody>{sic.map((s) => <tr key={s.station}><td className="font-semibold">{s.station}</td><td className="text-right font-mono">{s.teste ?? "—"} / {s.dipendenti}</td>
                {s.righe.map((r) => { const tot = s.righe.find((x) => x.voce === "TOTALE")?.consuntivo; return <td key={r.voce} className={`text-right font-mono text-xs ${r.voce === "TOTALE" ? BG[r.colore] : ""}`}>{eur(r.stima)} · {eur(r.consuntivo)} · <span className={BG[r.colore]}>{pct(r.stima, r.consuntivo)}</span>{r.voce === "TOTALE" ? <Quota valore={r.consuntivo} base={fattDi(mese, s.station)} su="del fatturato" className="block" /> : <Quota valore={r.consuntivo || null} base={tot} su="del costo" className="block" />}</td>; })}</tr>)}
                {sicTot && <tr className="font-semibold"><td>Totale</td><td className="text-right font-mono">{sicTeste ?? "—"} / {sic.reduce((a, s) => a + s.dipendenti, 0)}</td>
                  {sicTot.map((v) => <td key={v.voce} className="text-right font-mono text-xs">{eur(v.stima)} · {eur(v.consuntivo)} · {pct(v.stima, v.consuntivo)}{v.voce === "TOTALE" ? <Quota valore={v.consuntivo} base={fattDi(mese)} su="del fatturato" className="block" /> : <Quota valore={v.consuntivo || null} base={sicT?.consuntivo} su="del costo" className="block" />}</td>)}</tr>}
              </tbody>
            </table></div>
          )}
          <p className="mt-2 text-xs text-ink-muted">Altri istituti e assenze della paga × moltiplicatore oneri, per confrontarli con la stima (che li include). &quot;(non in anagrafica)&quot; = dipendenti della paga non trovati per nome nell&apos;anagrafica CDL. Colori: entro ±5 % verde, ±15 % giallo, oltre rosso.</p>
        </Esplodi>
      )}

      {agg && (
        <Esplodi id="parametri" titolo="Aggiorna i parametri SIC" riassunto={<>Validi dal {it(agg.validaDal)} · media delle paghe {agg.perMese.map((x) => it(x.pm)).join(", ")} · {pl(coeffSic.filter((k) => agg.dopo[k] !== undefined).length, "coefficiente ricalcolato", "coefficienti ricalcolati")} su {coeffSic.length}</>}>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-semibold">Coefficienti: prima e dopo (validi dal {it(agg.validaDal)})<Guida cosa={"I coefficienti dei dipendenti come sono oggi (Prima) e come verrebbero ricalcolati (Dopo), con il valore di ogni mese."} da={"il report payroll \"Costi del personale PS\" degli ultimi mesi e le ore dei tracking del mese prima di ciascuno"} come={"Costo orario = euro della paga ÷ ore del tracking del mese prima. Dopo = media degli ultimi mesi."} perche={"Per tenere la stima allineata alle paghe vere: con il pulsante i nuovi valori entrano nei Parametri."} /></h3>
            {can(user, "costi.parametri") && <AggiornaParametri validaDal={agg.validaDal} valori={agg.dopo} fonte={agg.fonte} />}
          </div>
          <p className="mb-3 text-sm text-ink-muted">€/h = € della paga / ore del tracking del mese prima (dalla stima SIC salvata), media mobile degli ultimi {agg.perMese.length} mesi: {agg.perMese.map((x) => `${it(x.pm)}${x.ore ? "" : " (senza ore: solo oneri e carenza)"}`).join(", ")}. Le tariffe STD non servono: si prendono sempre dall&apos;ultimo ADIT.</p>
          <div className="overflow-x-auto"><table className="table-base text-sm"><thead><tr><th>Coefficiente</th><th className="text-right">Prima</th><th className="text-right">Dopo</th>{agg.perMese.map((x) => <th key={x.pm} className="text-right">paga {it(x.pm)}</th>)}</tr></thead>
            <tbody>{coeffSic.map((k) => <tr key={k}><td>{PARAMETRI[k].etichetta}</td><td className="text-right font-mono">{agg.prima[k]?.toLocaleString("it-IT", { maximumFractionDigits: 4 }) ?? "—"}</td>
              <td className="text-right font-mono font-semibold">{agg.dopo[k]?.toLocaleString("it-IT", { maximumFractionDigits: 4 }) ?? "invariato"}</td>{agg.perMese.map((x) => <td key={x.pm} className="text-right font-mono">{x.coeff[k]?.toLocaleString("it-IT", { maximumFractionDigits: 4 }) ?? "—"}</td>)}</tr>)}</tbody></table></div>
        </Esplodi>
      )}

      <Esplodi id="caricati" titolo="Consuntivi caricati" riassunto={adit.length || pay.length ? <>Fatture ADIT: {pl(adit.length, "mese", "mesi")}{adit[0] ? <>, fino a {it(adit[0].mese)}</> : null} · paghe: {pl(pay.length, "mese", "mesi")}{pay[0] ? <>, fino a {it(pay[0].mese)}</> : null}</> : "Nessun consuntivo caricato."}>
        <h3 className="mb-3 font-semibold">Mese per mese<Guida cosa={"L'elenco dei mesi per cui sono stati caricati la fattura dell'agenzia e il report delle paghe, con righe e totale."} da={"l'ADIT (fattura dell'agenzia) e il report payroll \"Costi del personale PS\", solo la parte Amazon (CDC 5569)"} come={"Somma degli importi per mese. Sotto, in piccolo, il peso sul fatturato Amazon di tutte le DS del mese di competenza (per il payroll, il mese prima della paga), imponibile delle fatture come nei ricavi del Conto economico; se il mese non è fatturato non compare. La riga Totale somma i mesi caricati."} perche={"Per sapere quali mesi hanno già il costo vero e quali aspettano il file."} /></h3>
        <div className="grid gap-4 md:grid-cols-2">
          <div className="overflow-x-auto"><table className="table-base text-sm"><thead><tr><th>ADIT (mese)</th><th className="text-right">Righe</th><th className="text-right">€ CDC 5569</th></tr></thead>
            <tbody>{adit.map((a) => <tr key={a.mese}><td><Link className="underline" href={`?mese=${a.mese}`}>{it(a.mese)}</Link></td><td className="text-right font-mono">{a.righe.toLocaleString("it-IT")}</td><td className="text-right font-mono">{eur(a.costo)}<Quota valore={a.costo} base={fattDi(a.mese)} su="del fatturato" className="block" /></td></tr>)}
              {adit.length > 0 && <tr className="font-semibold"><td>Totale</td><td className="text-right font-mono">{adit.reduce((t, a) => t + a.righe, 0).toLocaleString("it-IT")}</td><td className="text-right font-mono">{eur(adit.reduce((t, a) => t + a.costo, 0))}</td></tr>}
            </tbody></table></div>
          <div className="overflow-x-auto"><table className="table-base text-sm"><thead><tr><th>Payroll (mese di paga)</th><th className="text-right">Righe</th><th className="text-right">€ CDC 5569</th></tr></thead>
            <tbody>{pay.map((a) => <tr key={a.mese}><td><Link className="underline" href={`?mese=${mesePrec(a.mese)}`}>{it(a.mese)}</Link></td><td className="text-right font-mono">{a.righe.toLocaleString("it-IT")}</td><td className="text-right font-mono">{eur(a.importo)}<Quota valore={a.importo} base={fattDi(mesePrec(a.mese))} su="del fatturato" className="block" /></td></tr>)}
              {pay.length > 0 && <tr className="font-semibold"><td>Totale</td><td className="text-right font-mono">{pay.reduce((t, a) => t + a.righe, 0).toLocaleString("it-IT")}</td><td className="text-right font-mono">{eur(pay.reduce((t, a) => t + a.importo, 0))}</td></tr>}
            </tbody></table></div>
        </div>
      </Esplodi>

      <Fornitori cerca={(sp.cerca ?? "").slice(0, 80)} fornitore={sp.f != null ? sp.f.slice(0, 200) : null} cdc={sp.cdc === "5565" ? "5565" : "5569"} mese={q && /^\d{4}-\d{2}$/.test(q) ? q : null} aperta={sp.fornitori === "1"} puoCaricare={can(user, "import.run") && puoAprire(user, "/fatture-amazon/rimborsi/consuntivo")} />

      {can(user, "costi.run") && <ConsuntivoClient righeCdl={righeCdl} vedeBuste={!!user.superAdmin} puoGls={!bloccato("/costi/gls", user.nascosti ?? [])} />}
    </div>
  );
}
