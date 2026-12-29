"use client";

import { Quota } from "@/components/Quota";
import { Guida } from "@/components/Guida";
import { SelettoreMese } from "@/components/SelettoreMese";
import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { ConfrontoPrima } from "@/components/ConfrontoPrima";
import { useRouter } from "next/navigation";
import { Dropzone } from "@/components/Dropzone";
import { CDC_GLS } from "@/domain/gls/costo";
import { workbookToGrids } from "@/lib/presenze/excelGrid";
import { aggregaAdit, costoAdit, isAdit, leggiAdit, VOCI_ORE, type RigaAdit, type RigaAditGls } from "@/domain/costi/adit";
import { componentiPerStation, isPayroll, leggiPayroll, meseDaNomePayroll, nomeKey, stationPerDipendente, totalePayroll, type RigaPayroll } from "@/domain/costi/payroll";
import { bucket } from "@/domain/costi/sic";
import { CAMPI_ORE, NOME_CAMPO, isReportOreAdecco, leggiReportOre, type GiornoAdecco } from "@/domain/personale/oreAdecco";
import type { RigaCDL } from "@/domain/costi/anagrafica";
import { riferimentoPrima, aggiornaParametri, concludiImportOreAdecco, importaOreAdecco, concludiImportAdit, concludiImportPayroll, importaAdit, importaAditGls, importaPayroll, salvaPayrollGls, salvaRiconciliazione } from "../actions";
import { aditGlsNonSalvata, bottoneAdit, bottonePayroll, esitoAdit, esitoPayroll, parteGlsNonSalvata, righeParteAdit, righePayroll, type PartiAdit, type PartiPayroll } from "./sintesi";
import { Aiuto } from "@/components/Aiuto";
import { NonAncoraSalvato, useDaConfermare } from "@/components/InVista";
import { erroreLeggendo, erroreSalvando } from "@/lib/erroreClient";
import { meseScritto } from "@/lib/mesi";

const eur = (v: number) => v.toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: "always" });
const it = (d: string) => d.split("-").reverse().join("/"), num = (n: number) => n.toLocaleString("it-IT", { useGrouping: "always" } as Intl.NumberFormatOptions);

type Letto =
  | { tipo: "ADIT"; nome: string; meseFattura: string; righe: RigaAdit[]; /** GLS Bologna (CDC 5565), in una tabella sua; null = nel file non si riconosce */ gls: RigaAditGls[] | null; altriCdc: number; esclusi: number }
  | { tipo: "PAYROLL"; nome: string; mesePaga: string; righe: (RigaPayroll & { station: string | null })[]; dipendenti: number; altriCdc: number; /** la parte GLS (CDC 5565) dello stesso file: si salva insieme, in una tabella sua */ gls: { righe: RigaPayroll[]; dipendenti: number } }
  | { tipo: "ORE"; nome: string; mese: string; giorni: GiornoAdecco[]; altriClienti: number };

/** Quanto c'è nel file per ogni appalto: due totali, mai sommati. */
const parti = (l: Extract<Letto, { tipo: "PAYROLL" }>): PartiPayroll => ({
  amazon: { righe: l.righe.length, dipendenti: l.dipendenti, totale: totalePayroll(l.righe) },
  gls: { righe: l.gls.righe.length, dipendenti: l.gls.dipendenti, totale: totalePayroll(l.gls.righe) },
});

const teste = (xs: readonly { cf: string }[]) => new Set(xs.map((x) => x.cf)).size;
const partiAdit = (l: Extract<Letto, { tipo: "ADIT" }>): PartiAdit => ({
  amazon: { righe: l.righe.length, persone: teste(l.righe), costo: costoAdit(l.righe) },
  gls: l.gls && { righe: l.gls.length, persone: teste(l.gls), costo: costoAdit(l.gls) },
});

/** Il pulsante che salva dice sempre quale file e quale mese; la riga in testa all'anteprima lo chiama con lo stesso nome. */
const bottone = (l: Letto) => (l.tipo === "ADIT" ? bottoneAdit(partiAdit(l), l.meseFattura) : l.tipo === "ORE" ? `Salva le ore di Adecco di ${meseScritto(l.mese)}` : bottonePayroll(parti(l), l.mesePaga));

/** Import dal contenuto: estrazione ADIT, Report ore lavorate di Adecco o "Costi del personale PS". */
export function ConsuntivoClient({ righeCdl, vedeBuste, puoGls }: { righeCdl: Pick<RigaCDL, "cognome" | "nome" | "station" | "contratto">[]; /** Buste paga la apre solo il titolare */ vedeBuste: boolean; /** può aprire Costo del personale GLS, che usa la parte GLS del payroll */ puoGls: boolean }) {
  const router = useRouter();
  const [lavoro, setLavoro] = useState(false);
  const [stato, setStato] = useState("");
  const [errore, setErrore] = useState<string | null>(null);
  const [letto, setLetto] = useState<Letto | null>(null);
  const [fatto, setFatto] = useState<ReactNode>(null);
  const daConfermare = useDaConfermare<HTMLDivElement>(!!letto);
  // il caricamento sta in fondo alla pagina: quando c'è qualcosa da leggere (lettura, errore, esito)
  // la zona si porta in vista da sola, anche se il file è arrivato da un'altra pagina («Portalo lì e caricalo»).
  // L'anteprima da confermare ci viene per conto suo (useDaConfermare)
  const zona = useRef<HTMLElement>(null);
  const daVedere = !letto && (lavoro || !!errore || !!fatto);
  useEffect(() => { if (daVedere) zona.current?.scrollIntoView({ block: "nearest" }); }, [daVedere]);

  const leggi = async (files: File[]) => {
    const f = files[0];
    if (!f) return;
    setLavoro(true); setErrore(null); setLetto(null); setFatto(null); setStato(`Leggo ${f.name}…`);
    try {
      const g = await workbookToGrids(await f.arrayBuffer());
      if (isAdit(g)) setLetto({ tipo: "ADIT", nome: f.name, ...leggiAdit(g) });
      else if (isReportOreAdecco(g)) { const r = leggiReportOre(g); setLetto({ tipo: "ORE", nome: f.name, mese: r.mese, giorni: r.giorni, altriClienti: r.altriClienti }); }
      else if (isPayroll(g)) {
        const p = leggiPayroll(g);
        const st = stationPerDipendente(p.righe, righeCdl);
        const contr = new Map(righeCdl.map((a) => [nomeKey(`${a.cognome} ${a.nome}`), a.contratto]));
        const righe = p.righe.map((r) => {
          let istituto = r.istituto;
          if (istituto === "STR") { const c = contr.get(nomeKey(r.dipe)); const b = c === undefined ? null : bucket(c); istituto = b === null ? "STR_ND" : b === "CTI FT" || b === "DISPATCHER" ? "STR_FT" : "STR_PT"; }
          return { ...r, istituto, station: st.get(r.dipe) ?? null };
        });
        setLetto({ tipo: "PAYROLL", nome: f.name, mesePaga: meseDaNomePayroll(f.name) ?? "", righe, dipendenti: p.dipendenti, altriCdc: p.altriCdc, gls: leggiPayroll(g, CDC_GLS) });
      } else throw new Error("Non riconosco questo file. Qui servono la fattura dell'agenzia (ADIT, con il foglio «Estrazione…»), il Report ore lavorate di Adecco o le paghe (Costi del personale PS, con il foglio «det»).");
    } catch (e) { setErrore(erroreLeggendo(e)); } finally { setLavoro(false); setStato(""); }
  };

  const salva = async () => {
    if (!letto) return;
    setLavoro(true); setErrore(null);
    try {
      if (letto.tipo === "ADIT") {
        const x = partiAdit(letto), m = letto.meseFattura, gls = letto.gls ?? [];
        if (!x.amazon.righe && !gls.length) throw new Error("Nel file non c'è nessuna riga di Amazon né di GLS Bologna: non ho niente da salvare.");
        // una parte che nel file non c'è non si tocca: il mese già salvato resta
        for (let i = 0; i < letto.righe.length; i += 2000) { setStato(`Salvo le righe: ${num(Math.min(i + 2000, letto.righe.length))} di ${num(letto.righe.length)}…`); await importaAdit({ meseFattura: letto.meseFattura, righe: letto.righe.slice(i, i + 2000), primo: i === 0 }); }
        if (x.amazon.righe) await concludiImportAdit({ meseFattura: m, file: letto.nome, righe: letto.righe.length, costo: x.amazon.costo });
        try {
          for (let i = 0; i < gls.length; i += 2000) { setStato(`GLS, salvo le righe: ${num(Math.min(i + 2000, gls.length))} di ${num(gls.length)}…`); await importaAditGls({ meseFattura: m, righe: gls.slice(i, i + 2000), primo: i === 0 }); }
        } catch (e) { throw new Error(aditGlsNonSalvata(m, x.amazon.righe > 0, erroreSalvando(e))); }
        setFatto(esitoAdit(x, m));
      } else if (letto.tipo === "ORE") {
        for (let i = 0; i < letto.giorni.length; i += 4000) { setStato(`Salvo le righe: ${num(Math.min(i + 4000, letto.giorni.length))} di ${num(letto.giorni.length)}…`); await importaOreAdecco({ mese: letto.mese, righe: letto.giorni.slice(i, i + 4000), primo: i === 0 }); }
        const persone = new Set(letto.giorni.map((g) => g.cf)).size;
        await concludiImportOreAdecco({ mese: letto.mese, file: letto.nome, righe: letto.giorni.length, persone });
        setFatto(<>Ore di Adecco di {meseScritto(letto.mese)} salvate ✓ {persone} persone. Il confronto con il tracking è <Link className="underline" href={`/presenze/fine-mese?mese=${letto.mese}`}>giorno per giorno in Presenze Amazon → Fine mese</Link>{vedeBuste ? <> e <Link className="underline" href={`/personale-buste?scheda=tracking&adecco=${letto.mese}#adecco`}>per tutto il mese in Buste paga → Tracking</Link></> : " e, per tutto il mese, in Buste paga → Tracking"}.</>);
      } else {
        if (!/^\d{4}-\d{2}$/.test(letto.mesePaga)) throw new Error("Scegli il mese di paga, poi salva.");
        const x = parti(letto), m = letto.mesePaga, gls = letto.gls.righe;
        if (!x.amazon.righe && !x.gls.righe) throw new Error("Nel file non c'è nessuna riga di Amazon né di GLS: non ho niente da salvare.");
        // una parte che nel file non c'è non si tocca: il mese già salvato resta
        if (x.amazon.righe) {
          for (let i = 0; i < letto.righe.length; i += 4000) { setStato(`Amazon, salvo le righe: ${num(Math.min(i + 4000, letto.righe.length))} di ${num(letto.righe.length)}…`); await importaPayroll({ mesePaga: m, righe: letto.righe.slice(i, i + 4000).map(({ station, ...r }) => ({ ...r, station })), primo: i === 0 }); }
          await concludiImportPayroll({ mesePaga: m, file: letto.nome, righe: letto.righe.length, totale: x.amazon.totale, dipendenti: letto.dipendenti, nonInAnagrafica: componentiPerStation(letto.righe)["(non in anagrafica)"]?.dipendenti ?? 0 });
        }
        try {
          for (let i = 0; i < gls.length; i += 4000) { setStato(`GLS, salvo le righe: ${num(Math.min(i + 4000, gls.length))} di ${num(gls.length)}…`); await salvaPayrollGls({ mese: m, righe: gls.slice(i, i + 4000), primo: i === 0 }); }
        } catch (e) { throw new Error(parteGlsNonSalvata(m, x.amazon.righe > 0, erroreSalvando(e))); }
        setFatto(<>{esitoPayroll(x, m)}{x.gls.righe > 0 && <> {puoGls ? <Link className="underline" href={`/costi/gls?mese=${m}`}>Costo del personale GLS di {meseScritto(m)}</Link> : <>Costo del personale GLS di {meseScritto(m)}</>} adesso usa la busta vera: da lì va salvato per arrivare in «Quanto ci resta».</>}</>);
      }
      setLetto(null); router.refresh();
    } catch (e) { setErrore(erroreSalvando(e)); } finally { setLavoro(false); setStato(""); }
  };

  return (
    <section ref={zona} id="carica" aria-label="Carica il costo vero" className="flex scroll-mt-28 flex-col gap-3">
      <h2 className="text-[17px] font-semibold">Carica il costo vero<Guida cosa={"Il punto dove trascini i file del costo vero: la fattura dell'agenzia o le paghe."} da={"la fattura dell'agenzia (ADIT) e le paghe (Costi del personale PS)"} come={"La stima dei somministrati si confronta con la fattura dello stesso mese; quella dei dipendenti con la paga del mese dopo. Il Report ore lavorate serve al confronto con il tracking."} perche={"Senza il costo vero la pagina non può confrontare la stima."} /></h2>
      <p className="text-sm text-ink-muted">La fattura dell&apos;agenzia (ADIT) e il Report ore lavorate arrivano insieme da Adecco, circa 5 settimane dopo il mese. Le paghe (Costi del personale PS) arrivano dopo il 27.</p>
      <Dropzone compatta riservato titolo="Trascina qui la fattura ADIT o i Costi del personale PS" tipi={["adit", "ore-adecco", "payroll"]} aiuto="costi.consuntivo" accept=".xlsx" lavoro={lavoro} onFiles={leggi}
        testo={<>Il sito capisce da solo quale file è: <code>MMAA_Doc._emessi_ADIT_STD-SL_*.xlsx</code>, <code>Report ore lavorate MM AAAA.xlsx</code> o <code>Costi_del_Personale_PS_MMAA_*.xlsx</code>. Tra i dati tiene solo le righe dei nostri appalti, Amazon e GLS separati.</>} />
      {stato && <p className="text-sm text-ink-muted" role="status">{stato}</p>}
      {errore && <p role="alert" className="rounded-control bg-danger-soft px-4 py-3 text-sm text-danger">{errore}</p>}
      {fatto && <p role="status" className="rounded-control bg-ok-soft px-4 py-3 text-sm text-ok">{fatto}</p>}
      {letto && (
        <div ref={daConfermare} tabIndex={-1} className="card flex scroll-mt-24 flex-col gap-3 border-2 border-warn p-4 outline-none md:p-5">
          <NonAncoraSalvato bottone={bottone(letto)} />
          {letto.tipo === "ADIT" && <AnteprimaAdit l={letto} />}
          {letto.tipo === "ORE" && <AnteprimaOre l={letto} />}
          {letto.tipo === "PAYROLL" && <AnteprimaPayroll l={letto} onMese={(m) => setLetto({ ...letto, mesePaga: m })} />}
          <ConfrontoConsuntivo l={letto} />
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className="btn-primary" disabled={lavoro} onClick={salva}>{bottone(letto)}</button> <Aiuto k="costi.consuntivo.salva" />
            <button type="button" className="btn-secondary" onClick={() => setLetto(null)}>Annulla</button>
          </div>
        </div>
      )}
    </section>
  );
}

function AnteprimaOre({ l }: { l: Extract<Letto, { tipo: "ORE" }> }) {
  const st = [...new Set(l.giorni.map((g) => g.station))].sort();
  const somma = (s: string, c: (typeof CAMPI_ORE)[number]) => l.giorni.filter((g) => g.station === s).reduce((a, g) => a + g[c], 0);
  const h = (x: number) => x.toLocaleString("it-IT", { maximumFractionDigits: 0, useGrouping: "always" });
  return (
    <div className="rounded-control border border-[#d5dbe3] p-4">
      <h3 className="mb-2 font-semibold">Ore pagate da Adecco a {meseScritto(l.mese)} — {l.nome}<Guida cosa={"Le ore che Adecco paga ai somministrati nel mese, per station e per voce, lette dal Report ore lavorate appena trascinato (non ancora salvato)."} da={"il Report ore lavorate di Adecco: si tengono Amazon e GLS distribuzione Bologna; gli altri clienti dell'agenzia si scartano"} come={"Una riga per persona e giorno. Ore lavorate = Stipendio; nelle domeniche e nei festivi lavorati, dove lo Stipendio non c'è, la quantità della Maggiorazione al 50%. Le altre maggiorazioni, le festività pagate e i ticket non sono ore in più e non si contano."} perche={"Per confrontare, persona per persona e giorno per giorno, quello che Adecco paga con quello che la station ha scritto nel tracking."} /></h3>
      <p className="mb-2 text-sm text-ink-muted">{new Set(l.giorni.map((g) => g.cf)).size} persone, {num(l.giorni.length)} giornate. Tolte {num(l.altriClienti)} righe di altri clienti.</p>
      <div className="overflow-x-auto"><table className="table-base text-sm">
        <thead><tr><th>Station</th><th className="text-right">Persone</th>{CAMPI_ORE.map((c) => <th key={c} className="text-right">{NOME_CAMPO[c]} h</th>)}</tr></thead>
        <tbody>{st.map((s) => <tr key={s}><td>{s}</td><td className="text-right font-mono">{new Set(l.giorni.filter((g) => g.station === s).map((g) => g.cf)).size}</td>{CAMPI_ORE.map((c) => <td key={c} className="text-right font-mono">{h(somma(s, c))}</td>)}</tr>)}</tbody>
      </table></div>
    </div>
  );
}

function AnteprimaAdit({ l }: { l: Extract<Letto, { tipo: "ADIT" }> }) {
  const ag = aggregaAdit(l.righe);
  const stations = Object.keys(ag).sort();
  const tot = (s: string) => Object.values(ag[s]).reduce((a, v) => a + (v?.costo ?? 0), 0);
  const residui = l.righe.filter((r) => r.residuo);
  return (
    <div className="rounded-control border border-[#d5dbe3] p-4">
      <h3 className="mb-2 font-semibold">Fattura dell&apos;agenzia di {meseScritto(l.meseFattura)} — {l.nome}<Guida cosa={"Cosa c'è nella fattura dell'agenzia appena letta: il totale di Amazon e quello di GLS Bologna, che si salvano insieme ma non si sommano, e per Amazon le persone, le ore per voce e il costo di ogni station."} da={"la fattura dell'agenzia (ADIT) appena trascinata (non ancora salvata)"} come={"Somma delle righe di Amazon per station. Le righe di altri mesi sono contate a parte come residui. Sotto il costo, in piccolo, la quota della station sul costo totale della fattura (il file non è ancora salvato: il peso sul fatturato lo vedi dopo, nella tabella dei somministrati)."} perche={"Per controllare il file prima di salvarlo."} /></h3>
      <ul className="mb-2 flex flex-col gap-0.5 text-sm">{righeParteAdit(partiAdit(l)).map((x) => <li key={x.appalto} className="font-semibold">{x.frase}</li>)}</ul>
      <p className="mb-2 text-sm text-ink-muted">Nella tabella c&apos;è solo Amazon. {num(l.righe.length)} righe di Amazon{l.gls && l.gls.length > 0 && <>, {num(l.gls.length)} di GLS Bologna</>}. Tolte {num(l.altriCdc)} righe di altri clienti dell&apos;agenzia{l.esclusi > 0 && <> e {num(l.esclusi)} che per regola non contano</>}. Di altri mesi: {eur(residui.reduce((a, r) => a + r.costo, 0))} € ({num(residui.length)} righe).</p>
      <div className="overflow-x-auto"><table className="table-base text-sm">
        <thead><tr><th>Station</th><th className="text-right">Persone</th>{VOCI_ORE.map((v) => <th key={v} className="text-right">{v} h</th>)}<th className="text-right">Costo €</th></tr></thead>
        <tbody>
          {stations.map((s) => <tr key={s}><td>{s}</td><td className="text-right font-mono">{ag[s].STANDARD?.teste ?? 0}</td>{VOCI_ORE.map((v) => <td key={v} className="text-right font-mono">{(ag[s][v]?.quantita ?? 0).toLocaleString("it-IT", { maximumFractionDigits: 1, useGrouping: "always" })}</td>)}<td className="text-right font-mono">{eur(tot(s))}<Quota valore={tot(s)} base={stations.reduce((a, x) => a + tot(x), 0)} su="del totale" className="block" /></td></tr>)}
          <tr className="font-semibold"><td>Totale</td><td /><td colSpan={VOCI_ORE.length} /><td className="text-right font-mono">{eur(stations.reduce((a, s) => a + tot(s), 0))}</td></tr>
        </tbody>
      </table></div>
    </div>
  );
}

const COMP = ["BASE", "ASSENZE", "TRASFERTA", "STR_SUPP_MAGG", "FESTIVITA", "CARENZA_INTEGR", "ONERI", "RATEI_13_14", "RATEI_FERIE", "TFR", "INDENNITA_FISSE", "UNA_TANTUM", "ALTRO_VOCI", "ALTRO"];

function AnteprimaPayroll({ l, onMese }: { l: Extract<Letto, { tipo: "PAYROLL" }>; onMese: (m: string) => void }) {
  const per = componentiPerStation(l.righe);
  const st = Object.keys(per).sort((a, b) => (a.startsWith("(") ? 1 : b.startsWith("(") ? -1 : a.localeCompare(b)));
  const comp = COMP.filter((c) => st.some((s) => per[s][c as never]));
  const tot = st.reduce((a, s) => a + per[s].TOTALE, 0);
  return (
    <div className="rounded-control border border-[#d5dbe3] p-4">
      <h3 className="mb-2 font-semibold">Paghe (Costi del personale PS) — {l.nome}<Guida cosa={"Cosa c'è nel report delle paghe appena letto: il totale di Amazon e quello di GLS, che si salvano insieme ma non si sommano, e per Amazon il costo voce per voce e station per station."} da={"le paghe (Costi del personale PS) appena trascinate (non ancora salvate)"} come={"Somma delle righe di Amazon per voce; le riclassifiche a somma zero (tredicesime e liquidazioni) si tengono ma non si contano. La station di ogni persona viene dal file dei costi delle persone (CDL), cercata per nome. Sotto ogni importo, in piccolo, la quota sul costo: di ogni voce sul totale della sua station (nella colonna Totale, sul totale del file), e di ogni station sul totale del file. Il file non è ancora salvato: il peso sul fatturato lo vedi dopo, nella tabella dei dipendenti."} perche={"Per controllare il file e il mese di paga prima di salvarlo."} /></h3>
      <div className="mb-2 flex flex-wrap items-end gap-2 text-sm"><SelettoreMese etichetta="Mese di paga" value={l.mesePaga} onChange={onMese} ricorda={false} /> <span className="pb-3 text-ink-muted">si confronta con la stima dei dipendenti del mese prima</span></div>
      <ul className="mb-2 flex flex-col gap-0.5 text-sm">{righePayroll(parti(l)).map((x) => <li key={x.appalto} className="font-semibold">{x.frase}</li>)}</ul>
      {l.righe.length > 0 && (<>
      <p className="mb-2 text-sm text-ink-muted">Nella tabella c&apos;è solo Amazon. {(per["(non in anagrafica)"]?.dipendenti ?? 0) > 0 && `${per["(non in anagrafica)"]!.dipendenti} persone non sono nel file dei costi (CDL): la loro station non si sa.`}</p>
      <div className="overflow-x-auto"><table className="table-base text-xs">
        <thead><tr><th>Voce</th>{st.map((s) => <th key={s} className="text-right">{s}</th>)}<th className="text-right">Totale</th></tr></thead>
        <tbody>
          {comp.map((c) => <tr key={c}><td>{c}</td>{st.map((s) => <td key={s} className="text-right font-mono">{eur(per[s][c as never] ?? 0)}<Quota valore={per[s][c as never] || null} base={per[s].TOTALE} su="della station" className="block" /></td>)}<td className="text-right font-mono">{eur(st.reduce((a, s) => a + (per[s][c as never] ?? 0), 0))}<Quota valore={st.reduce((a, s) => a + (per[s][c as never] ?? 0), 0) || null} base={tot} su="del totale" className="block" /></td></tr>)}
          <tr className="font-semibold"><td>TOTALE</td>{st.map((s) => <td key={s} className="text-right font-mono">{eur(per[s].TOTALE)}<Quota valore={per[s].TOTALE} base={tot} su="del totale" className="block" /></td>)}<td className="text-right font-mono">{eur(tot)}</td></tr>
          <tr><td>Dipendenti</td>{st.map((s) => <td key={s} className="text-right font-mono">{per[s].dipendenti}</td>)}<td /></tr>
        </tbody>
      </table></div>
      </>)}
    </div>
  );
}

export function SalvaRiconciliazione({ mese, popolazione, righe }: { mese: string; popolazione: "STD" | "SIC"; righe: { station: string; voce: string; stima: number; consuntivo: number; delta: number }[] }) {
  const router = useRouter();
  const [ok, setOk] = useState<string | null>(null);
  const [errore, setErrore] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <button type="button" className="btn-secondary px-3 py-1 text-xs" disabled={busy} onClick={async () => { setBusy(true); setOk(null); setErrore(null); try { await salvaRiconciliazione({ mese, popolazione, righe }); setOk("Salvato ✓"); router.refresh(); } catch (e) { setErrore(erroreSalvando(e)); } finally { setBusy(false); } }}>Salva il confronto dei {popolazione === "STD" ? "somministrati" : "dipendenti"}</button> <Aiuto k="costi.riconciliazione" />
      {ok && <span role="status" className="text-xs text-ok">{ok}</span>}
      {errore && <span role="alert" className="text-sm text-danger">{errore}</span>}
    </span>
  );
}

export function AggiornaParametri({ validaDal, valori, fonte }: { validaDal: string; valori: Record<string, number>; fonte: string }) {
  const router = useRouter();
  const [ok, setOk] = useState<string | null>(null);
  const [errore, setErrore] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const n = Object.keys(valori).length;
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <button type="button" className="btn-primary" disabled={busy || !n} onClick={async () => {
        if (!confirm(`Cambio ${n === 1 ? "un coefficiente" : `${n} coefficienti`} dal ${it(validaDal)}. Il responsabile dei costi del personale ha detto sì?`)) return;
        setBusy(true); setOk(null); setErrore(null); try { await aggiornaParametri({ validaDal, valori, fonte }); setOk(`Salvati ✓ Valgono dal ${it(validaDal)}.`); router.refresh(); } catch (e) { setErrore(erroreSalvando(e)); } finally { setBusy(false); }
      }}>Usa questi coefficienti dal {it(validaDal)}</button> <Aiuto k="costi.aggiorna" />
      {ok && <span role="status" className="text-sm text-ok">{ok}</span>}
      {errore && <span role="alert" className="text-sm text-danger">{errore}</span>}
    </span>
  );
}

/** Prima di salvare: il file nuovo per station contro lo stesso mese già salvato (che sostituisce) o l'ultimo mese prima. Il payroll ha due confronti, Amazon e GLS. */
function ConfrontoConsuntivo({ l }: { l: Letto }) {
  const adesso: Record<string, number> = {};
  const metti = (st: string | null, v: number) => { const k = st ?? "(senza station)"; adesso[k] = (adesso[k] ?? 0) + v; };
  if (l.tipo === "ADIT") l.righe.forEach((r) => metti(r.station, r.costo));
  else if (l.tipo === "ORE") l.giorni.forEach((g) => metti(g.station, g.lavoro));
  else l.righe.forEach((r) => metti(r.station, r.importo));
  if (l.tipo === "ADIT") return (
    <>
      {l.righe.length > 0 && <Confronto tipo="ADIT" mese={l.meseFattura} titolo="Fattura dell'agenzia, Amazon" adesso={adesso} />}
      {l.gls && l.gls.length > 0 && <Confronto tipo="ADIT_GLS" mese={l.meseFattura} titolo="Fattura dell'agenzia, GLS" adesso={{ GLS: costoAdit(l.gls) }} />}
    </>
  );
  if (l.tipo === "ORE") return <Confronto tipo="ORE" mese={l.mese} titolo="Ore pagate da Adecco" adesso={adesso} />;
  return (
    <>
      {l.righe.length > 0 && <Confronto tipo="PAYROLL" mese={l.mesePaga} titolo="Paghe Amazon" adesso={adesso} />}
      {l.gls.righe.length > 0 && <Confronto tipo="PAYROLL_GLS" mese={l.mesePaga} titolo="Paghe GLS" adesso={{ GLS: totalePayroll(l.gls.righe) }} />}
    </>
  );
}

function Confronto({ tipo, mese, titolo, adesso }: { tipo: Parameters<typeof riferimentoPrima>[0]["tipo"]; mese: string; titolo: string; adesso: Record<string, number> }) {
  const ok = /^\d{4}-\d{2}$/.test(mese);
  // undefined = lo sto cercando, "errore" = lettura non riuscita: non è «non c'è»
  const [rif, setRif] = useState<Awaited<ReturnType<typeof riferimentoPrima>> | undefined | "errore">(undefined);
  useEffect(() => {
    let vivo = true;
    setRif(undefined);
    if (ok) riferimentoPrima({ tipo, mese }).then((x) => { if (vivo) setRif(x); }).catch(() => { if (vivo) setRif("errore"); });
    return () => { vivo = false; };
  }, [tipo, mese, ok]);
  if (rif === undefined) return <p className="text-sm text-ink-muted">{ok ? `${titolo}: cerco il file di prima per confrontarli…` : `${titolo}: scegli il mese, così lo confronto con il file di prima.`}</p>;
  if (rif === "errore") return <p className="text-sm text-ink-muted">{titolo}: non riesco a leggere il file di prima, quindi il confronto non c&apos;è. Puoi salvare lo stesso.</p>;
  if (rif === null) return <p className="text-sm text-ink-muted">{titolo}: è il primo file, non c&apos;è niente con cui confrontarlo.</p>;
  const stazioni = [...new Set([...Object.keys(rif.perStation), ...Object.keys(adesso)])].sort();
  return (
    <ConfrontoPrima titolo={`${titolo}: prima e adesso`} unita={tipo === "ORE" ? "h" : "€"}
      prima={rif.stesso ? `${meseScritto(rif.mese)}, già salvato` : meseScritto(rif.mese)} adesso={`file ${ok ? `di ${meseScritto(mese)}` : ""}`}
      righe={stazioni.map((st) => ({ voce: st, prima: rif.perStation[st] ?? null, adesso: adesso[st] !== undefined ? Math.round(adesso[st] * 100) / 100 : null }))}
      nota={rif.stesso ? "Questo mese c'è già: se salvi, il file nuovo prende il suo posto." : "Confronto con l'ultimo mese salvato. A fine anno (tredicesime, conguagli) le differenze grandi possono essere normali."} />
  );
}
