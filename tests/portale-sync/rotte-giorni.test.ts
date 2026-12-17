import { describe, it, expect } from 'vitest';
import { CATEGORIE, confrontoSettimana, oggiDi, type RigaForecast, type RigaRotta } from '@/lib/portale-sync/rotte-vs-forecast';
import JSZip from 'jszip';
import { excelRotteForecast, fileRotteForecast } from '@/lib/portale-sync/rotteExcel';

// martedì 8 dicembre 2026: la settimana Amazon va da domenica 6 a sabato 12; giorni chiusi = domenica e lunedì
const OGGI = '2026-12-08', DOM = '2026-12-06', LUN = '2026-12-07';
const tante = (data: string, s: string, n: number): RigaRotta[] => Array.from({ length: n }, (_, i) => ({ data, stazione: s, transporter_id: `T${i}`, tipo_servizio: 'Standard Parcel', pacchi_consegnati: 50 }));
const fc = (data: string, stazione: string, next: number, same = 0, mfn = 0): RigaForecast => ({ data, stazione, next, same, mfn });
const rotte = [...tante(DOM, 'DER1', 9), ...tante(LUN, 'DER1', 12), ...tante(DOM, 'DLO2', 20)];
const forecast = [fc(DOM, 'DER1', 10), fc(LUN, 'DER1', 11), fc(DOM, 'DLO2', 22, 3), fc(LUN, 'DLO2', 21), fc(OGGI, 'DER1', 8)];
const coperti = new Set([`${DOM}|DER1`, `${LUN}|DER1`, `${DOM}|DLO2`]);
const pagate = new Map([[`${LUN}|DER1`, { next: 11, same: 0, mfn: 2 }]]);

describe('rotte contro forecast, giorno per giorno', () => {
  const s = confrontoSettimana(rotte, forecast, OGGI, { coperti, pagate });

  it('i giorni di ogni DS sommati danno i totali della DS', () => {
    for (const x of s.stazioni) for (const c of CATEGORIE) {
      expect(x.dettaglio.reduce((t, g) => t + g.rotte[c], 0)).toBe(x[c].rotte);
      expect(x.dettaglio.reduce((t, g) => t + g.forecast[c], 0)).toBe(x[c].forecast);
    }
    expect(s.stazioni.find((x) => x.stazione === 'DER1')!.dettaglio.map((g) => [g.data, g.fonte])).toEqual([[DOM, 'giro'], [LUN, 'harmony']]);
  });

  it('un giorno non scaricato non entra: non è zero', () => {
    const dlo2 = s.stazioni.find((x) => x.stazione === 'DLO2')!;
    expect(dlo2.dettaglio.map((g) => g.data)).toEqual([DOM]);
    expect(dlo2.mancanti).toEqual([LUN]);
  });

  it('il totale per giorno somma le DS e torna con il totale della settimana', () => {
    expect(s.totale.dettaglio.map((g) => g.data)).toEqual([DOM, LUN]);
    expect(s.totale.dettaglio[0].rotte.next).toBe(29);
    expect(s.totale.dettaglio[0].forecast).toEqual({ next: 32, same: 3, mfn: 0 });
    expect(s.totale.dettaglio[1].rotte).toEqual({ next: 11, same: 0, mfn: 2 });
    for (const c of CATEGORIE) expect(s.totale.dettaglio.reduce((t, g) => t + g.rotte[c], 0)).toBe(s.totale[c].rotte);
  });

  it('una settimana passata si chiede per nome e non ha le rotte di oggi', () => {
    const dopo = confrontoSettimana(rotte, forecast, '2026-12-15', { coperti, pagate, settimana: s.settimana });
    expect(dopo.settimana).toBe(s.settimana);
    expect(dopo.totale.tutte).toEqual(s.totale.tutte);
    expect(dopo.oggi).toBeNull();
  });

  it('il grafico della settimana ha tutti i giorni: chiusi con le rotte, gli altri solo con il forecast', () => {
    expect(s.grafico.map((g) => g.data)).toHaveLength(7);
    expect(s.grafico.slice(0, 3)).toEqual([{ data: DOM, forecast: 35, rotte: 29, stato: 'chiuso' }, { data: LUN, forecast: 11, rotte: 13, stato: 'chiuso', senza: ['DLO2'] }, { data: OGGI, forecast: 8, rotte: null, stato: 'futuro' }]);
    expect(s.grafico[6]).toEqual({ data: '2026-12-12', forecast: null, rotte: null, stato: 'futuro' }); // nessun forecast: vuoto, non zero
  });

  it("l'Excel scaricato ha dentro il grafico, collegato alle celle del recap", async () => {
    const zip = await JSZip.loadAsync(await fileRotteForecast({ ...s, soglia: 10, scaricatoIl: '2026-12-08T10:00:00Z' }));
    const grafico = await zip.file('xl/charts/chart1.xml')!.async('string');
    expect(grafico).toContain("'Recap'!$N$");
    expect(grafico).toContain('<c:v>dom 06/12</c:v>');
    expect(grafico).toMatch(/<c:v>Forecast<\/c:v>[\s\S]*<c:v>35<\/c:v>[\s\S]*<c:v>Rotte<\/c:v>[\s\S]*<c:v>29<\/c:v>/);
    expect(await zip.file('xl/worksheets/sheet1.xml')!.async('string')).toMatch(/<drawing r:id="rIdGrafico1"\/>/);
    expect(await zip.file('[Content_Types].xml')!.async('string')).toContain('/xl/charts/chart1.xml');
  });

  it('oggi è provvisorio: si vede a parte e non entra nei totali, né nella pagina né in Excel', async () => {
    const vivo = confrontoSettimana(rotte, forecast, OGGI, { coperti, pagate, live: tante(OGGI, 'DER1', 7) });
    expect(oggiDi(vivo.oggi)).toEqual({ data: OGGI, rotte: { next: 7, same: 0, mfn: 0 }, forecast: { next: 8, same: 0, mfn: 0 } });
    expect(oggiDi(vivo.oggi, 'DLO2')).toBeNull();
    expect(oggiDi(s.oggi)).toBeNull();
    expect(vivo.totale.tutte).toEqual(s.totale.tutte);
    const wb = excelRotteForecast({ ...vivo, soglia: 10, scaricatoIl: '2026-12-08T10:00:00Z' });
    const recap = wb.getWorksheet('Recap')!; const righe: unknown[][] = [];
    recap.eachRow((r) => righe.push([r.getCell(1).value, r.getCell(14).value, r.getCell(18).value]));
    const iOggi = righe.findIndex((r) => String(r[2]).includes('(provvisorio)'));
    expect(righe[iOggi][1]).toBe(7); // numero scritto, non formula
    expect(righe[iOggi + 1][0]).toBe('Totale');
    expect((righe[iOggi + 1][1] as { result: number }).result).toBe(s.totale.tutte.rotte); // il totale non conta oggi
    const zip = await JSZip.loadAsync(await fileRotteForecast({ ...vivo, soglia: 10, scaricatoIl: '2026-12-08T10:00:00Z' }));
    expect(await zip.file('xl/charts/chart1.xml')!.async('string')).toContain('mar 08/12 (provvisorio)');
  });

  it("l'Excel ha il recap con gli stessi totali e una riga per giorno e DS", () => {
    const wb = excelRotteForecast({ ...s, soglia: 10, scaricatoIl: '2026-12-08T10:00:00Z' });
    expect(wb.worksheets.map((w) => w.name)).toEqual(['Recap', 'Station per station', 'Giorno per giorno']);
    const det = wb.getWorksheet('Giorno per giorno')!;
    expect(det.rowCount).toBe(1 + 3); // intestazione + DER1 domenica e lunedì + DLO2 domenica
    const valore = (c: unknown) => (c && typeof c === 'object' && 'result' in c ? (c as { result: unknown }).result : c);
    const recap = wb.getWorksheet('Recap')!;
    const totali: number[][] = [];
    recap.eachRow((r) => { if (r.getCell(1).value === 'Totale') totali.push([14, 15].map((k) => Number(valore(r.getCell(k).value)))); });
    // foglio per station: una tabella per DS, e il totale di ognuna è il totale della DS
    const perSt = wb.getWorksheet('Station per station')!, perDs: number[][] = [];
    perSt.eachRow((r) => { if (r.getCell(1).value === 'Totale') perDs.push([14, 15].map((k) => Number(valore(r.getCell(k).value)))); });
    expect(perDs).toEqual(s.stazioni.map((x) => [x.tutte.rotte, x.tutte.forecast]));
    const formula = (perSt.getRow(7).getCell(2).value as { formula: string }).formula;
    expect(formula).toContain('"DER1"');
    // due tabelle (per station e per giorno): tutte e due chiudono sul totale della settimana
    expect(totali).toEqual([[s.totale.tutte.rotte, s.totale.tutte.forecast], [s.totale.tutte.rotte, s.totale.tutte.forecast]]);
  });
});
