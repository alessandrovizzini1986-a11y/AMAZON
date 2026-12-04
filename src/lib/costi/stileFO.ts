/**
 * Grafica dei fogli F.O. (Amazon e GLS) come nei file del titolare: intestazione azzurra, fasce colorate a sinistra
 * con il nome del gruppo in verticale, voci in corsivo centrate, griglia, importi in formato contabile €,
 * celle compilate colorate come il loro gruppo, riepilogo a destra in riquadri.
 */
import type ExcelJS from "exceljs";

export const EUR_FO = '_-"€" * #,##0.00_-;-"€" * #,##0.00_-;_-"€" * "-"??_-;_-@_-';
const tinta = (argb: string): ExcelJS.Fill => ({ type: "pattern", pattern: "solid", fgColor: { argb } });
const sottile: ExcelJS.Border = { style: "thin", color: { argb: "FF000000" } };
const spesso: ExcelJS.Border = { style: "medium", color: { argb: "FF000000" } };

/** Fasce a sinistra (colonna B): righe, nome, colore della fascia e colore chiaro delle celle compilate. */
const GRUPPI = [
  { da: 3, a: 40, nome: "Fleet Management", fascia: "FFC6E0B4", cella: "FFE2EFDA" },
  { da: 41, a: 57, nome: "", fascia: "FFFFE699", cella: "FFFFF2CC" },
  { da: 58, a: 59, nome: "Devices", fascia: "FFF4B084", cella: "FFFCE4D6" },
  { da: 60, a: 61, nome: "Accantonamenti", fascia: "FF9BC2E6", cella: "FFDDEBF7" },
  { da: 62, a: 69, nome: "", fascia: "FFA6A6A6", cella: "FFEDEDED" },
];
const COLONNE = ["B", "C", "D", "E", "F", "G", "H", "I", "J", "K"];

export function stileFO(ws: ExcelJS.Worksheet, opz: { righeEvidenziate?: { riga: number; colore: string; soloVoce?: boolean }[] } = {}) {
  const font = { name: "Calibri", size: 9 };
  // intestazione
  for (const c of COLONNE.slice(1)) {
    const x = ws.getCell(`${c}2`);
    x.fill = tinta("FFBDD7EE"); x.font = { ...font, bold: true }; x.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
  }
  ws.getRow(2).height = 24;
  // fasce a sinistra
  for (const g of GRUPPI) {
    ws.unMergeCells(`B${g.da}:B${g.a}`);
    for (let r = g.da; r <= g.a; r++) ws.getCell(`B${r}`).value = null;
    ws.mergeCells(`B${g.da}:B${g.a}`);
    const b = ws.getCell(`B${g.da}`);
    b.value = g.nome || null; b.fill = tinta(g.fascia);
    const corta = g.a - g.da < 3;
    b.font = { ...font, size: corta ? 7 : 9, bold: true, italic: true }; b.alignment = { textRotation: 90, horizontal: "center", vertical: "middle", wrapText: corta };
    for (let r = g.da; r <= g.a; r++) {
      const v = ws.getCell(`C${r}`);
      v.font = { ...font, italic: true }; v.alignment = { horizontal: "center", vertical: "middle", shrinkToFit: true };
      for (const c of ["D", "E", "F", "G", "H", "I", "J"]) {
        const x = ws.getCell(`${c}${r}`);
        x.font = font;
        if (x.value !== null && x.value !== undefined && x.value !== "") { x.numFmt = EUR_FO; x.fill = tinta(g.cella); }
      }
      // NOTE: testo in corsivo grigio; i totali (K60, K61…) restano numeri normali
      const k = ws.getCell(`K${r}`);
      k.font = typeof k.value === "string" ? { ...font, italic: true, color: { argb: "FF595959" } } : font;
    }
  }
  for (const e of opz.righeEvidenziate ?? []) for (const c of e.soloVoce ? ["C"] : ["D", "E", "F", "G", "H", "I", "J", "K"]) ws.getCell(`${c}${e.riga}`).fill = tinta(e.colore);
  // griglia B2:K69, bordo esterno spesso
  for (let r = 2; r <= 69; r++) for (const c of COLONNE) {
    const x = ws.getCell(`${c}${r}`);
    x.border = { top: r === 2 ? spesso : sottile, bottom: r === 69 || r === 2 ? spesso : sottile, left: c === "B" ? spesso : sottile, right: c === "K" ? spesso : sottile };
  }
  for (let r = 3; r <= 69; r++) ws.getRow(r).height = 13;
  // riepilogo a destra: riquadri
  const riquadro = (r0: number, r1: number, intest?: number) => {
    for (let r = r0; r <= r1; r++) for (const c of ["O", "P"]) {
      const x = ws.getCell(`${c}${r}`);
      x.border = { top: r === r0 ? spesso : sottile, bottom: r === r1 ? spesso : sottile, left: c === "O" ? spesso : sottile, right: c === "P" ? spesso : sottile };
      x.font = { ...font, bold: r === intest || x.font?.bold === true };
      if (c === "P" && r !== intest && x.numFmt !== "0.00%") x.numFmt = EUR_FO;
      if (r === intest) { x.fill = tinta("FFBDD7EE"); x.alignment = { horizontal: "center" }; }
    }
  };
  riquadro(59, 69, 59);
  riquadro(71, 73);
  for (const ref of ["O57", "P57", "O58", "P58"]) { const x = ws.getCell(ref); if (x.value !== null && x.value !== undefined) { x.font = font; if (ref.startsWith("P")) x.numFmt = EUR_FO; } }
  for (const ref of ["L3", "K60", "L60", "K61", "L61", "K67", "K68"]) { const x = ws.getCell(ref); if (x.value) x.numFmt = EUR_FO; }
  ws.getColumn("B").width = 5; ws.getColumn("C").width = 30;
  for (const c of ["D", "E", "F", "G", "H", "I", "J"]) ws.getColumn(c).width = 13;
  ws.getColumn("K").width = 30; ws.getColumn("L").width = 14; ws.getColumn("M").width = 14;
  ws.pageSetup = { ...ws.pageSetup, orientation: "landscape", paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0, printArea: "B2:P73" };
  ws.views = [{ state: "frozen", xSplit: 3, ySplit: 2, showGridLines: false }];
}
