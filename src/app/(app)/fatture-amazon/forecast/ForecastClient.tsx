"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Dropzone } from "@/components/Dropzone";
import { leggiProf } from "@/domain/forecast/prof";
import { classeForecast, lineaDaNome, type RegolaMappa } from "@/domain/forecast/mappa";
import { workbookToGrids } from "@/lib/presenze/excelGrid";
import { sha256 } from "@/lib/presenze/riconosci";
import { scarica } from "@/lib/presenze/excelUtil";
import { aggiungiRigheForecast, concludiForecast, creaForecastFile, fogliExcelForecast } from "./actions";
import { SETTIMANE_FORECAST } from "@/domain/forecast/promemoria";
import { Aiuto } from "@/components/Aiuto";

export function ForecastUpload({ regole }: { regole: RegolaMappa[] }) {
  const router = useRouter();
  const [lavoro, setLavoro] = useState(false);
  const [msg, setMsg] = useState<string[]>([]);
  const [chiedi, setChiedi] = useState<File | null>(null);

  const carica = async (file: File, lineaScelta?: "ND" | "SD") => {
    const linea = lineaScelta ?? lineaDaNome(file.name);
    if (!linea) { setChiedi(file); return; }
    const buf = await file.arrayBuffer();
    const righe = leggiProf(await workbookToGrids(buf)).map((r) => ({ ...r, classe: classeForecast(r.serviceType, r.cycle, r.station, regole) }));
    const f = await creaForecastFile({ nome: file.name, sha256: await sha256(buf), linea });
    if ("errore" in f) { setMsg((m) => [...m, `${file.name}: ${f.errore}`]); return; }
    for (let i = 0; i < righe.length; i += 500) await aggiungiRigheForecast(f.id, righe.slice(i, i + 500));
    const nm = righe.filter((r) => r.classe === "NON_MAPPATO");
    const settimane = [...new Set(righe.map((r) => r.week))].sort((a, b) => a - b);
    // Amazon manda anche forecast più corti: servono quelli a 13 settimane ("forecast per le prossime 13 settimane")
    if (settimane.length < SETTIMANE_FORECAST) setMsg((m) => [...m, `⚠ ${file.name}: copre solo ${settimane.length} settimane. Il forecast giusto è quello a ${SETTIMANE_FORECAST} settimane (nella mail: "forecast per le prossime 13 settimane"): controlla di aver scaricato quello.`]);
    await concludiForecast(f.id, { righe: righe.length, nonMappate: nm.length, settimane });
    setMsg((m) => [...m, `${file.name} (${linea}): ${righe.length} righe, settimane ${settimane.join(", ")}${nm.length ? ` · ${nm.length} righe NON_MAPPATO (${[...new Set(nm.map((x) => x.serviceType))].join(", ")}): aggiungi la regola nella mappa` : " · nessuna riga NON_MAPPATO"}`]);
  };

  const onFiles = async (files: File[]) => {
    setLavoro(true); setMsg([]);
    try {
      for (const f of files) {
        try { await carica(f); } catch (e) { setMsg((m) => [...m, `${f.name}: ${e instanceof Error ? e.message : String(e)}`]); }
      }
      router.refresh();
    } finally {
      setLavoro(false);
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <Dropzone titolo="Trascina qui i forecast Amazon" tipi={["forecast"]} aiuto="forecast.carica" accept=".xlsx" multiple lavoro={lavoro} onFiles={onFiles}
        testo={<><code>PROF_&lt;settimana&gt;_next.xlsx</code> (ND) e <code>PROF_&lt;settimana&gt;_same.xlsx</code> (SD), foglio PROF. Ogni nuovo file sostituisce il precedente per le stesse date; i vecchi restano in elenco.</>} />
      {chiedi && (
        <div className="rounded-control bg-warn-soft px-4 py-3 text-sm text-warn">
          Dal nome di <b>{chiedi.name}</b> non si capisce la linea. È un forecast
          <button type="button" className="btn-secondary mx-2 px-2 py-1 text-xs" onClick={async () => { const f = chiedi; setChiedi(null); setLavoro(true); try { await carica(f, "ND"); router.refresh(); } finally { setLavoro(false); } }}>ND (next day)</button>
          o
          <button type="button" className="btn-secondary mx-2 px-2 py-1 text-xs" onClick={async () => { const f = chiedi; setChiedi(null); setLavoro(true); try { await carica(f, "SD"); router.refresh(); } finally { setLavoro(false); } }}>SD (same day)</button>?
        </div>
      )}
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
