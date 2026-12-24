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
import { aggregaAdit, isAdit, leggiAdit, VOCI_ORE, type RigaAdit } from "@/domain/costi/adit";
import { componentiPerStation, isPayroll, leggiPayroll, meseDaNomePayroll, nomeKey, stationPerDipendente, totalePayroll, type RigaPayroll } from "@/domain/costi/payroll";
import { bucket } from "@/domain/costi/sic";
import { CAMPI_ORE, NOME_CAMPO, isReportOreAdecco, leggiReportOre, type GiornoAdecco } from "@/domain/personale/oreAdecco";
import type { RigaCDL } from "@/domain/costi/anagrafica";
import { riferimentoPrima, aggiornaParametri, concludiImportOreAdecco, importaOreAdecco, concludiImportAdit, concludiImportPayroll, importaAdit, importaPayroll, salvaPayrollGls, salvaRiconciliazione } from "../actions";
import { bottonePayroll, esitoPayroll, parteGlsNonSalvata, righePayroll, type PartiPayroll } from "./sintesi";
import { Aiuto } from "@/components/Aiuto";
import { NonAncoraSalvato, useDaConfermare } from "@/components/InVista";

const eur = (v: number) => v.toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const it = (m: string) => m.split("-").reverse().join("/");

type Letto =
  | { tipo: "ADIT"; nome: string; meseFattura: string; righe: RigaAdit[]; altriCdc: number; esclusi: number }
  | { tipo: "PAYROLL"; nome: string; mesePaga: string; righe: (RigaPayroll & { station: string | null })[]; dipendenti: number; altriCdc: number; /** la parte GLS (CDC 5565) dello stesso file: si salva insieme, in una tabella sua */ gls: { righe: RigaPayroll[]; dipendenti: number } }
  | { tipo: "ORE"; nome: string; mese: string; giorni: GiornoAdecco[]; altriClienti: number };

/** Quanto c'è nel file per ogni appalto: due totali, mai sommati. */
const parti = (l: Extract<Letto, { tipo: "PAYROLL" }>): PartiPayroll => ({
  amazon: { righe: l.righe.length, dipendenti: l.dipendenti, totale: totalePayroll(l.righe) },
  gls: { righe: l.gls.righe.length, dipendenti: l.gls.dipendenti, totale: totalePayroll(l.gls.righe) },
});

/** Il pulsante che salva dice sempre quale file e quale mese; la riga in testa all'anteprima lo chiama con lo stesso nome. */
const bottone = (l: Letto) => (l.tipo === "ADIT" ? `Salva ADIT ${it(l.meseFattura)}` : l.tipo === "ORE" ? `Salva ore Adecco ${it(l.mese)}` : bottonePayroll(parti(l), l.mesePaga));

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
    setLavoro(true); setErrore(null); setLetto(null); setFatto(null); setStato(`Lettura ${f.name}…`);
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
      } else throw new Error("file non riconosciuto: servono l'estrazione ADIT (foglio \"Estrazione…\"), il Report ore lavorate di Adecco o i Costi del personale PS (foglio \"det\")");
    } catch (e) { setErrore(e instanceof Error ? e.message : String(e)); } finally { setLavoro(false); setStato(""); }
  };

  const salva = async () => {
    if (!letto) return;
    setLavoro(true); setErrore(null);
    try {
      if (letto.tipo === "ADIT") {
        for (let i = 0; i < letto.righe.length; i += 2000) { setStato(`Invio ${Math.min(i + 2000, letto.righe.length)}/${letto.righe.length}…`); await importaAdit({ meseFattura: letto.meseFattura, righe: letto.righe.slice(i, i + 2000), primo: i === 0 }); }
        const costo = Math.round(letto.righe.reduce((a, r) => a + r.costo, 0) * 100) / 100;
        await concludiImportAdit({ meseFattura: letto.meseFattura, file: letto.nome, righe: letto.righe.length, costo });
        setFatto(`ADIT ${it(letto.meseFattura)} salvato: ${letto.righe.length} righe, ${eur(costo)} €.`);
      } else if (letto.tipo === "ORE") {
        for (let i = 0; i < letto.giorni.length; i += 4000) { setStato(`Invio ${Math.min(i + 4000, letto.giorni.length)}/${letto.giorni.length}…`); await importaOreAdecco({ mese: letto.mese, righe: letto.giorni.slice(i, i + 4000), primo: i === 0 }); }
        const persone = new Set(letto.giorni.map((g) => g.cf)).size;
        await concludiImportOreAdecco({ mese: letto.mese, file: letto.nome, righe: letto.giorni.length, persone });
        setFatto(<>Ore Adecco di {it(letto.mese)} salvate: {persone} persone. Il confronto con il tracking è <Link className="underline" href={`/presenze/fine-mese?mese=${letto.mese}`}>giorno per giorno in Presenze Amazon → Fine mese</Link> (si apre su {it(letto.mese)}: premi «Esegui controllo», poi apri «Ore pagate da Adecco contro il tracking STD»){vedeBuste ? <> e <Link className="underline" href={`/personale-buste?scheda=tracking&adecco=${letto.mese}#adecco`}>per tutto il mese in Buste paga → Tracking</Link></> : " e, per tutto il mese, in Buste paga → Tracking"}.</>);
      } else {
        if (!/^\d{4}-\d{2}$/.test(letto.mesePaga)) throw new Error("indica il mese di paga");
        const x = parti(letto), m = letto.mesePaga, gls = letto.gls.righe;
        if (!x.amazon.righe && !x.gls.righe) throw new Error("nel file non c'è nessuna riga di Amazon né di GLS: non ho niente da salvare");
        // una parte che nel file non c'è non si tocca: il mese già salvato resta
        if (x.amazon.righe) {
          for (let i = 0; i < letto.righe.length; i += 4000) { setStato(`Amazon: invio ${Math.min(i + 4000, letto.righe.length)}/${letto.righe.length}…`); await importaPayroll({ mesePaga: m, righe: letto.righe.slice(i, i + 4000).map(({ station, ...r }) => ({ ...r, station })), primo: i === 0 }); }
          await concludiImportPayroll({ mesePaga: m, file: letto.nome, righe: letto.righe.length, totale: x.amazon.totale, dipendenti: letto.dipendenti, nonInAnagrafica: componentiPerStation(letto.righe)["(non in anagrafica)"]?.dipendenti ?? 0 });
        }
        try {
          for (let i = 0; i < gls.length; i += 4000) { setStato(`GLS: invio ${Math.min(i + 4000, gls.length)}/${gls.length}…`); await salvaPayrollGls({ mese: m, righe: gls.slice(i, i + 4000), primo: i === 0 }); }
        } catch (e) { throw new Error(parteGlsNonSalvata(m, x.amazon.righe > 0, e instanceof Error ? e.message : String(e))); }
        setFatto(<>{esitoPayroll(x, m)}{x.gls.righe > 0 && <> {puoGls ? <Link className="underline" href={`/costi/gls?mese=${m}`}>Costo del personale GLS di {it(m)}</Link> : <>Costo del personale GLS di {it(m)}</>} adesso usa la busta vera; nel conto economico va quando lì si preme «Salva nel conto economico».</>}</>);
      }
      setLetto(null); router.refresh();
    } catch (e) { setErrore(e instanceof Error ? e.message : String(e)); } finally { setLavoro(false); setStato(""); }
  };

  return (
    <section ref={zona} id="carica" aria-label="Carica consuntivo" className="flex scroll-mt-28 flex-col gap-3">
      <h2 className="text-[17px] font-semibold">Carica consuntivo<Guida cosa={"Il punto dove trascini i file del costo vero: la fattura dell'agenzia o il report delle paghe."} da={"l'ADIT (fattura dell'agenzia) e il report payroll \"Costi del personale PS\""} perche={"Senza il costo vero la pagina non può confrontare la stima."} /></h2>
      <p className="text-sm text-ink-muted">Le fatture ADIT arrivano circa 5 settimane dopo il mese; con la stessa mail di Adecco arriva il Report ore lavorate, da caricare qui (serve al confronto con il tracking). I Costi del personale PS arrivano dopo il 27. Il sito confronta la stima STD del mese con l&apos;ADIT dello stesso mese, e la stima SIC del mese con la paga del mese dopo.</p>
      <Dropzone compatta riservato titolo="Trascina qui la fattura ADIT o i Costi del personale PS" tipi={["adit", "ore-adecco", "payroll"]} aiuto="costi.consuntivo" accept=".xlsx" lavoro={lavoro} onFiles={leggi}
        testo={<><code>MMAA_Doc._emessi_ADIT_STD-SL_*.xlsx</code> (STD), <code>Report ore lavorate MM AAAA.xlsx</code> (ore pagate da Adecco giorno per giorno) o <code>Costi_del_Personale_PS_MMAA_*.xlsx</code> (SIC, dopo il 27): riconosciuti dal contenuto. Dei Costi del personale il sito salva Amazon e GLS insieme, in due parti separate; tra i dati tiene solo le righe dei nostri appalti.</>} />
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
  const h = (x: number) => x.toLocaleString("it-IT", { maximumFractionDigits: 0 });
  return (
    <div className="rounded-control border border-[#d5dbe3] p-4">
      <h3 className="mb-2 font-semibold">Ore pagate da Adecco · {it(l.mese)} — {l.nome}<Guida cosa={"Le ore che Adecco paga ai somministrati nel mese, per station e per voce, lette dal Report ore lavorate appena trascinato (non ancora salvato)."} da={"il Report ore lavorate di Adecco: si tengono Amazon (CDC 5569) e GLS distribuzione Bologna; gli altri clienti dell'agenzia si scartano"} come={"Una riga per persona e giorno. Ore lavorate = Stipendio; nelle domeniche e nei festivi lavorati, dove lo Stipendio non c'è, la quantità della Maggiorazione al 50%. Le altre maggiorazioni, le festività pagate e i ticket non sono ore in più e non si contano."} perche={"Per confrontare, persona per persona e giorno per giorno, quello che Adecco paga con quello che la station ha scritto nel tracking."} /></h3>
      <p className="mb-2 text-sm text-ink-muted">{new Set(l.giorni.map((g) => g.cf)).size} persone · {l.giorni.length} giorni-persona · {l.altriClienti} righe di altri clienti ignorate</p>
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
      <h3 className="mb-2 font-semibold">ADIT {it(l.meseFattura)} — {l.nome}<Guida cosa={"Cosa c'è nella fattura dell'agenzia appena letta: per station le persone, le ore per voce e il costo."} da={"l'ADIT (fattura dell'agenzia) appena trascinato (non ancora salvato)"} come={"Somma delle righe di Amazon (CDC 5569) per station. Le righe di altri mesi sono contate a parte come residui. Sotto il costo, in piccolo, la quota della station sul costo totale della fattura (il file non è ancora salvato: il peso sul fatturato lo vedi dopo, nella tabella STD del mese)."} perche={"Per controllare il file prima di salvarlo."} /></h3>
      <p className="mb-2 text-sm text-ink-muted">{l.righe.length} righe CDC 5569 · {l.altriCdc} righe di altri CDC ignorate · {l.esclusi} righe escluse per regola · residui di altri mesi {eur(residui.reduce((a, r) => a + r.costo, 0))} € ({residui.length} righe)</p>
      <div className="overflow-x-auto"><table className="table-base text-sm">
        <thead><tr><th>Station</th><th className="text-right">Teste (Stipendio)</th>{VOCI_ORE.map((v) => <th key={v} className="text-right">{v} h</th>)}<th className="text-right">Costo €</th></tr></thead>
        <tbody>
          {stations.map((s) => <tr key={s}><td>{s}</td><td className="text-right font-mono">{ag[s].STANDARD?.teste ?? 0}</td>{VOCI_ORE.map((v) => <td key={v} className="text-right font-mono">{(ag[s][v]?.quantita ?? 0).toLocaleString("it-IT", { maximumFractionDigits: 1 })}</td>)}<td className="text-right font-mono">{eur(tot(s))}<Quota valore={tot(s)} base={stations.reduce((a, x) => a + tot(x), 0)} su="del totale" className="block" /></td></tr>)}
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
      <h3 className="mb-2 font-semibold">Costi del personale PS — {l.nome}<Guida cosa={"Cosa c'è nel report delle paghe appena letto: il totale di Amazon e quello di GLS, che si salvano insieme ma non si sommano, e per Amazon il costo per componente e per station."} da={"il report payroll \"Costi del personale PS\" appena trascinato (non ancora salvato)"} come={"Somma delle righe di Amazon (CDC 5569) per componente. La station di ogni persona viene dall'anagrafica CDL, cercata per nome. Sotto ogni importo, in piccolo, la quota sul costo: di ogni componente sul TOTALE della sua station (nella colonna Totale, sul totale del file), del TOTALE di ogni station sul totale del file. Il file non è ancora salvato: il peso sul fatturato lo vedi dopo, nella tabella SIC del mese."} perche={"Per controllare il file e il mese di paga prima di salvarlo."} /></h3>
      <div className="mb-2 flex flex-wrap items-end gap-2 text-sm"><SelettoreMese etichetta="Mese di paga" value={l.mesePaga} onChange={onMese} ricorda={false} /> <span className="pb-3 text-ink-muted">(confronta con la stima SIC del mese prima)</span></div>
      <ul className="mb-2 flex flex-col gap-0.5 text-sm">{righePayroll(parti(l)).map((x) => <li key={x.appalto} className="font-semibold">{x.frase}</li>)}</ul>
      {l.righe.length > 0 && (<>
      <p className="mb-2 text-sm text-ink-muted">Nella tabella c&apos;è solo Amazon (CDC 5569, conti 6*) · {per["(non in anagrafica)"]?.dipendenti ?? 0} non trovati nell&apos;anagrafica CDL per nome · riclassifiche a somma zero (Cod1 = 6, tredicesime e liquidazioni) tenute ma non contate</p>
      <div className="overflow-x-auto"><table className="table-base text-xs">
        <thead><tr><th>Componente</th>{st.map((s) => <th key={s} className="text-right">{s}</th>)}<th className="text-right">Totale</th></tr></thead>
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
  const [busy, setBusy] = useState(false);
  return (
    <span className="inline-flex items-center gap-2">
      <button type="button" className="btn-secondary px-3 py-1 text-xs" disabled={busy} onClick={async () => { setBusy(true); try { await salvaRiconciliazione({ mese, popolazione, righe }); setOk("salvata"); router.refresh(); } finally { setBusy(false); } }}>Salva riconciliazione {popolazione}</button> <Aiuto k="costi.riconciliazione" />
      {ok && <span className="text-xs text-ok">{ok}</span>}
    </span>
  );
}

export function AggiornaParametri({ validaDal, valori, fonte }: { validaDal: string; valori: Record<string, number>; fonte: string }) {
  const router = useRouter();
  const [ok, setOk] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <span className="inline-flex items-center gap-2">
      <button type="button" className="btn-primary" disabled={busy || !Object.keys(valori).length} onClick={async () => {
        if (!confirm(`Salvare ${Object.keys(valori).length} coefficienti con validità dal ${it(validaDal)}? Fallo solo se il responsabile dei costi del personale ha confermato.`)) return;
        setBusy(true); try { await aggiornaParametri({ validaDal, valori, fonte }); setOk(`Salvati, validi dal ${it(validaDal)}.`); router.refresh(); } finally { setBusy(false); }
      }}>Aggiorna parametri</button> <Aiuto k="costi.aggiorna" />
      {ok && <span className="text-sm text-ok">{ok}</span>}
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
  if (l.tipo === "ADIT") return <Confronto tipo="ADIT" mese={l.meseFattura} titolo="Costo ADIT per station" adesso={adesso} />;
  if (l.tipo === "ORE") return <Confronto tipo="ORE" mese={l.mese} titolo="Ore lavorate pagate da Adecco per station" adesso={adesso} />;
  return (
    <>
      {l.righe.length > 0 && <Confronto tipo="PAYROLL" mese={l.mesePaga} titolo="Costo del payroll Amazon per station" adesso={adesso} />}
      {l.gls.righe.length > 0 && <Confronto tipo="PAYROLL_GLS" mese={l.mesePaga} titolo="Costo del payroll GLS" adesso={{ GLS: totalePayroll(l.gls.righe) }} />}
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
  if (rif === undefined) return <p className="text-sm text-ink-muted">{ok ? `${titolo}: cerco il caricamento di prima per il confronto…` : `${titolo}: indica il mese per il confronto con il caricamento di prima.`}</p>;
  if (rif === "errore") return <p className="text-sm text-ink-muted">{titolo}: non riesco a leggere il caricamento di prima, quindi il confronto non c&apos;è. Puoi salvare lo stesso.</p>;
  if (rif === null) return <p className="text-sm text-ink-muted">{titolo}: nessun caricamento di prima con cui confrontare, è il primo.</p>;
  const stazioni = [...new Set([...Object.keys(rif.perStation), ...Object.keys(adesso)])].sort();
  return (
    <ConfrontoPrima titolo={`${titolo}: prima e adesso`} unita={tipo === "ORE" ? "h" : "€"}
      prima={rif.stesso ? `${it(rif.mese)} già salvato` : it(rif.mese)} adesso={`file ${ok ? it(mese) : ""}`}
      righe={stazioni.map((st) => ({ voce: st, prima: rif.perStation[st] ?? null, adesso: adesso[st] !== undefined ? Math.round(adesso[st] * 100) / 100 : null }))}
      nota={rif.stesso ? "Il mese è già salvato: salvando, il file nuovo lo sostituisce. Le differenze sono quello che cambia." : "Confronto con l'ultimo mese salvato: a fine anno (tredicesime, conguagli) le differenze grandi possono essere normali."} />
  );
}
