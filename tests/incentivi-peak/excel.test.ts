import { describe, expect, it } from 'vitest';
import ExcelJS from 'exceljs';
import { calcolaPeak, costruisciExcel } from '@/lib/incentivi-peak';

import { inputEsempio } from './fixtures/esempio';

describe('export Excel', async () => {
  const wb = await costruisciExcel(inputEsempio());
  it('ha i fogli nell\'ordine di lettura', () => {
    expect(wb.worksheets.map(w => w.name)).toEqual(['Dashboard', 'Leggimi', 'Riepilogo', 'Verifica', 'Pagato_Amazon', 'Calcolo', 'Rotte', 'Rotte_griglia', 'Rotta_Max', 'Parametri', 'Controlli']);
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
  it('Dashboard: totali a formula con il risultato della libreria, DS in ordine di stimato, tendina per l\'ordine', () => {
    const d = wb.getWorksheet('Dashboard')!;
    const calc = calcolaPeak(inputEsempio().rotte, inputEsempio().parametri, inputEsempio().cr ?? []);
    const tot = Math.round(calc.reduce((t, c) => t + c.totale, 0) * 100) / 100;
    const stima = d.getCell('D7').value as any;
    expect(stima.formula).toMatch(/^SUM\(Calcolo!\$Y\$7/);
    expect(stima.result).toBe(tot);
    expect((d.getCell('A7').value as any).formula).toMatch(/^SUM\(Pagato_Amazon!\$G\$/);
    expect(d.getCell('B9').value).toBe('Stimato a fine Peak (dal più grande)');
    expect((d.getCell('B9') as any).dataValidation.formulae[0]).toMatch(/Anagrafico \(A-Z\)/);
    // tabella per DS: intestazione in riga 16, righe dalla 17, ordinate per stimato
    const stime: number[] = [];
    for (let r = 17; d.getCell(`A${r}`).value !== 'TOTALE'; r++) {
      const v = d.getCell(`F${r}`).value as any;
      expect(v.formula).toMatch(/^INDEX\(/);
      stime.push(v.result ?? 0); // exceljs non scrive i risultati a 0
    }
    expect(stime.length).toBeGreaterThan(1);
    expect([...stime].sort((a, b) => b - a)).toEqual(stime);
    expect(Math.round(stime.reduce((t, x) => t + x, 0))).toBe(Math.round(tot));
    // righe del perché con altezza fissa e testo a capo (Excel non le alza da solo)
    expect(d.getRow(17).height).toBeGreaterThan(15);
    expect(d.getCell('O17').alignment?.wrapText).toBe(true);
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
