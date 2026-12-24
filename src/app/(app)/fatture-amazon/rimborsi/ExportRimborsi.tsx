"use client";

import type ExcelJS from "exceljs";
import { scarica } from "@/lib/presenze/excelUtil";
import { useState } from "react";
import { ETICHETTA_VOCE } from "@/domain/fatture/rimborsi";
import { datiExcelRimborsi } from "./actions";
import { righeRecapExcel } from "./sintesi";

/** Excel per le contestazioni: recap mese × voce × DS e tutte le righe di fattura usate. I dati si leggono al clic. */
export function ExportRimborsi({ anno }: { anno: number }) {
  const [attesa, setAttesa] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const crea = async () => {
    const { righe, recap } = await datiExcelRimborsi(anno);
    const wb = new (await import("exceljs")).default.Workbook();
    const eur = "#,##0.00";
    const { righe: righeRecap, avviso } = righeRecapExcel(recap);
    // se qualcosa non si è letto lo dice la prima riga di tutti e due i fogli, sopra i titoli
    const avvisa = (w: ExcelJS.Worksheet) => { if (avviso) w.addRow([avviso]).font = { bold: true, color: { argb: "FFB42318" } }; };
    const r = wb.addWorksheet("Recap"); avvisa(r);
    r.addRow(["Mese", "Voce", "DS", "Nostro costo / atteso", "Rimborsato", "Differenza", "Fatture", "Fonte del costo"]).font = { bold: true };
    for (const x of righeRecap) r.addRow(x);
    [4, 5, 6].forEach((i) => (r.getColumn(i).numFmt = eur));
    r.columns.forEach((c, i) => (c.width = [9, 16, 7, 18, 14, 14, 40, 60][i]));
    const d = wb.addWorksheet("Righe fattura"); avvisa(d);
    d.addRow(["Voce", "DS", "Data", "Fattura", "Descrizione", "Quantità", "Importo (IVA escl.)", "Storno"]).font = { bold: true };
    for (const x of [...righe].sort((a, b) => a.voce.localeCompare(b.voce) || a.ds.localeCompare(b.ds) || a.data.localeCompare(b.data))) d.addRow([ETICHETTA_VOCE[x.voce], x.ds, x.data, x.numero, x.descrizione, x.quantita, x.avere, x.storno ? "sì" : ""]);
    d.getColumn(7).numFmt = eur;
    d.columns.forEach((c, i) => (c.width = [16, 7, 11, 22, 50, 10, 16, 8][i]));
    // Il confronto settimanale carburante non è più qui: sta in Gasolio: spesa e rimborso → Settimane (un solo conto).
    for (const w of [r, d]) w.views = [{ state: "frozen", ySplit: avviso ? 2 : 1 }];
    await scarica(wb, `Rimborsi_Amazon_${anno}.xlsx`);
  };
  const vai = async () => {
    setAttesa(true); setErr(null);
    try { await crea(); } catch { setErr("Non sono riuscito a preparare l'Excel: riprova."); } finally { setAttesa(false); }
  };
  return (
    <>
      <button type="button" className="btn-secondary" onClick={vai} disabled={attesa}>{attesa ? "Preparo l'Excel…" : `Scarica Excel ${anno}`}</button>
      {err && <span className="text-xs text-danger">{err}</span>}
    </>
  );
}
