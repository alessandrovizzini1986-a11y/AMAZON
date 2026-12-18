"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Dropzone } from "@/components/Dropzone";
import { leggiProf, type RigaProf } from "@/domain/forecast/prof";
import { stationForecast } from "@/domain/forecast/mappa";
import { ConfrontoPrima } from "@/components/ConfrontoPrima";
import { classeForecast, lineaDaNome, type RegolaMappa } from "@/domain/forecast/mappa";
import { workbookToGrids } from "@/lib/presenze/excelGrid";
import { sha256 } from "@/lib/presenze/riconosci";
import { scarica } from "@/lib/presenze/excelUtil";
import { aggiungiRigheForecast, avvisaForecastNonSalvato, concludiForecast, creaForecastFile, fogliExcelForecast, forecastInUso } from "./actions";
import { SETTIMANE_FORECAST } from "@/domain/forecast/promemoria";
import { Aiuto } from "@/components/Aiuto";
import { useDaConfermare } from "@/components/InVista";

type Pronto = { file: File; nome: string; linea: "ND" | "SD"; sha: string; righe: RigaProf[]; settimane: number[]; nm: RigaProf[]; inUso: { station: string; data: string; routes: number }[] | null };
const gm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;

/**
 * Caricamento dei forecast: ogni file si legge, si confronta con il forecast in uso per le stesse date (rotte per station,
 * solo i giorni che ci sono in tutti e due) e si salva solo con «Conferma e salva» (prompt «sito intelligente», fase 5).
 * Un file letto e non salvato non deve sembrare caricato (richiesta #8 del sito, 18/12/2026): l'anteprima si porta da sola
 * in vista, chi lascia la pagina viene avvisato, e gli errori di lettura non stanno nel riquadro verde.
 */
export function ForecastUpload({ regole, compatta = false }: { regole: RegolaMappa[]; /** una riga sola: nella scheda Previsione il caricamento non è la prima cosa */ compatta?: boolean }) {
  const router = useRouter();
  const [lavoro, setLavoro] = useState(false);
  const [msg, setMsg] = useState<string[]>([]);
  const [errori, setErrori] = useState<string[]>([]);
  const [chiedi, setChiedi] = useState<File[]>([]);
  const [pronti, setPronti] = useState<Pronto[]>([]);
  const anteprima = useDaConfermare<HTMLDivElement>(pronti.length > 0);
  // chi lascia la pagina con l'anteprima aperta (né salvata né annullata) riceve subito l'avviso in campanella e sul telefono
  const aperti = useRef<string[]>([]);
  useEffect(() => { aperti.current = pronti.map((p) => p.sha); }, [pronti]);
  useEffect(() => () => { if (aperti.current.length) void avvisaForecastNonSalvato(aperti.current).catch(() => undefined); }, []);

  const leggi = async (file: File, linea: "ND" | "SD"): Promise<Pronto> => {
    const buf = await file.arrayBuffer();
    const righe = leggiProf(await workbookToGrids(buf)).map((r) => ({ ...r, classe: classeForecast(r.serviceType, r.cycle, r.station, regole) }));
    const date = righe.map((r) => r.data).sort();
    const inUso = date.length ? await forecastInUso({ linea, da: date[0], a: date[date.length - 1] }).catch(() => null) : [];
    return { file, nome: file.name, linea, sha: await sha256(buf), righe, settimane: [...new Set(righe.map((r) => r.week))].sort((a, b) => a - b), nm: righe.filter((r) => r.classe === "NON_MAPPATO"), inUso };
  };
  const prepara = async (files: File[], linea?: "ND" | "SD") => {
    const letti: Pronto[] = [], senza: File[] = [];
    for (const f of files) {
      const l = linea ?? lineaDaNome(f.name);
      if (!l) { senza.push(f); continue; }
      try { letti.push(await leggi(f, l)); } catch (e) { setErrori((m) => [...m, `${f.name}: non letto, ${e instanceof Error ? e.message : String(e)}`]); }
    }
    setPronti((p) => [...p, ...letti]); setChiedi((c) => [...c, ...senza]);
  };
  const onFiles = async (files: File[]) => {
    setLavoro(true); setMsg([]); setErrori([]); setPronti([]); setChiedi([]);
    try { await prepara(files); } finally { setLavoro(false); }
  };
  const salva = async () => {
    setLavoro(true);
    try {
      for (const p of pronti) {
        try {
          const f = await creaForecastFile({ nome: p.nome, sha256: p.sha, linea: p.linea });
          if ("errore" in f) { setErrori((m) => [...m, `${p.nome}: non salvato, ${f.errore}`]); continue; }
          for (let i = 0; i < p.righe.length; i += 500) await aggiungiRigheForecast(f.id, p.righe.slice(i, i + 500));
          await concludiForecast(f.id, { righe: p.righe.length, nonMappate: p.nm.length, settimane: p.settimane });
          setMsg((m) => [...m, `${p.nome} (${p.linea}): salvato, ${p.righe.length} righe, settimane ${p.settimane.join(", ")}${p.nm.length ? ` · ${p.nm.length} righe NON_MAPPATO (${[...new Set(p.nm.map((x) => x.serviceType))].join(", ")}): aggiungi la regola nella mappa delle classi` : ""}`]);
        } catch (e) { setErrori((m) => [...m, `${p.nome}: non salvato, ${e instanceof Error ? e.message : String(e)}`]); }
      }
      setPronti([]); router.refresh();
    } finally { setLavoro(false); }
  };

  return (
    <div className="flex flex-col gap-3">
      <Dropzone compatta={compatta} titolo="Trascina qui i forecast Amazon" tipi={["forecast"]} aiuto="forecast.carica" accept=".xlsx" multiple lavoro={lavoro} onFiles={onFiles}
        testo={<><code>PROF_&lt;settimana&gt;_next.xlsx</code> (ND) e <code>PROF_&lt;settimana&gt;_same.xlsx</code> (SD), foglio PROF. Prima di salvare vedi il confronto con il forecast in uso; ogni nuovo file sostituisce il precedente per le stesse date, i vecchi restano in elenco.</>} />
      {chiedi.map((f) => (
        <div key={f.name} className="rounded-control bg-warn-soft px-4 py-3 text-sm text-warn">
          Dal nome di <b>{f.name}</b> non si capisce la linea. È un forecast
          <button type="button" className="btn-secondary mx-2 px-2 py-1 text-xs" disabled={lavoro} onClick={async () => { setChiedi((c) => c.filter((x) => x !== f)); setLavoro(true); try { await prepara([f], "ND"); } finally { setLavoro(false); } }}>ND</button>
          o
          <button type="button" className="btn-secondary mx-2 px-2 py-1 text-xs" disabled={lavoro} onClick={async () => { setChiedi((c) => c.filter((x) => x !== f)); setLavoro(true); try { await prepara([f], "SD"); } finally { setLavoro(false); } }}>SD</button>?
        </div>
      ))}
      {pronti.length > 0 && <div ref={anteprima} tabIndex={-1} role="status" className="flex scroll-mt-24 flex-col gap-3 rounded-card border-2 border-warn bg-warn-soft p-3 outline-none">
      <p className="text-sm font-semibold text-warn">{pronti.length > 1 ? `${pronti.length} file letti, non ancora salvati` : "File letto, non ancora salvato"}: il sito usa ancora il forecast di prima finché non premi «Conferma e salva».</p>
        {/* i pulsanti stanno in cima: sul telefono il confronto è più lungo dello schermo */}
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-primary" disabled={lavoro} onClick={() => void salva()}>{lavoro ? "Salvo…" : pronti.length > 1 ? `Conferma e salva i ${pronti.length} file` : "Conferma e salva"}</button>
          <button type="button" className="btn-secondary" disabled={lavoro} onClick={() => setPronti([])}>Annulla</button>
        </div>
      {pronti.map((p) => {
        const conDati = new Set((p.inUso ?? []).map((r) => r.data));
        const comuni = [...new Set(p.righe.map((r) => r.data))].filter((d) => conDati.has(d)).sort();
        const nuoveDate = [...new Set(p.righe.map((r) => r.data))].filter((d) => !conDati.has(d)).length;
        const somma = (xs: { station: string; data: string; routes: number }[]) => { const m: Record<string, number> = {}; for (const r of xs) if (comuni.includes(r.data)) m[r.station] = (m[r.station] ?? 0) + r.routes; return m; };
        const prima = somma(p.inUso ?? []), adesso = somma(p.righe.map((r) => ({ station: stationForecast(r.station), data: r.data, routes: r.routes })));
        const stazioni = [...new Set([...Object.keys(prima), ...Object.keys(adesso)])].sort();
        return (
          <div key={p.sha} className="flex flex-col gap-2 rounded-control bg-surface p-3">
            <p className="text-sm"><b>{p.nome}</b> ({p.linea}): {p.righe.length} righe, settimane {p.settimane.join(", ")}. <b>Non ancora salvato.</b></p>
            {p.settimane.length < SETTIMANE_FORECAST && <p className="text-sm text-warn">⚠ Copre solo {p.settimane.length} settimane: il forecast giusto è quello a {SETTIMANE_FORECAST} settimane (nella mail: &quot;forecast per le prossime 13 settimane&quot;).</p>}
            {p.nm.length > 0 && <p className="text-sm text-warn">⚠ {p.nm.length} righe NON_MAPPATO ({[...new Set(p.nm.map((x) => x.serviceType))].join(", ")}): dopo il salvataggio aggiungi la regola nella mappa delle classi.</p>}
            {p.inUso === null ? <p className="text-sm text-ink-muted">Non riesco a leggere il forecast in uso: il confronto non c&apos;è, puoi salvare lo stesso.</p>
              : comuni.length === 0 ? <p className="text-sm text-ink-muted">Nessun giorno in comune con il forecast in uso ({p.linea}): niente da confrontare.</p>
              : <ConfrontoPrima titolo={`Rotte ${p.linea} per station: forecast in uso e file nuovo`} prima="in uso" adesso="file nuovo" unita=""
                  righe={stazioni.map((st) => ({ voce: st, prima: prima[st] ?? null, adesso: adesso[st] ?? null }))}
                  nota={`Solo i ${comuni.length} giorni che ci sono in tutti e due (dal ${gm(comuni[0])} al ${gm(comuni[comuni.length - 1])})${nuoveDate ? `; il file aggiunge ${nuoveDate} giorni nuovi, che non si confrontano` : ""}. Le rotte sono la somma delle righe del foglio PROF, tutte le classi.`} />}
          </div>
        );
      })}
      </div>}
      {errori.length > 0 && <ul role="alert" className="rounded-control bg-danger-soft px-4 py-3 text-sm text-danger">{errori.map((m, i) => <li key={i}>• {m}</li>)}</ul>}
      {msg.length > 0 && <ul className="rounded-control bg-ok-soft px-4 py-3 text-sm">{msg.map((m, i) => <li key={i}>• {m}</li>)}</ul>}
    </div>
  );
}

/** Export delle viste del forecast: una tabella nativa per foglio. I dati si chiedono al sito solo al clic. */
export function ExportForecast({ n, oggi, nome }: { n: number; oggi: string; nome: string }) {
  const [lavoro, setLavoro] = useState(false);
  const [errore, setErrore] = useState(false);
  const go = async () => {
    setLavoro(true); setErrore(false);
    try {
      const tabelle = await fogliExcelForecast(n, oggi);
      const wb = new (await import("exceljs")).default.Workbook();
      wb.creator = "FleetDSP";
      for (const [k, t] of tabelle.entries()) {
        const ws = wb.addWorksheet(t.foglio.slice(0, 31));
        ws.addTable({ name: `t${k}`, ref: "A1", headerRow: true, style: { theme: "TableStyleMedium2", showRowStripes: true }, columns: t.colonne.map((name) => ({ name, filterButton: true })), rows: t.righe.length ? t.righe : [t.colonne.map(() => null)] });
        t.colonne.forEach((_, i) => { ws.getColumn(i + 1).width = 14; });
      }
      await scarica(wb, nome);
    } catch {
      setErrore(true);
    } finally {
      setLavoro(false);
    }
  };
  return (
    <span className="inline-flex items-center gap-1">
      {errore && <span className="text-xs text-danger" role="alert">Non sono riuscito a preparare l&apos;Excel: riprova.</span>}
      <button type="button" className="btn-secondary h-10" onClick={go} disabled={lavoro}>{lavoro ? "Preparo l\u2019Excel…" : "Scarica Excel"}</button><Aiuto k="forecast.excel" />
    </span>
  );
}
