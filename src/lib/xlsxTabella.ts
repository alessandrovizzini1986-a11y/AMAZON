/**
 * Scarica in Excel i numeri di un grafico (browser). La libreria si carica solo quando qualcuno preme il pulsante.
 * Una riga di intestazione, una riga per dato, il totale in fondo: pronto per i filtri e le tabelle pivot.
 */
import type { Formato } from "@/components/panoramica/formati";
import { formatoExcel, nomeFile, righeFoglio, type Cella } from "@/domain/tabellaDati";

export async function scaricaTabella(x: { file: string; colonne: string[]; righe: (Cella | undefined)[][]; totale?: (Cella | undefined)[]; /** più righe di totale (Amazon e GLS non si sommano) */ totali?: (Cella | undefined)[][]; formati?: (Formato | null)[]; nota?: string }) {
  const ExcelJS = (await import("exceljs")).default;
  const { scarica } = await import("@/lib/presenze/excelUtil");
  const f = righeFoglio(x.colonne, x.righe, x.totale);
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Dati");
  ws.addRow(f.intestazione).font = { bold: true };
  for (const r of f.righe) ws.addRow(r);
  if (f.totale) ws.addRow(f.totale).font = { bold: true };
  for (const t of x.totali ?? []) ws.addRow(righeFoglio(x.colonne, [], t).totale!).font = { bold: true };
  f.intestazione.forEach((c, i) => {
    const col = ws.getColumn(i + 1);
    col.width = Math.min(40, Math.max(12, c.length + 4));
    const fmt = formatoExcel(x.formati?.[i]);
    if (fmt) col.numFmt = fmt;
    if (i) col.alignment = { horizontal: "right" };
  });
  ws.views = [{ state: "frozen", ySplit: 1 }];
  if (x.nota) { ws.addRow([]); ws.addRow([x.nota]).font = { italic: true, color: { argb: "FF667085" } }; }
  await scarica(wb, `${nomeFile(x.file)}.xlsx`);
}
