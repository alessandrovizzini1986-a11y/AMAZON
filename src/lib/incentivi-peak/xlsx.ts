import JSZip from 'jszip';
import type ExcelJS from 'exceljs';

/**
 * exceljs scrive <tableParts> prima di <legacyDrawing> (le note) nei fogli che hanno tabelle e note insieme: lo schema di
 * Excel vuole il contrario e Excel apre il file come «danneggiato» (LibreOffice invece lo accetta). Qui si riordina.
 */
export async function riordinaFogli(buf: ArrayBuffer | Uint8Array): Promise<Uint8Array> {
  const zip = await JSZip.loadAsync(buf);
  for (const nome of Object.keys(zip.files).filter((n) => /^xl\/worksheets\/sheet\d+\.xml$/.test(n))) {
    const xml = await zip.files[nome].async('string');
    const legacy = /<legacyDrawing [^>]*\/>/.exec(xml);
    const tabelle = xml.indexOf('<tableParts');
    if (!legacy || tabelle < 0 || legacy.index < tabelle) continue;
    const senza = xml.slice(0, legacy.index) + xml.slice(legacy.index + legacy[0].length);
    zip.file(nome, senza.slice(0, tabelle) + legacy[0] + senza.slice(tabelle));
  }
  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
}

/** Il file Excel pronto da scaricare: scritto da exceljs e riordinato perché Excel lo apra senza riparazioni. */
export async function xlsxPerExcel(wb: ExcelJS.Workbook): Promise<Uint8Array> {
  return riordinaFogli(await wb.xlsx.writeBuffer() as ArrayBuffer);
}
