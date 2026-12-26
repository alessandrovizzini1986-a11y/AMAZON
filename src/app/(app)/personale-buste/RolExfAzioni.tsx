"use client";

import { useMemo, useState } from "react";
import { spacchetta, type Pacco } from "./pacco";
import { recapRolExf, type RolExfDaGodere } from "@/domain/personale/buste";

type Persona = RolExfDaGodere & { valore: number | null };

/** Copia per Teams (tabella vera, con il testo di riserva) e Excel con riepilogo e dettaglio persona per persona. */
export function RolExfAzioni({ persone: pacco, anno, scadenza, mesiRestanti, gls }: { persone: Pacco<Persona>; anno: number; scadenza: string; mesiRestanti: number; gls: boolean }) {
  const [esito, setEsito] = useState("");
  const persone = useMemo(() => spacchetta(pacco), [pacco]); // arrivano impacchettate (vedi pacco.ts): sono tutte, non solo quelle in tabella
  const r = recapRolExf(persone, { anno, scadenza, mesiRestanti });
  const conferma = (t: string) => { setEsito(t); window.setTimeout(() => setEsito(""), 2500); };
  const copia = async () => {
    try {
      if (typeof ClipboardItem !== "undefined" && navigator.clipboard?.write) await navigator.clipboard.write([new ClipboardItem({ "text/html": new Blob([r.html], { type: "text/html" }), "text/plain": new Blob([r.testo], { type: "text/plain" }) })]);
      else await navigator.clipboard.writeText(r.testo);
      conferma("Tabella copiata: incollala in Teams ✓");
    } catch { conferma("Non riesco a copiare: seleziona la tabella qui sotto e copiala a mano."); }
  };
  const excel = async () => {
    const ExcelJS = (await import("exceljs")).default;
    const { scarica } = await import("@/lib/presenze/excelUtil");
    const wb = new ExcelJS.Workbook();
    const ore = "#,##0.0", eur = '#,##0 "€"';
    const intest = (ws: import("exceljs").Worksheet, col: { h: string; w: number; f?: string }[]) => {
      ws.columns = col.map((c) => ({ header: c.h, width: c.w, style: c.f ? { numFmt: c.f } : {} }));
      ws.getRow(1).font = { bold: true }; ws.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFDBE7F5" } };
      ws.views = [{ state: "frozen", ySplit: 1 }];
    };
    const ws = wb.addWorksheet("Riepilogo");
    intest(ws, [{ h: "Station", w: 12 }, { h: "Persone", w: 10 }, { h: "ROL (h)", w: 12, f: ore }, { h: "Ex fest. (h)", w: 12, f: ore }, { h: "Totale (h)", w: 12, f: ore }, { h: "Al mese fino a marzo (h)", w: 22, f: ore }, { h: "Valore", w: 14, f: eur }]);
    for (const x of [...r.righe, r.totale]) ws.addRow([x.station, x.persone, x.rol, x.exfest, x.totale, x.alMese, x.valore]);
    ws.lastRow!.font = { bold: true };
    ws.addRow([]); ws.addRow([`Da far godere entro il ${scadenza.split("-").reverse().join("/")}: quelli rimasti si pagano nella busta di aprile (LUL di marzo).`]);
    const wd = wb.addWorksheet("Dettaglio");
    intest(wd, [{ h: "Station", w: 10 }, { h: "Persona", w: 30 }, { h: "Qualifica", w: 18 }, { h: "ROL (h)", w: 10, f: ore }, { h: "Ex fest. (h)", w: 12, f: ore }, { h: "Totale (h)", w: 11, f: ore }, { h: "Al mese fino a marzo (h)", w: 22, f: ore }, { h: "Valore", w: 12, f: eur }, { h: "Da", w: 30 }]);
    const mesi = Math.max(1, mesiRestanti);
    for (const p of [...persone].sort((a, b) => a.station.localeCompare(b.station) || b.rol + b.exfest - (a.rol + a.exfest))) wd.addRow([p.station, p.nome, p.qualifica, p.rol, p.exfest, Math.round((p.rol + p.exfest) * 100) / 100, Math.round(((p.rol + p.exfest) / mesi) * 100) / 100, p.valore, p.fonte]);
    wd.autoFilter = { from: "A1", to: "I1" };
    await scarica(wb, `ROL_ExFest_da_godere_${anno}${gls ? "_GLS" : ""}_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="btn-primary" onClick={copia}>Copia la tabella per Teams</button>
        <button type="button" className="btn-secondary" onClick={excel}>Scarica in Excel, persona per persona</button>
        {esito && <span className="text-sm font-semibold text-ok">{esito}</span>}
      </div>
      {/* anteprima di quello che si incolla in Teams: l'HTML lo compone il sito con codici station e numeri */}
      <div className="anteprima-messaggio overflow-auto rounded-control bg-surface p-3 text-xs" dangerouslySetInnerHTML={{ __html: r.html }} />
    </div>
  );
}
