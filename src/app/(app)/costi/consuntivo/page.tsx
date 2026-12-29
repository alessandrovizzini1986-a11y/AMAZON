import { ricavoMese, ricaviPerDsMese } from "@/lib/fatture/ricaviMese";
import { Guida } from "@/components/Guida";
import Link from "next/link";
import { can } from "@/lib/rbac";
import { bloccato, puoAprire } from "@/components/navModel";
import { PageHeader } from "@/components/ui";
import { coefficientiMese, mediaMobile, riconciliaSic, riconciliaStd, type Colore } from "@/domain/costi/riconciliazione";
import { parametriAlla, PARAMETRI, SIC_MOLT_ONERI_RISERVA } from "@/domain/costi/parametri";
import { aditConfronto, anagraficaRighe, mesePrec, meseSucc, mesiAdit, mesiAditGls, mesiPayroll, parametri, payrollEuro, payrollPerStation, stimaSalvata, stimaSicPagataNel, utenteCosti, versioniCDL } from "../dati";
import { meseScritto } from "@/lib/mesi";
import { troppoLontani } from "../sintesi";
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

const eur = (v: number) => (Math.round(v) || 0).toLocaleString("it-IT", { useGrouping: "always" });
const it = (m: string) => m.split("-").reverse().join("/");
const pct = (s: number, c: number) => (c ? `${(((s - c) / c) * 100).toLocaleString("it-IT", { maximumFractionDigits: 1, signDisplay: "always", useGrouping: "always" })} %` : "—");
const BG: Record<Colore, string> = { verde: "bg-ok-soft text-ok", giallo: "bg-warn-soft text-warn", rosso: "bg-danger-soft text-danger", neutro: "" };
const pl = (n: number, uno: string, piu: string) => `${n.toLocaleString("it-IT", { useGrouping: "always" })} ${n === 1 ? uno : piu}`;
const MESI_CORTI = ["gen", "feb", "mar", "apr", "mag", "giu", "lug", "ago", "set", "ott", "nov", "dic"];
/** Mesi disegnati nel grafico in testa: gli ultimi, il resto è nella tabella «Costo vero, mese per mese». */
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
  const [adit, pay, versioni, par, aditGls] = await Promise.all([mesiAdit(), mesiPayroll(), versioniCDL(), parametri(), mesiAditGls()]);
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
  // costo vero del mese scelto: ADIT del mese (STD) e paga del mese dopo (SIC), gli stessi di «Costo vero, mese per mese»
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
  const nomeMese = meseScritto, corto = (m: string) => `${MESI_CORTI[Number(m.slice(5)) - 1]} ${m.slice(0, 4)}`;
  const stdLontano = troppoLontani(stdS, stdC), sicLontano = !!sicT && troppoLontani(sicT.stima, sicT.consuntivo);
  /** «La stima era…» sotto il costo vero: con uno scarto oltre il 100% niente percentuale, uno dei due numeri è da controllare. */
  const eraStima = (s: number, c: number) => (troppoLontani(s, c) ? `La stima era ${eur(s)} €: troppo lontana, uno dei due è da controllare.` : `La stima era ${eur(s)} € (${pct(s, c)}).`);
  const coeffSic = Object.keys(PARAMETRI).filter((k) => k.startsWith("SIC_"));

  return (
    <div className="flex flex-col gap-6">
      <PageHeader pagina="/costi/consuntivo" title="Consuntivo: il costo vero del personale"
        subtitle="Quanto abbiamo pagato davvero il personale Amazon, mese per mese, e quanto era giusta la stima." />

      <section className="card p-4 md:p-5" aria-label="Costo vero del personale">
        <h2 className="mb-1 text-[19px] font-semibold">Quanto è costato il personale{mese ? <span className="font-normal text-ink-muted"> · {nomeMese(mese)}</span> : null}<Guida
          cosa={"Il costo vero del personale Amazon nel mese scelto: i somministrati dalla fattura dell'agenzia e i dipendenti dalla paga. Sotto, lo stesso costo mese per mese e fino a che mese ci sono i file."}
          da={"la fattura dell'agenzia (ADIT) e le paghe (Costi del personale PS), solo la parte Amazon, caricate in fondo a questa pagina"}
          come={"Somministrati = somma della fattura del mese. Dipendenti = somma della paga del 27 del mese dopo, che è la busta con cui la pagina confronta la stima del mese. In piccolo il peso sul fatturato Amazon di tutte le station nello stesso mese; se il mese non è tutto in fattura la percentuale non c'è. Un file non ancora caricato è un dato che manca, non uno zero."}
          perche={"Per vedere subito il costo vero e quanto era giusta la stima, senza aprire le tabelle."} /></h2>
        <nav aria-label="Mese di lavoro" className="mb-3 flex items-center gap-1.5 overflow-x-auto py-1 text-sm [scrollbar-width:none] print:hidden max-sm:flex-nowrap sm:flex-wrap [&::-webkit-scrollbar]:hidden">
          <span className="shrink-0 text-ink-muted">Mese:</span>
          {mesi.map((m) => <Link key={m} href={`?mese=${m}`} aria-current={m === mese ? "page" : undefined} className={`inline-flex min-h-10 shrink-0 items-center whitespace-nowrap rounded-full border px-3 py-1 ${m === mese ? "border-brand bg-brand-light font-semibold text-brand" : "border-[#d5dbe3] bg-surface-raised hover:border-brand hover:text-brand"}`}>{corto(m)}</Link>)}
          {!mesi.length && <span className="text-ink-muted">non c&apos;è ancora nessun costo vero{can(user, "costi.run") ? <>: <a className="text-brand underline" href="#carica">carica il primo file</a></> : null}</span>}
        </nav>
        <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-3">
          <Numero href="#std" etichetta="Somministrati" valore={aditM ? `${eur(aditM.costo)} €` : null}>
            <span>{stdLontano ? <span className="badge-warn">da guardare</span> : <BadgeDato info={{ stato: aditM ? "definitivo" : "mancante", periodo: mese ? corto(mese) : undefined, fonte: "fattura dell'agenzia (ADIT)" }} />}</span>
            {aditM && mese ? <Quota valore={aditM.costo} base={fattDi(mese)} su="del fatturato" className="block" /> : null}
            <span className="text-xs text-ink-muted">{!mese ? "Non c'è ancora nessun file." : !aditM ? "Manca la fattura dell'agenzia (ADIT)." : stdS !== null && stdC !== null ? eraStima(stdS, stdC) : "Non c'è una stima salvata da confrontare."}</span>
          </Numero>
          <Numero href="#sic" etichetta="Dipendenti" valore={payM ? `${eur(payM.importo)} €` : null}>
            <span>{sicLontano ? <span className="badge-warn">da guardare</span> : <BadgeDato info={{ stato: payM ? "definitivo" : "mancante", periodo: mese && payM ? `paga di ${corto(meseSucc(mese))}` : undefined, fonte: "paghe (Costi del personale PS): la paga del 27 del mese dopo" }} />}</span>
            {payM && mese ? <Quota valore={payM.importo} base={fattDi(mese)} su="del fatturato" className="block" /> : null}
            <span className="text-xs text-ink-muted">{!mese ? "Non c'è ancora nessun file." : !payM ? `Vale la paga del 27 ${nomeMese(meseSucc(mese))}: qui non c'è ancora.` : sicT ? eraStima(sicT.stima, sicT.consuntivo) : "Non c'è una stima salvata da confrontare."}</span>
          </Numero>
          <a href="#caricati" className="col-span-2 flex flex-col gap-0.5 rounded-control border border-line bg-surface p-3 hover:bg-surface-sunken md:col-span-1 md:p-4">
            <span className="text-sm text-ink-muted">Fino a che mese ci sono i dati</span>
            <span className="flex flex-wrap items-baseline gap-x-4 gap-y-0.5 md:flex-col">
              <span className="text-sm">Fattura dell&apos;agenzia: <b className="text-[17px] tabular-nums md:text-[19px]">{adit[0] ? corto(adit[0].mese) : <span className="text-ink-faint">—</span>}</b></span>
              <span className="text-sm">Paghe: <b className="text-[17px] tabular-nums md:text-[19px]">{pay[0] ? corto(pay[0].mese) : <span className="text-ink-faint">—</span>}</b></span>
            </span>
            {mese && mesi[0] && mese !== mesi[0] ? <span className="text-xs text-ink-muted">Stai guardando {nomeMese(mese)}: l&apos;ultimo mese con un file è {nomeMese(mesi[0])}.</span> : null}
          </a>
        </div>
        <figure className="m-0">
          <figcaption className="mb-2 text-sm font-semibold">Costo vero mese per mese</figcaption>
          <LineeMese formato="euro" altezza={200} descrizione="Costo vero del personale mese per mese: somministrati dalla fattura dell'agenzia e dipendenti dalla paga del mese dopo."
            vaiA="/costi/consuntivo?mese={mese}" scelto={mese}
            mesi={mesiGrafico.map((m) => { const a = costoStd(m), p = costoSic(m); return { chiave: m, etichetta: `${MESI_CORTI[Number(m.slice(5)) - 1]}${m.endsWith("-01") ? ` ${m.slice(2, 4)}` : ""}`, nome: nomeMese(m), pieno: a !== null && p !== null, nota: a === null && p === null ? "Per questo mese non c'è ancora nessun file." : a === null ? "Manca la fattura dell'agenzia." : p === null ? "Manca la paga del mese dopo." : undefined }; })}
            serie={[{ nome: "Somministrati, fattura dell'agenzia", colore: COLORI.blu, valori: mesiGrafico.map(costoStd) }, { nome: "Dipendenti, paga del mese dopo", colore: COLORI.arancio, valori: mesiGrafico.map(costoSic) }]} />
          {mesi.length > 0 && <p className="mt-2 text-xs text-ink-muted">Tocca un mese per vederlo. Tutti i mesi sono in <a className="text-brand underline" href="#caricati">Costo vero, mese per mese</a>.{can(user, "costi.run") ? <> Hai un file nuovo? <a className="text-brand underline" href="#carica">Caricalo in fondo alla pagina</a>.</> : null}</p>}
        </figure>
      </section>

      {mese && (
        <Esplodi id="std" titolo={`Somministrati di ${nomeMese(mese)}: stima contro fattura dell'agenzia`}
          riassunto={std && stdS !== null && stdC !== null ? <>Stima {eur(stdS)} €, fattura {eur(stdC)} €: <b>{stdLontano ? "troppo lontane, uno dei due è da controllare" : pct(stdS, stdC)}</b></> : !stimaStd ? "Manca la stima salvata in Fine mese." : "Manca la fattura dell'agenzia (ADIT)."}>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-semibold">Station per station<Guida cosa={"Per station la stima del costo dei somministrati contro la fattura vera dell'agenzia, con le cause della differenza."} da={"La stima salvata in Fine mese (i tracking delle presenze) e la fattura dell'agenzia (ADIT) dello stesso mese."} come={"Differenza = stima − fattura. Le colonne a destra dicono da cosa viene: tariffe, ore, trasferte, voci che il tracking non ha, voci che la stima non prevede, residui di altri mesi. Sotto stima e fattura, in piccolo, il peso sul fatturato Amazon della stessa station e dello stesso mese (DLZ3 conta con DLZ2, DVN5 e DVN6 con DVN1); nel totale, sul fatturato di tutte le station. Nel dettaglio voce per voce, sotto gli euro, la quota della voce sul costo totale della station. Se il mese non è in fattura la percentuale non c'è."} perche={"Per capire se la stima sbaglia sulle ore o sui prezzi, e correggere il mese dopo."} /></h3>
            {std && can(user, "costi.run") && <SalvaRiconciliazione mese={mese} popolazione="STD" righe={[...std.righe.map((r) => ({ station: r.station, voce: r.voce, stima: r.stima, consuntivo: r.consuntivo, delta: r.delta })), ...std.sintesi.map((s) => ({ station: s.station, voce: "TOTALE", stima: s.stima, consuntivo: s.consuntivo, delta: s.delta }))]} />}
          </div>
          {!std ? <p className="text-sm text-ink-muted">{!stimaStd ? <>Per {nomeMese(mese)} manca la stima dei somministrati: si salva in <Link className="underline" href={`/costi/fine-mese?mese=${mese}`}>Fine mese</Link>.</> : `Manca la fattura dell'agenzia (ADIT) di ${nomeMese(mese)}: si carica in fondo a questa pagina.`}</p> : (
            <>
              <div className="overflow-x-auto"><table className="table-base text-sm">
                <thead><tr><th>Station</th><th className="text-right">Stima €</th><th className="text-right">Fattura €</th><th className="text-right">Differenza €</th><th className="whitespace-nowrap text-right">%</th><th className="text-right">di cui tariffe</th><th className="text-right">ore</th><th className="text-right">trasferte</th><th className="text-right">voci fuori dal tracking</th><th className="text-right">voci non previste</th><th className="text-right">altri mesi</th></tr></thead>
                <tbody>{std.sintesi.map((s) => <tr key={s.station}><td className="font-semibold">{s.station}</td><td className="text-right font-mono">{eur(s.stima)}<Quota valore={s.stima} base={fattDi(mese, s.station)} su="del fatturato" className="block" /></td><td className="text-right font-mono">{eur(s.consuntivo)}<Quota valore={s.consuntivo} base={fattDi(mese, s.station)} su="del fatturato" className="block" /></td><td className="text-right font-mono">{eur(s.delta)}</td><td className={`text-right font-mono ${BG[s.colore]}`}>{pct(s.stima, s.consuntivo)}</td>
                  {[s.tariffe, s.ore, s.trasferte, s.nonTracking, s.nonModellate, s.residui].map((v, i) => <td key={i} className="text-right font-mono">{eur(v)}</td>)}</tr>)}
                  {(() => { const S = std.sintesi.reduce((a, s) => a + s.stima, 0), C = std.sintesi.reduce((a, s) => a + s.consuntivo, 0); return <tr className="font-semibold"><td>Totale</td><td className="text-right font-mono">{eur(S)}<Quota valore={S} base={fattDi(mese)} su="del fatturato" className="block" /></td><td className="text-right font-mono">{eur(C)}<Quota valore={C} base={fattDi(mese)} su="del fatturato" className="block" /></td><td className="text-right font-mono">{eur(S - C)}</td><td className="text-right font-mono">{pct(S, C)}</td>{(["tariffe", "ore", "trasferte", "nonTracking", "nonModellate", "residui"] as const).map((k) => <td key={k} className="text-right font-mono">{eur(std.sintesi.reduce((a, s) => a + s[k], 0))}</td>)}</tr>; })()}
                </tbody>
              </table></div>
              <div className="mt-3"><Esplodi dentro id="std-voci" titolo="Voce per voce" riassunto={pl(std.righe.length, "riga", "righe")}>
                <div className="overflow-x-auto"><table className="table-base text-xs">
                  <thead><tr><th>Station</th><th>Voce</th><th className="text-right">Ore stima</th><th className="text-right">Ore fattura</th><th className="text-right">€ stima</th><th className="text-right">€ fattura</th><th className="text-right">Differenza €</th><th className="text-right">%</th></tr></thead>
                  <tbody>{std.righe.map((r) => <tr key={r.station + r.voce}><td>{r.station}</td><td>{r.voce}</td><td className="text-right font-mono">{r.oreStima?.toLocaleString("it-IT", { maximumFractionDigits: 1, useGrouping: "always" }) ?? ""}</td><td className="text-right font-mono">{r.oreCons?.toLocaleString("it-IT", { maximumFractionDigits: 1, useGrouping: "always" }) ?? ""}</td><td className="text-right font-mono">{eur(r.stima)}<Quota valore={r.stima || null} base={std.sintesi.find((x) => x.station === r.station)?.stima} su="del costo" className="block" /></td><td className="text-right font-mono">{eur(r.consuntivo)}<Quota valore={r.consuntivo || null} base={std.sintesi.find((x) => x.station === r.station)?.consuntivo} su="del costo" className="block" /></td><td className="text-right font-mono">{eur(r.delta)}</td><td className={`text-right font-mono ${BG[r.colore]}`}>{pct(r.stima, r.consuntivo)}</td></tr>)}</tbody>
                </table></div>
              </Esplodi></div>
            </>
          )}
        </Esplodi>
      )}

      <SezioneMog mese={q && /^\d{4}-\d{2}$/.test(q) ? q : null} />

      {mese && (
        <Esplodi id="sic" titolo={`Dipendenti di ${nomeMese(mese)}: stima contro la paga del 27 ${nomeMese(meseSucc(mese))}`}
          riassunto={sic && sicT ? <>Stima {eur(sicT.stima)} €, paga {eur(sicT.consuntivo)} €: <b>{sicLontano ? "troppo lontane, uno dei due è da controllare" : pct(sicT.stima, sicT.consuntivo)}</b></> : !stimaSic ? "Manca la stima salvata in Fine mese." : `Manca la paga di ${nomeMese(meseSucc(mese))}.`}>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-semibold">Station per station, voce per voce<Guida cosa={"Per station la stima della busta dei dipendenti contro la paga vera, voce per voce."} da={"La stima salvata in Fine mese e le paghe (Costi del personale PS) del mese dopo."} come={"In ogni cella: stima · paga · differenza in percentuale. Verde entro ±5 %, giallo entro ±15 %, rosso oltre. Le voci aggiuntive e le assenze della paga sono moltiplicate per gli oneri, perché la stima li comprende. Sotto, in piccolo: nel totale la paga in % del fatturato Amazon della stessa station nel mese di lavoro (DLZ3 con DLZ2, DVN5 e DVN6 con DVN1); nelle altre voci la quota sulla paga totale della station. Se il mese non è in fattura la percentuale non c'è. La riga Totale somma le station; lì la percentuale è sul fatturato di tutte."} perche={"Per vedere dove la stima dei dipendenti si allontana dalla paga vera."} /></h3>
            {sic && can(user, "costi.run") && <SalvaRiconciliazione mese={mese} popolazione="SIC" righe={sic.flatMap((s) => s.righe.map((r) => ({ station: s.station, voce: r.voce, stima: r.stima, consuntivo: r.consuntivo, delta: r.delta })))} />}
          </div>
          {!sic ? <p className="text-sm text-ink-muted">{!stimaSic ? <>Manca la stima della busta del 27 {nomeMese(meseSucc(mese))}: si salva in <Link className="underline" href={`/costi/fine-mese?mese=${meseSucc(mese)}`}>Fine mese di {nomeMese(meseSucc(mese))}</Link>.</> : `Mancano le paghe di ${nomeMese(meseSucc(mese))}: si caricano in fondo a questa pagina.`}</p> : (
            <div className="overflow-x-auto"><table className="table-base text-sm">
              <thead><tr><th>Station</th><th className="text-right">Persone: stima / paga</th>{sic[0].righe.map((r) => <th key={r.voce} className="text-right">{r.voce}<br /><span className="font-normal normal-case">stima · paga · %</span></th>)}</tr></thead>
              <tbody>{sic.map((s) => <tr key={s.station}><td className="font-semibold">{s.station}</td><td className="text-right font-mono">{s.teste ?? "—"} / {s.dipendenti}</td>
                {s.righe.map((r) => { const tot = s.righe.find((x) => x.voce === "TOTALE")?.consuntivo; return <td key={r.voce} className={`text-right font-mono text-xs ${r.voce === "TOTALE" ? BG[r.colore] : ""}`}>{eur(r.stima)} · {eur(r.consuntivo)} · <span className={BG[r.colore]}>{pct(r.stima, r.consuntivo)}</span>{r.voce === "TOTALE" ? <Quota valore={r.consuntivo} base={fattDi(mese, s.station)} su="del fatturato" className="block" /> : <Quota valore={r.consuntivo || null} base={tot} su="del costo" className="block" />}</td>; })}</tr>)}
                {sicTot && <tr className="font-semibold"><td>Totale</td><td className="text-right font-mono">{sicTeste ?? "—"} / {sic.reduce((a, s) => a + s.dipendenti, 0)}</td>
                  {sicTot.map((v) => <td key={v.voce} className="text-right font-mono text-xs">{eur(v.stima)} · {eur(v.consuntivo)} · {pct(v.stima, v.consuntivo)}{v.voce === "TOTALE" ? <Quota valore={v.consuntivo} base={fattDi(mese)} su="del fatturato" className="block" /> : <Quota valore={v.consuntivo || null} base={sicT?.consuntivo} su="del costo" className="block" />}</td>)}</tr>}
              </tbody>
            </table></div>
          )}
          <p className="mt-2 text-xs text-ink-muted">«(non in anagrafica)» = persone della paga che non sono nel file dei costi (CDL). Verde entro il 5%, giallo entro il 15%, rosso oltre.</p>
        </Esplodi>
      )}

      {agg && (
        <Esplodi id="parametri" titolo="Rifai i coefficienti dei dipendenti" riassunto={<>Dalle paghe di {agg.perMese.map((x) => corto(x.pm)).join(", ")}: {pl(coeffSic.filter((k) => agg.dopo[k] !== undefined).length, "coefficiente nuovo", "coefficienti nuovi")} su {coeffSic.length}, dal {it(agg.validaDal)}</>}>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-semibold">Prima e dopo, dal {it(agg.validaDal)}<Guida cosa={"I coefficienti dei dipendenti come sono oggi (Prima) e come verrebbero ricalcolati (Dopo), con il valore di ogni mese."} da={"le paghe (Costi del personale PS) degli ultimi mesi e le ore dei tracking del mese prima di ciascuno"} come={"Costo orario = euro della paga ÷ ore del tracking del mese prima. Dopo = media degli ultimi mesi. Le tariffe dei somministrati non servono: si prendono sempre dall'ultima fattura dell'agenzia."} perche={"Per tenere la stima vicina alle paghe vere: con il pulsante i valori nuovi entrano nei Parametri."} /></h3>
            {can(user, "costi.parametri") && <AggiornaParametri validaDal={agg.validaDal} valori={agg.dopo} fonte={agg.fonte} />}
          </div>
          <p className="mb-3 text-sm text-ink-muted">«Dopo» è la media delle paghe di {agg.perMese.map((x) => `${nomeMese(x.pm)}${x.ore ? "" : " (senza ore: solo oneri e carenza)"}`).join(", ")}.</p>
          <div className="overflow-x-auto"><table className="table-base text-sm"><thead><tr><th>Coefficiente</th><th className="text-right">Prima</th><th className="text-right">Dopo</th>{agg.perMese.map((x) => <th key={x.pm} className="text-right">paga {corto(x.pm)}</th>)}</tr></thead>
            <tbody>{coeffSic.map((k) => <tr key={k}><td>{PARAMETRI[k].etichetta}</td><td className="text-right font-mono">{agg.prima[k]?.toLocaleString("it-IT", { maximumFractionDigits: 4, useGrouping: "always" }) ?? "—"}</td>
              <td className="text-right font-mono font-semibold">{agg.dopo[k]?.toLocaleString("it-IT", { maximumFractionDigits: 4, useGrouping: "always" }) ?? "invariato"}</td>{agg.perMese.map((x) => <td key={x.pm} className="text-right font-mono">{x.coeff[k]?.toLocaleString("it-IT", { maximumFractionDigits: 4, useGrouping: "always" }) ?? "—"}</td>)}</tr>)}</tbody></table></div>
        </Esplodi>
      )}

      <Esplodi id="caricati" titolo="Costo vero, mese per mese" riassunto={adit.length || pay.length ? <>Fatture dell&apos;agenzia: {pl(adit.length, "mese", "mesi")}{adit[0] ? <>, fino a {nomeMese(adit[0].mese)}</> : null} · paghe: {pl(pay.length, "mese", "mesi")}{pay[0] ? <>, fino a {nomeMese(pay[0].mese)}</> : null}</> : "Non c'è ancora nessun file."}>
        <h3 className="mb-3 font-semibold">I file caricati<Guida cosa={"L'elenco dei mesi per cui sono stati caricati la fattura dell'agenzia e il report delle paghe, con righe e totale."} da={"la fattura dell'agenzia (ADIT) e le paghe (Costi del personale PS), la parte Amazon; della fattura c'è a parte anche GLS Bologna"} come={"Somma degli importi per mese. Amazon e GLS non si sommano mai. Sotto, in piccolo, il peso sul fatturato Amazon di tutte le station nel mese di lavoro (per le paghe, il mese prima); se il mese non è tutto in fattura non compare. La riga Totale somma i mesi caricati."} perche={"Per sapere quali mesi hanno già il costo vero e quali aspettano il file."} /></h3>
        <div className="grid gap-4 md:grid-cols-2">
          <div className="overflow-x-auto"><table className="table-base text-sm"><thead><tr><th>Fattura dell&apos;agenzia di</th><th className="text-right">Righe</th><th className="text-right">Amazon €</th></tr></thead>
            <tbody>{adit.map((a) => <tr key={a.mese}><td><Link className="underline" href={`?mese=${a.mese}`}>{nomeMese(a.mese)}</Link></td><td className="text-right font-mono">{a.righe.toLocaleString("it-IT", { useGrouping: "always" })}</td><td className="text-right font-mono">{eur(a.costo)}<Quota valore={a.costo} base={fattDi(a.mese)} su="del fatturato" className="block" /></td></tr>)}
              {adit.length > 0 && <tr className="font-semibold"><td>Totale</td><td className="text-right font-mono">{adit.reduce((t, a) => t + a.righe, 0).toLocaleString("it-IT", { useGrouping: "always" })}</td><td className="text-right font-mono">{eur(adit.reduce((t, a) => t + a.costo, 0))}</td></tr>}
            </tbody></table>
            <h4 className="mb-2 mt-4 text-sm font-semibold">GLS Bologna, dalla stessa fattura</h4>
            {!aditGls ? <p className="text-sm text-ink-muted">Non riesco a leggerla adesso. Ricarica la pagina.</p> : !aditGls.length ? <p className="text-sm text-ink-muted">Non c&apos;è ancora nessun mese: arriva con la prossima fattura ADIT che carichi.</p> : (
              <table className="table-base text-sm"><thead><tr><th>Fattura dell&apos;agenzia di</th><th className="text-right">Righe</th><th className="text-right">GLS €</th></tr></thead>
                <tbody>{aditGls.map((a) => <tr key={a.mese}><td>{nomeMese(a.mese)}</td><td className="text-right font-mono">{a.righe.toLocaleString("it-IT", { useGrouping: "always" })}</td><td className="text-right font-mono">{eur(a.costo)}</td></tr>)}
                  <tr className="font-semibold"><td>Totale</td><td className="text-right font-mono">{aditGls.reduce((t, a) => t + a.righe, 0).toLocaleString("it-IT", { useGrouping: "always" })}</td><td className="text-right font-mono">{eur(aditGls.reduce((t, a) => t + a.costo, 0))}</td></tr>
                </tbody></table>)}
          </div>
          <div className="overflow-x-auto"><table className="table-base text-sm"><thead><tr><th>Paga di</th><th className="text-right">Righe</th><th className="text-right">Amazon €</th></tr></thead>
            <tbody>{pay.map((a) => <tr key={a.mese}><td><Link className="underline" href={`?mese=${mesePrec(a.mese)}`}>{nomeMese(a.mese)}</Link></td><td className="text-right font-mono">{a.righe.toLocaleString("it-IT", { useGrouping: "always" })}</td><td className="text-right font-mono">{eur(a.importo)}<Quota valore={a.importo} base={fattDi(mesePrec(a.mese))} su="del fatturato" className="block" /></td></tr>)}
              {pay.length > 0 && <tr className="font-semibold"><td>Totale</td><td className="text-right font-mono">{pay.reduce((t, a) => t + a.righe, 0).toLocaleString("it-IT", { useGrouping: "always" })}</td><td className="text-right font-mono">{eur(pay.reduce((t, a) => t + a.importo, 0))}</td></tr>}
            </tbody></table></div>
        </div>
      </Esplodi>

      <Fornitori cerca={(sp.cerca ?? "").slice(0, 80)} fornitore={sp.f != null ? sp.f.slice(0, 200) : null} cdc={sp.cdc === "5565" ? "5565" : "5569"} mese={q && /^\d{4}-\d{2}$/.test(q) ? q : null} aperta={sp.fornitori === "1"} puoCaricare={can(user, "import.run") && puoAprire(user, "/fatture-amazon/rimborsi/consuntivo")} />

      {can(user, "costi.run") && <ConsuntivoClient righeCdl={righeCdl} vedeBuste={!!user.superAdmin} puoGls={!bloccato("/costi/gls", user.nascosti ?? [])} />}
    </div>
  );
}
