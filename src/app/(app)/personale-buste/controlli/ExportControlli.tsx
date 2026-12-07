"use client";

import type ExcelJS from "exceljs";
import { scarica, tabella } from "@/lib/presenze/excelUtil";

/** Excel della vista aperta. */
export function ExportControlli({ nome, colonne, righe }: { nome: string; colonne: string[]; righe: (string | number | null)[][] }) {
  const vai = async () => {
    const wb: ExcelJS.Workbook = new (await import("exceljs")).default.Workbook();
    tabella(wb.addWorksheet("Controllo"), "Controllo", colonne.map((c) => ({ name: c, ...(c.includes("€") ? { numFmt: "#,##0.00" } : {}), ...(c === "Nome" || c === "Voci" ? { width: 34 } : {}) })), righe);
    await scarica(wb, `Controlli_buste_${nome}.xlsx`);
  };
  return <button type="button" className="btn-secondary h-10" onClick={vai} disabled={!righe.length}>Scarica Excel</button>;
}
