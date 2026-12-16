import { describe, expect, it } from 'vitest';
import ExcelJS from 'exceljs';
import { costruisciExcel } from '@/lib/incentivi-peak';

import { inputEsempio } from './fixtures/esempio';

describe('export Excel', async () => {
  const wb = await costruisciExcel(inputEsempio());
  it('ha i fogli nell\'ordine di lettura', () => {
    expect(wb.worksheets.map(w => w.name)).toEqual(['Leggimi', 'Riepilogo', 'Verifica', 'Pagato_Amazon', 'Calcolo', 'Rotte', 'Rotte_griglia', 'Rotta_Max', 'Parametri', 'Controlli']);
  });
  it('ogni intestazione di tabella ha una nota e ogni tabella ha il titolo sopra', () => {
    for (const ws of wb.worksheets) for (const t of Object.values((ws as any).tables ?? {}) as any[]) {
      const ref: string = t.table.tableRef ?? t.table.ref; const m = /^([A-Z]+)(\d+)/.exec(ref)!; const h = Number(m[2]);
      const nCol = t.table.columns.length;
      for (let j = 1; j <= nCol; j++) expect(ws.getCell(h, j).note, `${ws.name}!${h}:${j}`).toBeTruthy();
      expect(ws.getCell(h - 5, 1).value, `${ws.name} titolo`).toBeTruthy();
    }
  });
  it('il calcolo e\' a formule, con il risultato in cache', () => {
    const c = wb.getWorksheet('Calcolo')!;
    const v = c.getCell('U7').value as any;
    expect(typeof v.formula).toBe('string');
    expect(v.formula).toMatch(/Q7\*M7\+T7\*N7/);
  });
  it('si scrive e si rilegge (xlsx valido)', async () => {
    const buf = await wb.xlsx.writeBuffer();
    const wb2 = new ExcelJS.Workbook(); await wb2.xlsx.load(buf as any);
    expect(wb2.getWorksheet('Verifica')).toBeTruthy();
    expect(buf.byteLength).toBeGreaterThan(50_000);
  });
});

describe('file pronto per Excel', () => {
  it('in ogni foglio le note (legacyDrawing) vengono prima delle tabelle (tableParts), come vuole Excel', async () => {
    const JSZip = (await import('jszip')).default;
    const { xlsxPerExcel } = await import('@/lib/incentivi-peak/xlsx');
    const wb = await costruisciExcel(inputEsempio());
    const zip = await JSZip.loadAsync(await xlsxPerExcel(wb));
    const fogli = Object.keys(zip.files).filter((n) => /^xl\/worksheets\/sheet\d+\.xml$/.test(n));
    let controllati = 0;
    for (const n of fogli) {
      const x = await zip.files[n].async('string');
      const l = x.indexOf('<legacyDrawing'), t = x.indexOf('<tableParts');
      if (l >= 0 && t >= 0) { expect(l).toBeLessThan(t); controllati++; }
    }
    expect(controllati).toBeGreaterThan(5);
  });
});
