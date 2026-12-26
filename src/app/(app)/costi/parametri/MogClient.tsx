"use client";

import { Guida } from "@/components/Guida";
import { avvisa } from "@/lib/avvisi";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Dropzone } from "@/components/Dropzone";
import { Aiuto } from "@/components/Aiuto";
import { NonAncoraSalvato, useDaConfermare } from "@/components/InVista";
import { leggiFoglio } from "@/lib/fatture/xlsxStream";
import { contrattoDaRiga, isIntestazioneMog, type ConsolidamentoMog, type ContrattoMog } from "@/domain/mog/mog";
import { aggiungiVariazioneMog, anteprimaMog, contrattiMogInUso, importaMog, importaVariazioniMog } from "../actions";
import { aumentiDaExcel, aumentiDaPdf, meseDaNomeFile, unisciAumenti, type AumentoLetto, type AumentoUnito } from "@/domain/mog/aumenti";
import { pagineDaPdf } from "@/lib/fatture/pdf";
import { erroreLeggendo, erroreSalvando } from "@/lib/erroreClient";
import { meseScritto } from "@/lib/mesi";

const it = (s: string) => s.split("-").reverse().join("/");

/** Import del file ADECCO_PS (foglio PS): si legge a flusso nel browser (il foglio ha un milione di righe vuote). */
export function MogClient() {
  const router = useRouter();
  const [lavoro, setLavoro] = useState(false);
  const [stato, setStato] = useState("");
  const [errore, setErrore] = useState<string | null>(null);
  const [fatto, setFatto] = useState<string | null>(null);
  const [dati, setDati] = useState<{ nome: string; versione: string; righe: ContrattoMog[]; ante: Awaited<ReturnType<typeof anteprimaMog>> } | null>(null);
  const daConfermare = useDaConfermare<HTMLDivElement>(!!dati);

  const leggi = async (files: File[]) => {
    const f = files[0];
    if (!f) return;
    setLavoro(true); setErrore(null); setDati(null); setFatto(null);
    try {
      const righe: ContrattoMog[] = [];
      const r = await leggiFoglio(await f.arrayBuffer(), "PS", { intestazione: isIntestazioneMog, onRiga: (riga) => { const c = contrattoDaRiga(riga, Object.keys(riga)); if (c) righe.push(c); }, onProgress: (fase, b) => setStato(`Leggo il file, ${fase}: ${Math.round(b / 1e6)} MB…`) });
      if (!r.intestazioni.length) throw new Error("Questo file non sembra il file MOG di Adecco: nel foglio PS non trovo «Codice fiscale» e «% MOG». Serve ADECCO_PS_AAAA_MM.xlsx.");
      const a3 = r.rigaIntestazione[0];
      const m = /ADECCO_PS_(\d{4})_(\d{2})/i.exec(f.name);
      const versione = typeof a3 === "number" ? new Date(Date.UTC(1899, 11, 30) + Math.round(a3) * 864e5).toISOString().slice(0, 10) : m ? `${m[1]}-${m[2]}-01` : "";
      if (!versione) throw new Error("Nel file manca la data in alto (cella A3). Chiedi all'agenzia di rimandarlo.");
      if (!righe.length) throw new Error("Nel foglio PS non c'è nessuna persona con il codice fiscale. Chiedi all'agenzia di rimandarlo.");
      setDati({ nome: f.name, versione, righe, ante: await anteprimaMog({ versione, righe }) });
    } catch (e) { setErrore(erroreLeggendo(e)); } finally { setLavoro(false); setStato(""); }
  };

  const salva = async () => {
    if (!dati) return;
    setLavoro(true); setErrore(null);
    try { const r = await importaMog({ versione: dati.versione, nomeFile: dati.nome, righe: dati.righe }); avvisa("File MOG salvato"); setFatto(`File MOG del ${it(dati.versione)} salvato ✓ ${r.righe} persone.`); setDati(null); router.refresh(); }
    catch (e) { setErrore(erroreSalvando(e)); } finally { setLavoro(false); }
  };

  const per = dati ? dati.righe.reduce<Record<string, number>>((m, r) => { m[r.station ?? `? ${r.sito}`] = (m[r.station ?? `? ${r.sito}`] ?? 0) + 1; return m; }, {}) : {};
  return (
    <div className="flex flex-col gap-3">
      <Dropzone riservato titolo="Trascina qui il file MOG di Adecco" tipi={["mog"]} accept=".xlsx" lavoro={lavoro} onFiles={leggi} aiuto="costi.mog"
        testo={<><code>ADECCO_PS_AAAA_MM.xlsx</code> che manda ogni mese il referente dell'agenzia. Tra i dati il sito tiene solo codice fiscale, nome, sito, contratto e ore garantite.</>} />
      {stato && <p className="text-sm text-ink-muted">{stato}</p>}
      {errore && <p className="rounded-control bg-danger-soft px-4 py-3 text-sm text-danger">{errore}</p>}
      {fatto && <p className="rounded-control bg-ok-soft px-4 py-3 text-sm text-ok">{fatto}</p>}
      {dati && (
        <div ref={daConfermare} tabIndex={-1} className="scroll-mt-24 rounded-control border-2 border-warn p-4 text-sm outline-none">
          <NonAncoraSalvato bottone="Salva il file MOG" />
          <h3 className="mb-2 mt-1 font-semibold">{dati.nome}, del {it(dati.versione)}{dati.ante.esiste && <span className="ml-2 text-warn">(c&apos;è già: se salvi, questo prende il suo posto)</span>}<Guida cosa={"Quante persone ci sono nel file appena letto, per station, e cosa cambia rispetto al file prima."} da={"il file MOG di Adecco appena trascinato (non ancora salvato)"} perche={"Per controllare il file prima di salvarlo."} /></h3>
          <p className="mb-2">{dati.righe.length} persone: {Object.entries(per).sort().map(([s, n]) => `${s} ${n}`).join(" · ")}</p>
          {Object.keys(per).some((s) => s.startsWith("?")) && <p className="mb-2 text-warn">Di alcune persone non so la station: controlla la colonna Sito del file.</p>}
          {dati.ante.precedente ? <p>Rispetto al file del {it(dati.ante.precedente)}: <b>{dati.ante.nCambi}</b> percentuali cambiate, <b>{dati.ante.nuovi}</b> nuovi, <b>{dati.ante.usciti}</b> usciti.</p> : <p className="text-ink-muted">È il primo file: non c&apos;è niente con cui confrontarlo.</p>}
          {(() => { const k = dati.righe.filter((r) => /^s/i.test(r.supera20 ?? "") && r.nuovaPct !== null); return k.length > 0 && <p>Persone che possono passare a una percentuale più alta: <b>{k.length}</b>. Già passate: <b>{dati.righe.filter((r) => /^s/i.test(r.giaConsolidato ?? "")).length}</b>.</p>; })()}
          {dati.ante.cambi.length > 0 && <details className="mt-1"><summary className="cursor-pointer">Percentuali cambiate</summary><ul className="ml-4 text-xs">{dati.ante.cambi.map((c) => <li key={c.nome}>{c.nome} · {c.station}: {c.prima} % → {c.dopo} %</li>)}</ul></details>}
          <div className="mt-3 flex gap-2"><button type="button" className="btn-primary" disabled={lavoro} onClick={salva}>Salva il file MOG</button> <Aiuto k="costi.mog.salva" /><button type="button" className="btn-secondary" onClick={() => setDati(null)}>Annulla</button></div>
        </div>
      )}
    </div>
  );
}

/** Aumento MOG comunicato (PDF "Mog_Cambio…" o Excel "Aumenti MOG PS"): nuova % valida da una data. */
export function VariazioneMog({ lavoratori }: { lavoratori: { cf: string; nome: string; station: string | null; pct: number | null }[] }) {
  const router = useRouter();
  const [q, setQ] = useState(""); const [pct, setPct] = useState(""); const [dal, setDal] = useState(""); const [msg, setMsg] = useState<string | null>(null);
  const [errore, setErrore] = useState<string | null>(null);
  const sel = lavoratori.find((l) => `${l.nome} (${l.station ?? "?"})` === q);
  return (
    <form className="mt-3 flex flex-wrap items-end gap-2 text-sm" onSubmit={async (e) => { e.preventDefault(); if (!sel) return; setMsg(null); setErrore(null); try { await aggiungiVariazioneMog({ cf: sel.cf, nome: sel.nome, pctNuova: Number(pct.replace(",", ".")), validaDal: dal, fonte: "manuale" }); setMsg(`Salvato ✓ ${sel.nome}, ${pct} % dal ${it(dal)}`); setQ(""); setPct(""); router.refresh(); } catch (x) { setErrore(erroreSalvando(x)); } }}>
      <label className="flex min-w-64 flex-col">Persona<input className="input" list="mog-lav" value={q} onChange={(e) => setQ(e.target.value)} placeholder="cerca per nome" required /></label>
      <datalist id="mog-lav">{lavoratori.map((l) => <option key={l.cf} value={`${l.nome} (${l.station ?? "?"})`} />)}</datalist>
      <label className="flex flex-col">Nuova percentuale<input className="input w-24" inputMode="decimal" value={pct} onChange={(e) => setPct(e.target.value)} placeholder={sel?.pct ? String(sel.pct) : "es. 50"} required /></label>
      <label className="flex flex-col">Valida dal<input className="input" type="date" value={dal} onChange={(e) => setDal(e.target.value)} required /></label>
      <button className="btn-primary" disabled={!sel}>Aggiungi aumento</button> <Aiuto k="costi.mog.variazione" />
      {msg && <span role="status" className="text-ok">{msg}</span>}
      {errore && <span role="alert" className="text-danger">{errore}</span>}
    </form>
  );
}

/** Consolidamenti previsti dal file MOG salvato, per mese e station. */
/** `cons` = consolidamenti previsti, già calcolati sul server (consolidamentiPrevisti): al browser non serve tutto il file MOG. */
export function ConsolidamentiMog({ cons }: { cons: ConsolidamentoMog[] }) {
  if (!cons.length) return null;
  const mesi = [...new Set(cons.map((c) => c.dal.slice(0, 7)))].sort();
  const st = [...new Set(cons.map((c) => c.station))].sort();
  const extra = (c: (typeof cons)[number]) => (c.nuovoMonteOre ?? 0) - (c.oreMogMese ?? 0);
  return (
    <details className="mt-3">
      <summary className="cursor-pointer text-sm font-semibold">Chi può passare a più ore garantite ({cons.length})</summary>
      <p className="mt-1 text-xs text-ink-muted">Chi negli ultimi 6 mesi ha fatto in media oltre il 20% in più delle sue ore può averne garantite di più dal mese indicato (consolidamento). Se il contratto scade prima, succede solo con una proroga.</p>
      <div className="mt-2 overflow-x-auto"><table className="table-base text-xs">
        <thead><tr><th>Dal</th>{st.map((s) => <th key={s} className="text-right">{s}</th>)}<th className="text-right">Totale</th><th className="text-right">di cui con il contratto che scade prima</th><th className="text-right">Ore garantite in più al mese</th></tr></thead>
        <tbody>{mesi.map((m) => { const x = cons.filter((c) => c.dal.startsWith(m)); return <tr key={m}><td>{meseScritto(m)}</td>{st.map((s) => <td key={s} className="text-right font-mono">{x.filter((c) => c.station === s).length || ""}</td>)}<td className="text-right font-mono">{x.length}</td><td className="text-right font-mono">{x.filter((c) => c.scadePrima).length || ""}</td><td className="text-right font-mono">{x.reduce((t, c) => t + extra(c), 0).toLocaleString("it-IT", { maximumFractionDigits: 0, useGrouping: "always" })}</td></tr>; })}</tbody>
      </table></div>
    </details>
  );
}

/** Aumenti MOG da file: PDF "Mog_Cambio_Lavoratore…" (data, % prima/dopo) + Excel "Aumenti MOG PS" (codice fiscale). */
export function AumentiMog() {
  const router = useRouter();
  const [lavoro, setLavoro] = useState(false);
  const [errore, setErrore] = useState<string | null>(null);
  const [fatto, setFatto] = useState<string | null>(null);
  const [dati, setDati] = useState<{ file: string[]; righe: AumentoUnito[] } | null>(null);
  const validi = dati?.righe.filter((r) => r.cf && r.validaDal) ?? [];
  // senza neanche un aumento salvabile il riquadro si vede lo stesso, ma non c'è niente da perdere uscendo
  const daConfermare = useDaConfermare<HTMLDivElement>(validi.length > 0, !!dati);
  const leggi = async (files: File[]) => {
    setLavoro(true); setErrore(null); setFatto(null); setDati(null);
    try {
      const letti: AumentoLetto[] = []; let dataDefault: string | null = null; const scartati: string[] = [];
      for (const f of files) {
        const buf = await f.arrayBuffer();
        dataDefault ??= meseDaNomeFile(f.name);
        if (/\.pdf$/i.test(f.name)) {
          const testo = (await pagineDaPdf(buf)).map((p) => p.map((i) => i.str).join(" ")).join("\n");
          const x = aumentiDaPdf(testo); if (!x.length) scartati.push(f.name); letti.push(...x);
        } else {
          const ExcelJS = (await import("exceljs")).default;
          const wb = new ExcelJS.Workbook(); await wb.xlsx.load(buf);
          const righe: (string | number | null)[][] = [];
          for (const ws of wb.worksheets) ws.eachRow((r) => righe.push((r.values as (string | number | null)[]).slice(1).map((v) => (v && typeof v === "object" && "result" in v ? (v as { result: string | number }).result : v))));
          const x = aumentiDaExcel(righe); if (!x.length) scartati.push(f.name); letti.push(...x);
        }
      }
      if (scartati.length) setErrore(`Non trovo aumenti in ${scartati.join(", ")}. Servono il PDF «Mog_Cambio…» o l'Excel con le colonne «Codice fiscale» e «Nuova % MOG».`);
      // i lavoratori del file MOG in uso si leggono dal sito adesso, solo se c'è qualcosa da abbinare
      if (letti.length) setDati({ file: files.map((f) => f.name), righe: unisciAumenti(letti, await contrattiMogInUso().catch(() => { throw new Error("Non riesco a leggere il file MOG in uso. Controlla la connessione e trascina di nuovo i file."); }), dataDefault) });
    } catch (e) { setErrore(erroreLeggendo(e)); } finally { setLavoro(false); }
  };
  const salva = async () => {
    if (!dati) return; setLavoro(true); setErrore(null);
    try {
      const r = await importaVariazioniMog({ file: dati.file, righe: validi.map((x) => ({ cf: x.cf!, nome: x.nome, pctNuova: x.pctNuova, validaDal: x.validaDal!, fonte: x.fonti.includes("pdf") ? `lettera Adecco (${dati.file.join(", ")})`.slice(0, 200) : `Excel (${dati.file.join(", ")})`.slice(0, 200) })) });
      setFatto(`${r.righe === 1 ? "Un aumento salvato" : `${r.righe} aumenti salvati`} ✓`); avvisa(r.righe === 1 ? "Un aumento salvato" : `${r.righe} aumenti salvati`); setDati(null); router.refresh();
    } catch (e) { setErrore(erroreSalvando(e)); } finally { setLavoro(false); }
  };
  return (
    <div className="mt-3">
      <Dropzone riservato titolo="Trascina qui gli aumenti MOG (PDF e/o Excel)" tipi={["mog-aumenti"]} accept=".pdf,.xlsx" multiple lavoro={lavoro} onFiles={leggi} aiuto="costi.mog.aumenti"
        testo={<>PDF <code>Mog_Cambio_Lavoratore_AAAA_MM_PS.pdf</code> e Excel <code>Aumenti MOG PS.xlsx</code>, anche insieme.</>} />
      {errore && <p className="mt-2 rounded-control bg-danger-soft px-3 py-2 text-sm text-danger">{errore}</p>}
      {fatto && <p className="mt-2 rounded-control bg-ok-soft px-3 py-2 text-sm text-ok">{fatto}</p>}
      {dati && (
        <div ref={daConfermare} tabIndex={-1} className={`card mt-3 scroll-mt-24 p-3 text-sm outline-none ${validi.length ? "border-2 border-warn" : ""}`}>
          {validi.length > 0 ? <NonAncoraSalvato bottone="Salva gli aumenti" piu={dati.file.length > 1} />
            : <p className="font-semibold text-warn">{dati.file.length > 1 ? "In questi file" : "In questo file"} non c&apos;è niente da salvare: a ogni aumento letto manca il codice fiscale o la data.</p>}
          <p className="mt-1 font-semibold">{dati.righe.length} aumenti letti, {validi.length} da salvare</p>
          <div className="mt-2 overflow-x-auto"><table className="table-base text-xs">
            <thead><tr><th>Station</th><th>Persona</th><th>Contratto</th><th className="text-right">% nel file MOG</th><th className="text-right">% di prima, nella lettera</th><th className="text-right">Nuova %</th><th className="text-right">Ore garantite</th><th>Dal</th><th>Da dove</th><th>Avvisi</th></tr></thead>
            <tbody>{dati.righe.map((r, i) => <tr key={i}><td>{r.station ?? "?"}</td><td>{r.nome}</td><td>{r.nContratto ?? ""}</td><td className="text-right font-mono">{r.pctFileMog ?? "—"}</td><td className="text-right font-mono">{r.pctPrima ?? "—"}</td><td className="text-right font-mono font-semibold">{r.pctNuova}</td><td className="text-right font-mono">{(Math.round(r.pctNuova / 100 * 169 * 10) / 10).toLocaleString("it-IT", { useGrouping: "always" })}</td><td>{it(r.validaDal ?? "")}</td><td>{r.fonti.join(" + ")}</td><td className={r.avvisi.length ? "text-warn" : "text-ok"}>{r.avvisi.length ? r.avvisi.join("; ") : "✓"}</td></tr>)}</tbody>
          </table></div>
          {validi.length < dati.righe.length && <p className="mt-2 text-warn">Le righe senza codice fiscale o senza data non si salvano: aggiungile a mano qui sotto.</p>}
          <div className="mt-3 flex gap-2"><button type="button" className="btn-primary" disabled={lavoro || !validi.length} onClick={salva}>Salva gli aumenti</button> <Aiuto k="costi.mog.aumenti.salva" /><button type="button" className="btn-secondary" onClick={() => setDati(null)}>Annulla</button></div>
        </div>
      )}
    </div>
  );
}
