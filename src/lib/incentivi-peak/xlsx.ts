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

/**
 * exceljs fa tutte le note grandi uguali (due colonne per quattro righe): in Excel una spiegazione lunga resta tagliata. Qui ogni nota
 * prende l'altezza del suo testo. Il riquadro si apre sotto la riga dei titoli, largo circa 340 punti.
 */
export async function allargaNote(buf: ArrayBuffer | Uint8Array): Promise<Uint8Array> {
  const zip = await JSZip.loadAsync(buf), LARGO = 340, RIGA = 20, PER_RIGA = 50;
  for (const nome of Object.keys(zip.files).filter((n) => /^xl\/comments\d+\.xml$/.test(n))) {
    const n = /(\d+)\.xml$/.exec(nome)![1], vml = zip.files[`xl/drawings/vmlDrawing${n}.vml`], foglio = zip.files[`xl/worksheets/sheet${n}.xml`];
    if (!vml || !foglio) continue;
    const lunghe = new Map<string, number>(), xml = await foglio.async('string');
    for (const m of (await zip.files[nome].async('string')).matchAll(/<comment ref="([A-Z]+)(\d+)"[^>]*>([\s\S]*?)<\/comment>/g)) lunghe.set(`${Number(m[2]) - 1},${[...m[1]].reduce((a, c) => a * 26 + c.charCodeAt(0) - 64, 0) - 1}`, m[3].replace(/<[^>]+>/g, '').length);
    const largo = new Map<number, number>(); for (const m of xml.matchAll(/<col min="(\d+)" max="(\d+)" width="([\d.]+)"/g)) for (let i = Number(m[1]); i <= Number(m[2]); i++) largo.set(i - 1, Math.round(Number(m[3]) * 7 + 5));
    const testo = await vml.async('string');
    zip.file(vml.name, testo.replace(/<v:shape [\s\S]*?<\/v:shape>/g, (s) => {
      const r = Number(/<x:Row>(\d+)</.exec(s)?.[1]), c = Number(/<x:Column>(\d+)</.exec(s)?.[1]), q = lunghe.get(`${r},${c}`);
      if (q === undefined) return s;
      let fine = c, resto = LARGO; while (resto > (largo.get(fine) ?? 64)) { resto -= largo.get(fine) ?? 64; fine++; }
      const alto = (Math.ceil(q / PER_RIGA) + 2) * 15;
      return s.replace(/<x:Anchor>[^<]*</, `<x:Anchor>${c}, 0, ${r + 1}, 0, ${fine}, ${resto}, ${r + 1 + Math.ceil(alto / RIGA)}, 0<`).replace(/width:[\d.]+pt;height:[\d.]+pt/, `width:${LARGO * 0.75}pt;height:${alto * 0.75}pt`);
    }));
  }
  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
}
