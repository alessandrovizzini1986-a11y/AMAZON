import { ricavoMese, ricaviPerDsMese } from "@/lib/fatture/ricaviMese";
import { Guida } from "@/components/Guida";
import Link from "next/link";
import { can } from "@/lib/rbac";
import { PageHeader } from "@/components/ui";
import { coefficientiMese, mediaMobile, riconciliaSic, riconciliaStd, type Colore } from "@/domain/costi/riconciliazione";
import { parametriAlla, PARAMETRI, SIC_MOLT_ONERI_RISERVA } from "@/domain/costi/parametri";
import { aditConfronto, anagraficaRighe, mesePrec, meseSucc, mesiAdit, mesiPayroll, parametri, payrollEuro, payrollPerStation, stimaSalvata, stimaSicPagataNel, utenteCosti, versioniCDL } from "../dati";
import { AggiornaParametri, ConsuntivoClient, SalvaRiconciliazione } from "./ConsuntivoClient";
import { db } from "@/lib/db";
import { dsAmazon } from "@/domain/fatture/fatturato";
import { Quota } from "@/components/Quota";
import { Fornitori } from "./Fornitori";

export const dynamic = "force-dynamic";
export const metadata = { title: "Consuntivo costi del personale — FleetDSP" };

const eur = (v: number) => (Math.round(v) || 0).toLocaleString("it-IT");
const it = (m: string) => m.split("-").reverse().join("/");
const pct = (s: number, c: number) => (c ? `${(((s - c) / c) * 100).toLocaleString("it-IT", { maximumFractionDigits: 1, signDisplay: "always" })} %` : "—");
const BG: Record<Colore, string> = { verde: "bg-ok-soft text-ok", giallo: "bg-warn-soft text-warn", rosso: "bg-danger-soft text-danger", neutro: "" };

export default async function ConsuntivoPage({ searchParams }: { searchParams: Promise<{ mese?: string; cerca?: string; f?: string; cdc?: string }> }) {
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

  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="Soldi · Costo del personale · consuntivo" title="Consuntivo e riconciliazione"
        subtitle="Quando arrivano le fatture ADIT (~5 settimane dopo il mese) e i Costi del personale PS (dopo il 27), trascinali qui: il sito confronta la stima STD di M con l'ADIT di M e la stima SIC di M con la paga del mese dopo." />
      {can(user, "costi.run") && <ConsuntivoClient righeCdl={righeCdl} />}

      <div className="flex flex-wrap items-center gap-2 text-sm">Mese di competenza:
        {mesi.map((m) => <Link key={m} href={`?mese=${m}`} className={`rounded-full border px-3 py-1 ${m === mese ? "border-brand bg-brand text-white" : "border-[#d5dbe3]"}`}>{it(m)}</Link>)}
        {!mesi.length && <span className="text-ink-muted">nessun consuntivo caricato</span>}
      </div>

      {mese && (
        <section className="card p-4 md:p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-[19px] font-semibold">STD {it(mese)}: stima vs ADIT {it(mese)}<Guida cosa={"Per station la stima del costo dei somministrati contro la fattura vera dell'agenzia, con le cause dello scarto."} da={"La stima salvata in Fine mese (i tracking delle presenze) e l'ADIT (fattura dell'agenzia) dello stesso mese."} come={"Scarto = stima − ADIT. Le colonne a destra dicono da cosa viene: tariffe, ore, trasferte, voci che il tracking non ha, voci non previste, residui di altri mesi. Sotto stima e ADIT, in piccolo, il peso sul fatturato Amazon della stessa station e dello stesso mese (imponibile delle fatture, come i ricavi del Conto economico; DLZ3 conta con DLZ2, DVN5 e DVN6 con DVN1); nel totale, sul fatturato di tutte le DS. Nel dettaglio station × voce, sotto gli euro, la quota della voce sul costo totale della station. Se il mese non è fatturato la percentuale non c'è."} perche={"Per capire se la stima sbaglia sulle ore o sui prezzi, e correggere il mese dopo."} /></h2>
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
              <details className="mt-3 text-sm"><summary className="cursor-pointer font-semibold">Dettaglio station × voce <span className="font-normal text-ink-muted">(in piccolo: % del costo della station)</span></summary>
                <div className="mt-2 overflow-x-auto"><table className="table-base text-xs">
                  <thead><tr><th>Station</th><th>Voce</th><th className="text-right">Ore stima</th><th className="text-right">Ore ADIT</th><th className="text-right">€ stima</th><th className="text-right">€ ADIT</th><th className="text-right">Δ €</th><th className="text-right">Δ %</th></tr></thead>
                  <tbody>{std.righe.map((r) => <tr key={r.station + r.voce}><td>{r.station}</td><td>{r.voce}</td><td className="text-right font-mono">{r.oreStima?.toLocaleString("it-IT", { maximumFractionDigits: 1 }) ?? ""}</td><td className="text-right font-mono">{r.oreCons?.toLocaleString("it-IT", { maximumFractionDigits: 1 }) ?? ""}</td><td className="text-right font-mono">{eur(r.stima)}<Quota valore={r.stima || null} base={std.sintesi.find((x) => x.station === r.station)?.stima} su="del costo" className="block" /></td><td className="text-right font-mono">{eur(r.consuntivo)}<Quota valore={r.consuntivo || null} base={std.sintesi.find((x) => x.station === r.station)?.consuntivo} su="del costo" className="block" /></td><td className="text-right font-mono">{eur(r.delta)}</td><td className={`text-right font-mono ${BG[r.colore]}`}>{pct(r.stima, r.consuntivo)}</td></tr>)}</tbody>
                </table></div></details>
            </>
          )}
        </section>
      )}

      {mese && (
        <section className="card p-4 md:p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-[19px] font-semibold">SIC {it(mese)}: stima busta vs paga del 27/{it(meseSucc(mese))}<Guida cosa={"Per station la stima della busta dei dipendenti contro la paga vera, voce per voce."} da={"La stima salvata in Fine mese e il report payroll \"Costi del personale PS\" del mese dopo."} come={"In ogni cella: stima · paga · scarto in percentuale. Verde entro ±5 %, giallo entro ±15 %, rosso oltre. Sotto, in piccolo: nel TOTALE la paga in % del fatturato Amazon della stessa station nel mese di competenza (imponibile delle fatture, come i ricavi del Conto economico; DLZ3 con DLZ2, DVN5 e DVN6 con DVN1); nelle altre voci la quota della voce sulla paga totale della station. Se il mese non è fatturato, o la station non è una DS, la percentuale sul fatturato non c'è."} perche={"Per vedere dove la stima dei dipendenti si allontana dalla paga vera."} /></h2>
            {sic && can(user, "costi.run") && <SalvaRiconciliazione mese={mese} popolazione="SIC" righe={sic.flatMap((s) => s.righe.map((r) => ({ station: s.station, voce: r.voce, stima: r.stima, consuntivo: r.consuntivo, delta: r.delta })))} />}
          </div>
          {!sic ? <p className="text-sm text-ink-muted">{!stimaSic ? <>Nessuna stima SIC salvata della busta del 27/{it(meseSucc(mese))} (<Link className="underline" href={`/costi/fine-mese?mese=${meseSucc(mese)}`}>Fine mese di {it(meseSucc(mese))}</Link>).</> : `Costi del personale ${it(meseSucc(mese))} non ancora caricati.`}</p> : (
            <div className="overflow-x-auto"><table className="table-base text-sm">
              <thead><tr><th>Station</th><th className="text-right">Teste / dip.</th>{sic[0].righe.map((r) => <th key={r.voce} className="text-right">{r.voce}<br /><span className="font-normal normal-case">stima · paga · Δ %</span></th>)}</tr></thead>
              <tbody>{sic.map((s) => <tr key={s.station}><td className="font-semibold">{s.station}</td><td className="text-right font-mono">{s.teste ?? "—"} / {s.dipendenti}</td>
                {s.righe.map((r) => { const tot = s.righe.find((x) => x.voce === "TOTALE")?.consuntivo; return <td key={r.voce} className={`text-right font-mono text-xs ${r.voce === "TOTALE" ? BG[r.colore] : ""}`}>{eur(r.stima)} · {eur(r.consuntivo)} · <span className={BG[r.colore]}>{pct(r.stima, r.consuntivo)}</span>{r.voce === "TOTALE" ? <Quota valore={r.consuntivo} base={fattDi(mese, s.station)} su="del fatturato" className="block" /> : <Quota valore={r.consuntivo || null} base={tot} su="del costo" className="block" />}</td>; })}</tr>)}</tbody>
            </table></div>
          )}
          <p className="mt-2 text-xs text-ink-muted">Altri istituti e assenze della paga × moltiplicatore oneri, per confrontarli con la stima (che li include). &quot;(non in anagrafica)&quot; = dipendenti della paga non trovati per nome nell&apos;anagrafica CDL. Colori: entro ±5 % verde, ±15 % giallo, oltre rosso.</p>
        </section>
      )}

      {agg && (
        <section className="card p-4 md:p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-[19px] font-semibold">Aggiorna parametri SIC (validi dal {it(agg.validaDal)})<Guida cosa={"I coefficienti dei dipendenti come sono oggi (Prima) e come verrebbero ricalcolati (Dopo), con il valore di ogni mese."} da={"il report payroll \"Costi del personale PS\" degli ultimi mesi e le ore dei tracking del mese prima di ciascuno"} come={"Costo orario = euro della paga ÷ ore del tracking del mese prima. Dopo = media degli ultimi mesi."} perche={"Per tenere la stima allineata alle paghe vere: con il pulsante i nuovi valori entrano nei Parametri."} /></h2>
            {can(user, "costi.parametri") && <AggiornaParametri validaDal={agg.validaDal} valori={agg.dopo} fonte={agg.fonte} />}
          </div>
          <p className="mb-3 text-sm text-ink-muted">€/h = € della paga / ore del tracking del mese prima (dalla stima SIC salvata), media mobile degli ultimi {agg.perMese.length} mesi: {agg.perMese.map((x) => `${it(x.pm)}${x.ore ? "" : " (senza ore: solo oneri e carenza)"}`).join(", ")}. Le tariffe STD non servono: si prendono sempre dall&apos;ultimo ADIT.</p>
          <table className="table-base text-sm"><thead><tr><th>Coefficiente</th><th className="text-right">Prima</th><th className="text-right">Dopo</th>{agg.perMese.map((x) => <th key={x.pm} className="text-right">paga {it(x.pm)}</th>)}</tr></thead>
            <tbody>{Object.keys(PARAMETRI).filter((k) => k.startsWith("SIC_")).map((k) => <tr key={k}><td>{PARAMETRI[k].etichetta}</td><td className="text-right font-mono">{agg.prima[k]?.toLocaleString("it-IT", { maximumFractionDigits: 4 }) ?? "—"}</td>
              <td className="text-right font-mono font-semibold">{agg.dopo[k]?.toLocaleString("it-IT", { maximumFractionDigits: 4 }) ?? "invariato"}</td>{agg.perMese.map((x) => <td key={x.pm} className="text-right font-mono">{x.coeff[k]?.toLocaleString("it-IT", { maximumFractionDigits: 4 }) ?? "—"}</td>)}</tr>)}</tbody></table>
        </section>
      )}

      <section className="card p-4 md:p-5">
        <h2 className="mb-3 text-[19px] font-semibold">Consuntivi caricati<Guida cosa={"L'elenco dei mesi per cui sono stati caricati la fattura dell'agenzia e il report delle paghe, con righe e totale."} da={"l'ADIT (fattura dell'agenzia) e il report payroll \"Costi del personale PS\", solo la parte Amazon (CDC 5569)"} come={"Somma degli importi per mese. Sotto, in piccolo, il peso sul fatturato Amazon di tutte le DS del mese di competenza (per il payroll, il mese prima della paga), imponibile delle fatture come nei ricavi del Conto economico; se il mese non è fatturato non compare."} perche={"Per sapere quali mesi hanno già il costo vero e quali aspettano il file."} /></h2>
        <div className="grid gap-4 md:grid-cols-2">
          <table className="table-base text-sm"><thead><tr><th>ADIT (mese)</th><th className="text-right">Righe</th><th className="text-right">€ CDC 5569</th></tr></thead>
            <tbody>{adit.map((a) => <tr key={a.mese}><td><Link className="underline" href={`?mese=${a.mese}`}>{it(a.mese)}</Link></td><td className="text-right font-mono">{a.righe.toLocaleString("it-IT")}</td><td className="text-right font-mono">{eur(a.costo)}<Quota valore={a.costo} base={fattDi(a.mese)} su="del fatturato" className="block" /></td></tr>)}</tbody></table>
          <table className="table-base text-sm"><thead><tr><th>Payroll (mese di paga)</th><th className="text-right">Righe</th><th className="text-right">€ CDC 5569</th></tr></thead>
            <tbody>{pay.map((a) => <tr key={a.mese}><td><Link className="underline" href={`?mese=${mesePrec(a.mese)}`}>{it(a.mese)}</Link></td><td className="text-right font-mono">{a.righe.toLocaleString("it-IT")}</td><td className="text-right font-mono">{eur(a.importo)}<Quota valore={a.importo} base={fattDi(mesePrec(a.mese))} su="del fatturato" className="block" /></td></tr>)}</tbody></table>
        </div>
      </section>

      <Fornitori cerca={(sp.cerca ?? "").slice(0, 80)} fornitore={sp.f != null ? sp.f.slice(0, 200) : null} cdc={sp.cdc === "5565" ? "5565" : "5569"} mese={q && /^\d{4}-\d{2}$/.test(q) ? q : null} />
    </div>
  );
}
