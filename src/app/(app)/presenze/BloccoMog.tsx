"use client";

import { avvisa } from "@/lib/avvisi";
import { useEffect, useMemo, useRef, useState } from "react";
import type ExcelJS from "exceljs";
import Link from "next/link";
import { leggiLavoratori, ultimoGiornoLavorato } from "@/domain/presenze/lavoratori";
import type { TrackingInput } from "@/domain/presenze/controlloSettimanale";
import { consolidamentiPrevisti, controlloMog, daChiudere, lavoratoriGls, messaggioChiusuraMog, riepilogoMog, type ContrattoMog, type EsitoMog, type VariazioneMog } from "@/domain/mog/mog";
import { fraseMogFermi, fraseSalvataggioMog, mogDaSalvare, mogFermi, type ContoMog } from "@/domain/mog/salvataggio";
import { STATIONS_COSTI } from "@/domain/costi/festivi";
import { giornoRoma } from "@/domain/telematica";
import { scarica, tabella } from "@/lib/presenze/excelUtil";
import { GIORNI_FILE_MOG } from "@/domain/mog/fileMog";
import { Aiuto } from "@/components/Aiuto";
import { Guida } from "@/components/Guida";
import { Esplodi } from "@/components/Esplodi";
import { salvaEsitiMog } from "../costi/actions";
import { caricaMog } from "./mogAction";
import { quante, sommaDi } from "@/domain/righeTotale";

export type DatiMogClient = { versione: string | null; contratti: ContrattoMog[]; variazioni: VariazioneMog[]; tariffa: number; meseTariffa: string | null };

const h = (x: number | null) => (x === null ? "—" : x.toLocaleString("it-IT", { maximumFractionDigits: 1 }));
const eur = (x: number) => x.toLocaleString("it-IT", { maximumFractionDigits: 0 });
const r1 = (x: number) => Math.round(x * 10) / 10;
const it = (s: string | null) => (s ? s.split("-").reverse().join("/") : "—");
const NON_SALVATO = "Il conto del monte ore non sono riuscito a salvarlo: i controlli mostrano ancora quello di prima. Rifai il controllo tra poco.";
const TONO: Record<string, string> = { OK: "badge-ok", "SOTTO MOG": "badge-danger", "A RISCHIO": "badge-warn", "ZERO ORE": "badge-danger", "NON IN FILE MOG": "badge-info", "NON NEL TRACKING": "badge-neutral", "SU GLS": "badge-info" };

/**
 * Blocco MOG per Presenze. Settimanale (finoA < fine mese): lavoratori A RISCHIO / ZERO ORE con la
 * proiezione (cosa chiedere alle station sta nella Verifica tracking). Fine mese: tabella completa per station, Excel e salvataggio.
 */
/** I dati MOG (con nomi e codici fiscali) non arrivano con la pagina: si leggono qui, dopo "Esegui controllo". */
export function BloccoMog(p: { mese: string; finoA: string; tracking: TrackingInput[]; modo: "settimanale" | "finemese"; canSave: boolean }) {
  const [mog, setMog] = useState<DatiMogClient | null>(null);
  const [errore, setErrore] = useState(false);
  useEffect(() => { let vivo = true; caricaMog().then((d) => { if (vivo) setMog(d); }).catch(() => { if (vivo) setErrore(true); }); return () => { vivo = false; }; }, []);
  if (errore) return <section className="card p-4 text-sm"><h2 className="mb-1 text-[19px] font-semibold">MOG</h2><p className="text-warn">Non sono riuscito a leggere il file MOG. Riprova più tardi.</p></section>;
  if (!mog) return <section className="card p-4 text-sm"><h2 className="mb-1 text-[19px] font-semibold">MOG</h2><p className="text-ink-muted">Leggo il file MOG…</p></section>;
  return <BloccoMogConDati {...p} mog={mog} />;
}

function BloccoMogConDati({ mese, finoA, tracking, mog, modo, canSave }: { mese: string; finoA: string; tracking: TrackingInput[]; mog: DatiMogClient; modo: "settimanale" | "finemese"; canSave: boolean }) {
  const [anno, mm] = mese.split("-").map(Number);
  const [salvato, setSalvato] = useState<string | null>(null);
  const [nota, setNota] = useState<{ testo: string; errore?: boolean } | null>(null);
  const [copiato, setCopiato] = useState<string | null>(null);
  const conti = useMemo(() => tracking.filter((t) => t.tipo === "STD").flatMap((t): ContoMog[] => {
    try {
      const lavoratori = leggiLavoratori(t.sheets, anno, mm).lavoratori;
      return [{ station: t.station, fino: ultimoGiornoLavorato(lavoratori, finoA), esiti: controlloMog({ station: t.station, mese, lavoratori, contratti: mog.contratti, variazioni: mog.variazioni, finoA, tariffa: mog.tariffa, suGls: lavoratoriGls(t.sheets) }) }];
    } catch { return []; }
  }), [tracking, mog, mese, finoA, anno, mm]);
  const esiti = useMemo(() => conti.flatMap((c) => c.esiti), [conti]);
  // gli esiti vanno al sito da soli a ogni controllo (titolare 20/12/2026: «occhio alle integrazioni MOG, anche lì va messo un
  // controllo automatico»): servono al confronto con le integrazioni fatturate da Adecco e a dire chi è a rischio nel mese
  const fineMese = `${mese}-${String(new Date(Date.UTC(anno, mm, 0)).getUTCDate()).padStart(2, "0")}`;
  const finoAEff = finoA < fineMese ? finoA : fineMese;
  // si salvano solo le station con il tracking arrivato fino al giorno controllato, come nella Verifica (titolare 24/12/2026):
  // con un tracking fermo a metà le ore che mancano sembrerebbero un'integrazione da pagare
  const fermi = mogFermi(conti, finoAEff), nonLette = STATIONS_COSTI.filter((s) => !conti.some((c) => c.station === s));
  const oggi = giornoRoma(new Date()), futuro = finoAEff > oggi;
  const manda = async (automatico: boolean) => {
    const m = mogDaSalvare(conti, { finoA: finoAEff, oggi, tariffa: mog.tariffa });
    const salvate = m.righe.length ? (await salvaEsitiMog({ mese, righe: m.righe, finoA: finoAEff, automatico })).salvate : 0;
    return { salvate, testo: fraseSalvataggioMog({ righe: m.righe.length, salvate, saltate: m.saltate, finoA: finoAEff, oggi }) };
  };
  const mandati = useRef("");
  useEffect(() => {
    const chiave = `${mese}|${finoAEff}|${esiti.length}|${esiti.reduce((t, e) => t + e.computo, 0)}`;
    if (!canSave || !esiti.length || !mog.versione || mandati.current === chiave) return;
    mandati.current = chiave;
    setSalvato(null); setNota(null);
    manda(true).then((r) => { if (mandati.current === chiave) setNota({ testo: r.testo }); }).catch(() => { if (mandati.current === chiave) { mandati.current = ""; setNota({ testo: NON_SALVATO, errore: true }); } });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [esiti, mese, finoAEff, canSave, mog.versione]);
  if (!mog.versione) return <section className="card p-4 text-sm"><h2 className="mb-1 text-[19px] font-semibold">MOG</h2><p className="text-warn">Nessun file MOG di Adecco caricato: caricalo in <Link className="underline" href="/costi/parametri#mog">Costo del personale Amazon → Parametri e anagrafica</Link>.</p></section>;
  const stations = [...new Set(esiti.map((e) => e.station))].sort();
  const visibili = modo === "settimanale" ? esiti.filter((e) => e.stato === "A RISCHIO" || e.stato === "ZERO ORE" || e.stato === "NON IN FILE MOG") : esiti;
  // consolidamenti previsti nei 3 mesi dopo questo (dal file PS: media 6 mesi oltre il MOG + 20 %)
  const limite = (() => { const d = new Date(Date.UTC(anno, mm + 2, 1)); return d.toISOString().slice(0, 10); })();
  const cons = consolidamentiPrevisti(mog.contratti, mese, mog.variazioni).filter((c) => stations.includes(c.station) && c.dal <= limite);
  const vecchio = (Date.parse(finoA) - Date.parse(mog.versione)) / 864e5 > GIORNI_FILE_MOG;

  const excel = async () => {
    const wb = new (await import("exceljs")).default.Workbook(); wb.creator = "FleetDSP";
    for (const st of stations) tabella(wb.addWorksheet(`MOG_${st}`), `MOG_${st}`, [{ name: "Lavoratore", width: 30 }, { name: "Ore MOG mese", numFmt: "0.0" }, { name: "% MOG" }, { name: "Fine contratto", date: true }, { name: "Ore lavorate", numFmt: "0.0" }, { name: "Assenze retribuite", numFmt: "0.0" }, { name: "Non retribuite", numFmt: "0.0" }, { name: "Computo", numFmt: "0.0" }, { name: "Gap", numFmt: "0.0" }, { name: "Stato", width: 18 }, { name: "Costo integrazione €", numFmt: "#,##0.00" }],
      esiti.filter((e) => e.station === st).map((e) => [e.nome, e.oreMog, e.pctMog, e.dataFine, e.oreLavorate, e.assenzeRetribuite, e.nonRetribuite, e.computo, e.gap, e.stato, e.costo]));
    await scarica(wb, `Controllo_MOG_${stations.length === 1 ? stations[0] : "tutte"}_${mese}.xlsx`);
  };
  const salva = async () => {
    try {
      const r = await manda(false);
      setNota(null); setSalvato(r.testo);
      if (r.salvate) avvisa("Esiti MOG salvati");
    } catch { setSalvato(null); setNota({ testo: NON_SALVATO, errore: true }); }
  };
  const riga = (e: EsitoMog) => (
    <tr key={`${e.station}|${e.cf}|${e.nome}`}>
      <td>{e.station}</td><td>{e.nome}{e.abbinatoPerNome && <span className="ml-1 text-xs text-ink-muted">(per nome)</span>}{e.soloAssenze && <span className="ml-1 text-xs text-warn">(solo assenze: nessuna ora lavorata)</span>}{e.rischioConsolidamento && <span className="ml-1 badge-warn">consolidamento</span>}</td>
      <td className="text-right font-mono">{h(e.oreMog)}</td><td className="text-right font-mono">{e.pctMog ?? "—"}</td><td>{it(e.dataFine)}</td>
      <td className="text-right font-mono">{h(e.oreLavorate)}</td><td className="text-right font-mono">{h(e.assenzeRetribuite)}</td><td className="text-right font-mono">{h(e.computo)}</td>
      {modo === "settimanale" && <><td className="text-right font-mono">{h(e.proiezione)}</td><td className="text-right font-mono">{e.giorniResidui}</td></>}
      <td className="text-right font-mono">{h(e.gap)}</td><td className="text-right font-mono">{e.oreMancanti ? h(e.oreMancanti) : ""}</td><td><span className={TONO[e.stato]}>{e.stato}</span></td><td className="text-right font-mono">{e.costo ? eur(e.costo) : ""}</td>
    </tr>
  );
  // le tabelle: aperte nel controllo settimanale; a fine mese prima viene quello che va chiuso prima dell'invio, il resto si apre
  const avvisoCopiato = copiato && <p className="whitespace-pre-line rounded-control bg-ok-soft px-3 py-2 text-xs">Copiato: {copiato}</p>;
  const tutti = (
    <div className="flex flex-col gap-3">
      <div className="overflow-x-auto"><table className="table-base text-sm">
        <thead><tr><th>Station</th><th className="text-right">OK</th><th className="text-right">{modo === "settimanale" ? "A rischio" : "Sotto MOG"}</th><th className="text-right">Zero ore</th><th className="text-right">Non in file MOG</th><th className="text-right">Non nel tracking</th><th className="text-right">Su GLS</th><th className="text-right">Ore mancanti</th><th className="text-right">€ integrazione</th></tr></thead>
        <tbody>{stations.map((st) => { const r = riepilogoMog(esiti.filter((e) => e.station === st)); const ore = esiti.filter((e) => e.station === st && (e.stato === "A RISCHIO" || e.stato === "SOTTO MOG")).reduce((t, e) => t + e.oreMancanti, 0); return (
          <tr key={st}><td className="font-semibold">{st}</td><td className="text-right font-mono">{r.ok}</td><td className={`text-right font-mono ${(modo === "settimanale" ? r.aRischio : r.sotto) ? "bg-danger-soft text-danger" : ""}`}>{modo === "settimanale" ? r.aRischio : r.sotto}</td><td className={`text-right font-mono ${r.zeroOre ? "bg-danger-soft text-danger" : ""}`}>{r.zeroOre}</td><td className={`text-right font-mono ${r.nonInFile ? "bg-info-soft text-info" : ""}`}>{r.nonInFile}</td><td className="text-right font-mono">{r.nonNelTracking}</td><td className="text-right font-mono">{r.suGls}</td><td className="text-right font-mono">{h(Math.round(ore * 10) / 10)}</td><td className="text-right font-mono">{eur(r.costo + r.costoZeroOre)}</td></tr>); })}</tbody>
        {(() => { const r = riepilogoMog(esiti), ore = sommaDi(esiti.filter((e) => e.stato === "A RISCHIO" || e.stato === "SOTTO MOG"), (e) => e.oreMancanti), oreZero = sommaDi(esiti.filter((e) => e.stato === "ZERO ORE"), (e) => e.oreMancanti); return (
          <tfoot><tr className="font-semibold"><td>Totale</td><td className="text-right font-mono">{r.ok}</td><td className="text-right font-mono">{modo === "settimanale" ? r.aRischio : r.sotto}</td><td className="text-right font-mono">{r.zeroOre}</td><td className="text-right font-mono">{r.nonInFile}</td><td className="text-right font-mono">{r.nonNelTracking}</td><td className="text-right font-mono">{r.suGls}</td><td className="text-right font-mono">{h(Math.round(ore * 10) / 10)}{oreZero > 0 && <span data-quota className="block text-xs font-normal text-ink-muted">più {h(r1(oreZero))} di chi ha zero ore</span>}</td><td className="text-right font-mono">{eur(r.costo + r.costoZeroOre)}</td></tr></tfoot>); })()}
      </table></div>
      <details open={modo === "settimanale"}>
        <summary className="cursor-pointer text-sm font-semibold">{modo === "settimanale" ? `Lavoratori da seguire (${visibili.length})` : `Tutti i lavoratori (${visibili.length})`}</summary>
        <div className="mt-2 overflow-x-auto"><table className="table-base text-xs">
          <thead><tr><th>DS</th><th>Lavoratore</th><th className="text-right">MOG h</th><th className="text-right">%</th><th>Fine contratto</th><th className="text-right">Lavorate</th><th className="text-right">Ass. retrib.</th><th className="text-right">Computo</th>{modo === "settimanale" && <><th className="text-right">Proiezione</th><th className="text-right">Gg residui</th></>}<th className="text-right">Gap</th><th className="text-right">Mancano</th><th>Stato</th><th className="text-right">€</th></tr></thead>
          <tbody>{visibili.sort((a, b) => a.station.localeCompare(b.station) || (a.gap ?? 999) - (b.gap ?? 999)).map(riga)}</tbody>
          {visibili.length > 0 && <tfoot><tr className="font-semibold"><td>Totale</td><td>{quante(visibili.length, "persona", "persone")}</td><td></td><td></td><td></td><td className="text-right font-mono">{h(r1(sommaDi(visibili, (e) => e.oreLavorate)))}</td><td className="text-right font-mono">{h(r1(sommaDi(visibili, (e) => e.assenzeRetribuite)))}</td><td className="text-right font-mono">{h(r1(sommaDi(visibili, (e) => e.computo)))}</td>{modo === "settimanale" && <><td></td><td></td></>}<td></td><td className="text-right font-mono">{h(r1(sommaDi(visibili, (e) => e.oreMancanti)))}</td><td></td><td className="text-right font-mono">{eur(sommaDi(visibili, (e) => e.costo))}</td></tr></tfoot>}
        </table></div>
      </details>
      <p className="text-xs text-ink-muted">Computo = ore lavorate (Standard, Straordinario, Supplementare) + assenze retribuite (ferie, ROL, ExF, 104, permessi sindacali e altri) + permessi non retribuiti e assenze ingiustificate. Le ore di «Accordo» non contano: le paga l&apos;azienda e Adecco non le vede. Malattia e infortunio: ogni giorno da lunedì a sabato di un evento vale le ore di un giorno del monte ore, evento per evento (i giorni lavorati tra due malattie non sono malattia). Zero ore = contratto attivo nel file di Adecco e nessuna riga nel tracking: Adecco integra tutto il MOG. {modo === "settimanale" ? "A rischio = la proiezione a fine mese resta sotto il MOG di oltre 4 h: servono rotte entro fine mese. Le righe da chiedere alle station sono nella Verifica tracking." : "Non in file MOG = assunto dopo la chiusura payroll del file: MOG da chiedere al referente dell'agenzia. Su GLS = nel file MOG della station ma lavora su GLS Castel Maggiore (foglio GLS del tracking): il MOG si controlla sul tracking GLS e non entra nella stima Amazon."}</p>
      {cons.length > 0 && <details>
        <summary className="cursor-pointer text-sm font-semibold">Consolidamenti previsti entro {it(limite.slice(0, 7))} ({cons.length})</summary>
        <p className="mt-1 text-xs text-ink-muted">Dal file MOG: la media delle ore retribuite degli ultimi 6 mesi supera il MOG di oltre il 20 %. Dal mese indicato il contratto può consolidarsi alla nuova % (monte ore più alto). Il controllo usa ancora la % attuale finché non arriva il file aggiornato.</p>
        <div className="mt-2 overflow-x-auto"><table className="table-base text-xs">
          <thead><tr><th>DS</th><th>Lavoratore</th><th className="text-right">% oggi</th><th className="text-right">Nuova %</th><th className="text-right">MOG h oggi</th><th className="text-right">Nuovo MOG h</th><th>Dal</th></tr></thead>
          <tbody>{cons.map((c) => <tr key={c.cf}><td>{c.station}</td><td>{c.nome}</td><td className="text-right font-mono">{c.pctMog ?? "—"}</td><td className="text-right font-mono">{c.nuovaPct}</td><td className="text-right font-mono">{h(c.oreMogMese)}</td><td className="text-right font-mono">{h(c.nuovoMonteOre)}</td><td>{it(c.dal)}{c.scadePrima && <span className="ml-1 text-ink-muted">(solo se prorogato)</span>}</td></tr>)}</tbody>
          <tfoot><tr className="font-semibold"><td>Totale</td><td>{quante(cons.length, "persona", "persone")}</td><td></td><td></td><td className="text-right font-mono">{h(r1(sommaDi(cons, (c) => c.oreMogMese)))}</td><td className="text-right font-mono">{h(r1(sommaDi(cons, (c) => c.nuovoMonteOre)))}</td><td></td></tr></tfoot>
        </table></div>
      </details>}
    </div>
  );
  return (
    <section className="card flex flex-col gap-3 p-4 md:p-5" aria-label="Controllo MOG">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-[19px] font-semibold">MOG somministrati STD — {modo === "settimanale" ? `proiezione a fine mese (dati al ${it(finoA)})` : `fine mese ${it(mese)}`}<Guida cosa="Per ogni station, quanti somministrati STD raggiungono le ore minime garantite dal contratto (MOG) e quanti no, con le ore che mancano e il costo dell'integrazione." da="I file di tracking STD delle station e il file MOG di Adecco caricato in Costo del personale Amazon → Parametri e anagrafica." come="Computo = ore lavorate (senza le ore di Accordo, che Adecco non vede) più assenze. Si confronta con le ore MOG del mese: a fine mese, se mancano ore, il costo è ore mancanti per la tariffa oraria. Durante il mese si usa la proiezione a fine mese: è a rischio chi resta sotto il MOG di oltre 4 ore." perche="Le ore sotto il MOG si pagano comunque: saperlo prima permette di assegnare rotte a chi è sotto." /></h2>
        <span className="text-xs text-ink-muted">file MOG del {it(mog.versione)} · tariffa {mog.tariffa.toLocaleString("it-IT")} €/h{mog.meseTariffa ? ` (ADIT ${it(mog.meseTariffa)})` : ""}</span>
      </div>
      {vecchio && <p className="rounded-control bg-warn-soft px-4 py-2 text-sm text-warn">Il file MOG ha più di {GIORNI_FILE_MOG} giorni: chiedi il file aggiornato al referente dell&apos;agenzia.</p>}
      {fermi.length > 0 && <p className="rounded-control bg-warn-soft px-4 py-2 text-sm text-warn">{fraseMogFermi(fermi, finoAEff)}</p>}
      {nota?.testo && <p className={`text-sm ${nota.errore ? "text-danger" : "text-ink-muted"}`}>{nota.testo}</p>}
      {modo === "finemese" && (() => {
        // titolare 20/12/2026: dopo l'invio Adecco scrive «questo te lo addebitiamo» e si rimedia mettendo ferie o assenze non
        // giustificate. Qui lo si vede prima: chi è sotto, di quante ore, e in quali giorni vuoti del tracking scriverle
        // chi sta in una station con il tracking a metà non si conta: gli mancano giorni non ancora scritti, non ore da chiudere
        const intere = esiti.filter((e) => !fermi.some((f) => f.station === e.station));
        const da = intere.map((e) => ({ e, d: daChiudere(e) })).filter((x): x is { e: EsitoMog; d: NonNullable<ReturnType<typeof daChiudere>> } => !!x.d).sort((a, b) => a.e.station.localeCompare(b.e.station) || b.d.ore - a.d.ore);
        // senza nessun tracking dei somministrati il conto non c'è: non è «nessuno è sotto»
        if (!esiti.length) return <p className="rounded-control bg-warn-soft px-4 py-2 text-sm text-warn"><b>Prima di mandare i tracking:</b> non ho letto nessun tracking dei somministrati di questo mese, quindi il conto del monte ore non si può fare.</p>;
        // «possono partire» solo se il conto c'è per tutte le station e arriva a fine mese
        const incompleto = [futuro && "il mese non è ancora finito", fermi.length > 0 && `${fermi.map((f) => f.station).join(", ")} non ${fermi.length === 1 ? "è contata" : "sono contate"} perché il tracking si ferma prima`, nonLette.length > 0 && `manca il tracking dei somministrati di ${nonLette.join(", ")}`].filter(Boolean).join("; ");
        if (!da.length && incompleto) return <p className="rounded-control bg-warn-soft px-4 py-2 text-sm text-warn"><b>Prima di mandare i tracking:</b> nei tracking completi nessun somministrato è sotto il monte ore, ma il conto non è completo: {incompleto}.</p>;
        if (!da.length) return <p className="rounded-control bg-ok-soft px-4 py-2 text-sm text-ok"><b>Prima di mandare i tracking:</b> nessun somministrato è sotto il monte ore. Per il MOG i tracking possono partire.</p>;
        const ore = da.reduce((t, x) => t + x.d.ore, 0), costo = da.reduce((t, x) => t + x.e.costo, 0);
        const gg = (v: string[]) => v.map((d) => String(Number(d.slice(8)))).join(", ");
        return (
          <div id="mog-prima" className="scroll-mt-28 rounded-control border border-warn/40 bg-warn-soft p-3 text-sm">
            <p><b>Prima di mandare i tracking ad Adecco:</b> {da.length} {da.length === 1 ? "somministrato è" : "somministrati sono"} sotto il monte ore per {h(ore)} ore. Se i tracking partono così, Adecco addebita circa <b>{eur(costo)} €</b> di integrazione. Si chiude prima: le ore mancanti si scrivono nel tracking come ferie o assenza non giustificata, nei giorni vuoti. Poi ricarica il tracking e rifai il controllo: questo riquadro deve diventare verde.{incompleto && ` Il conto non è completo: ${incompleto}.`}</p>
            <div className="mt-2 overflow-x-auto"><table className="table-base text-xs" data-tabella-intera>
              <thead><tr><th>DS</th><th>Lavoratore</th><th>Stato</th><th className="text-right">Ore mancanti</th><th>Giorni vuoti del mese (lun–sab)</th><th className="text-right">€ se parte così</th></tr></thead>
              <tbody>{da.map(({ e, d }) => <tr key={`${e.station}|${e.cf}|${e.nome}`}><td>{e.station}</td><td>{e.nome}</td><td><span className={TONO[e.stato]}>{e.stato === "ZERO ORE" ? "nessuna riga nel tracking" : "sotto MOG"}</span></td><td className="text-right font-mono">{h(d.ore)}</td><td>{e.stato === "ZERO ORE" ? "tutti i giorni del contratto nel mese" : d.giorniVuoti.length ? gg(d.giorniVuoti) : "nessuno: controllare le ore scritte"}</td><td className="text-right font-mono">{eur(e.costo)}</td></tr>)}</tbody>
              <tfoot><tr className="font-bold"><td>Totale</td><td>{da.length} {da.length === 1 ? "persona" : "persone"}</td><td></td><td className="text-right font-mono">{h(ore)}</td><td></td><td className="text-right font-mono">{eur(costo)}</td></tr></tfoot>
            </table></div>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <span className="text-xs">Messaggio per la station, da copiare:</span>
              {[...new Set(da.map((x) => x.e.station))].map((st) => <button key={st} type="button" className="btn-secondary px-3 py-1 text-xs" onClick={async () => { const m = messaggioChiusuraMog(st, mese, esiti); await navigator.clipboard.writeText(m).catch(() => {}); setCopiato(m); }}>Copia per {st}</button>)}
            </div>
            <p className="mt-2 text-xs">Chi ha «nessuna riga nel tracking» ha un contratto attivo nel file di Adecco: va inserito con le sue assenze, oppure va detto ad Adecco che è cessato. Ferie o assenza non giustificata lo decide chi gestisce la persona: il sito dice solo quante ore mancano e dove c&apos;è posto.</p>
          </div>
        );
      })()}
      {modo === "finemese" && avvisoCopiato}
      {modo === "settimanale" ? tutti : (
        <Esplodi dentro id="mog-tabella" titolo="Il monte ore di tutti, station per station" riassunto={`${esiti.length} somministrati in ${stations.length} station: chi è in regola, chi è sotto, chi non è nel file di Adecco.`}>{tutti}</Esplodi>
      )}
      {modo === "finemese" && <div className="flex flex-wrap items-center gap-2"><button type="button" className="btn-secondary" onClick={excel}>Excel MOG</button>{canSave && <><button type="button" className="btn-primary" onClick={salva} disabled={!!salvato}>{salvato ? "Fatto ✓" : "Salva esiti MOG"}</button> <Aiuto k="presenze.mog.salva" /></>}{salvato && <span className="text-sm text-ink-muted">{salvato}</span>}</div>}
    </section>
  );
}
