"use client";

import { useState } from "react";
import type ExcelJS from "exceljs";
import { scarica, tabella } from "@/lib/presenze/excelUtil";
import { avvisa } from "@/lib/avvisi";
import { excelControlli, type FiltroControlli } from "./actions";

/** Excel della vista aperta: le righe (tutte, non solo quelle a video) si leggono al clic, così la pagina resta leggera. */
export function ExportControlli({ nome, filtro, righe }: { nome: string; filtro: FiltroControlli; righe: number }) {
  const [lavoro, setLavoro] = useState(false);
  const vai = async () => {
    setLavoro(true);
    try {
      const x = await excelControlli(filtro);
      const wb: ExcelJS.Workbook = new (await import("exceljs")).default.Workbook();
      tabella(wb.addWorksheet("Controllo"), "Controllo", x.colonne.map((c) => ({ name: c, ...(c.includes("€") ? { numFmt: "#,##0.00" } : {}), ...(c === "Nome" || c === "Voci" ? { width: 34 } : {}) })), x.righe);
      await scarica(wb, `Controlli_buste_${nome}.xlsx`);
    } catch { avvisa("Non riesco a preparare il file Excel. Ricarica la pagina e riprova.", { tipo: "errore" }); } finally { setLavoro(false); }
  };
  return <button type="button" className="btn-secondary h-10" onClick={vai} disabled={!righe || lavoro}>{lavoro ? "Preparo l'Excel…" : "Scarica in Excel"}</button>;
}
