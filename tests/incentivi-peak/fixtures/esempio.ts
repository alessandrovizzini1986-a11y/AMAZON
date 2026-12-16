import fs from 'node:fs';
import { FatturaIncentivo, InputExcel, PEAK_2026, RotteGiorno, stressTest, unisciFonti } from '@/lib/incentivi-peak';

// Input di esempio dai dati reali (fatture wk41-44 + forecast PROF_42): usato dai test e da scripts/genera-esempio.ts
const leggi = (f: string) => JSON.parse(fs.readFileSync(new URL(`./${f}`, import.meta.url), 'utf8'));
const fatt: RotteGiorno[] = leggi('rotte_giornaliere_wk41-44.json').righe.map((r: any) => ({ ...r, fonte: 'fattura' }));
const fc: RotteGiorno[] = leggi('forecast_esempio_PROF42.json').righe.map((r: any) => ({ ...r, fonte: 'forecast' }));
const fatture: FatturaIncentivo[] = leggi('fatture_incentivo_wk41-43.json').fatture;
export const inputEsempio = (): InputExcel => {
  const rotte = unisciFonti(fatt, fc, '2026-10-31');
  return {
    parametri: PEAK_2026, rotte, fatture, oggi: '2026-11-09', generatoIl: '09/11/2026 10:00',
    stress: stressTest(rotte, PEAK_2026),
    datiMancanti: ['Capacity Reliability giornaliera per DS (portale > Capacity Reliability Summary): assunta 100%', 'Date di emissione delle fatture incentivo 0002574-0002641 (elenco_portale.csv)'],
    tracciabilita: [{ dato: 'Rotte wk41-44', fonte: 'fatt_2026 fino al 31/10', trasformazione: 'servizi idonei per DS/linea/giorno', puntoDebole: 'settimanali wk43 poi riemesse' }],
  };
};

