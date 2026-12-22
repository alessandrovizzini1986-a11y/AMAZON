import { describe, it, expect } from 'vitest';
import { categoriaClasse, categoriaServizio, confrontoSettimana, rottePerGiorno, type RigaForecast, type RigaRotta } from '@/lib/portale-sync/rotte-vs-forecast';

// Dati inventati. Settimana Amazon 2026-W50: domenica 06/12 - sabato 12/12. "Oggi" = martedì 08/12.
const OGGI = '2026-12-08';
const r = (data: string, stazione: string, tid: string, pacchi: number, tipo = 'Standard Parcel'): RigaRotta => ({ data, stazione, transporter_id: tid, tipo_servizio: tipo, pacchi_consegnati: pacchi });
const fc = (data: string, stazione: string, next: number, same = 0, mfn = 0): RigaForecast => ({ data, stazione, next, same, mfn });
const mappa = new Map([['Multi-Use', 'same'], ['MFN Pickup - Large Full Van', 'mfn'], ['Standard Parcel', 'next']] as const);

describe('tipi di rotta', () => {
  it('come il file forecast, poi il nome', () => {
    expect(categoriaClasse('SD_B')).toBe('same');
    expect(categoriaClasse('ND_SWA')).toBe('mfn');
    expect(categoriaClasse('ND_CARGOBIKE')).toBe('next');
    expect(categoriaServizio('Multi-Use', new Map(mappa))).toBe('same');
    expect(categoriaServizio('Sameday Parcel')).toBe('same');
    expect(categoriaServizio('MFN Pickup - Large Full Van')).toBe('mfn');
    expect(categoriaServizio('Nursery Route Level 2')).toBe('next');
  });
});

describe('rottePerGiorno: come le paga Amazon', () => {
  it('next: rotte con più di 10 pacchi, cargo bike 2 blocchi = 1 rotta; MFN: ogni rotta', () => {
    const m = rottePerGiorno([
      r(OGGI, 'DER1', 'A', 11), r(OGGI, 'DER1', 'B', 10), r(OGGI, 'DER1', 'C', 6), r(OGGI, 'DER1', 'C', 40), r(OGGI, 'DER1', '', 50),
      r(OGGI, 'DER1', 'K', 30, 'Cargo Electric Bicycle'), r(OGGI, 'DER1', 'K', 30, 'Cargo Electric Bicycle'), r(OGGI, 'DER1', 'K2', 30, 'Cargo Electric Bicycle'),
      r(OGGI, 'DER1', 'D', 0, 'MFN Pickup - Large Full Van'),
    ]);
    expect(m.get(`${OGGI}|DER1|next`)).toBe(3); // A, la seconda rotta di C (un driver su 2 rotte conta 2), cargo 3 blocchi = 1 rotta
    expect(m.get(`${OGGI}|DER1|mfn`)).toBe(1);
  });
  it('same day: mattino (ciclo A) più il maggiore dei cicli del pomeriggio', () => {
    const sd = (tid: string, ora: string, tipo = 'Sameday Parcel') => ({ ...r(OGGI, 'DLO2', tid, 5, tipo), partenza: `${OGGI}T${ora}:00:00.000Z` });
    const m = rottePerGiorno([sd('a1', '06'), sd('a2', '06'), sd('b1', '14', 'Multi-Use'), sd('b2', '14', 'Multi-Use'), sd('b3', '14', 'Multi-Use'), sd('c1', '18'), sd('c2', '18')], { mappa: new Map(mappa) });
    expect(m.get(`${OGGI}|DLO2|same`)).toBe(5); // 2 + max(3, 2)
  });
});

describe('confrontoSettimana: mele con mele', () => {
  const forecast = [
    fc('2026-12-06', 'DER1', 10), fc('2026-12-07', 'DER1', 20, 4, 2), fc('2026-12-08', 'DER1', 20), fc('2026-12-09', 'DER1', 30),
    fc('2026-12-07', 'DLO2', 15),
  ];
  const rotte = [
    ...Array.from({ length: 9 }, (_, i) => r('2026-12-06', 'DER1', `d${i}`, 50)),
    ...Array.from({ length: 22 }, (_, i) => r('2026-12-07', 'DER1', `d${i}`, 50)),
    r('2026-12-07', 'DER1', 's1', 30, 'Sameday Parcel'), r('2026-12-07', 'DER1', 'm1', 0, 'MFN Pickup - Large Full Van'),
  ];
  it('il forecast si prende solo dei giorni con le rotte scaricate, per ogni DS', () => {
    // DER1 ha domenica e lunedì; DLO2 lunedì non è scaricato: resta fuori (prima usciva -100%)
    const coperti = new Set(['2026-12-06|DER1', '2026-12-07|DER1']);
    const c = confrontoSettimana(rotte, forecast, OGGI, { coperti, mappa: new Map(mappa) });
    const der1 = c.stazioni.find((x) => x.stazione === 'DER1')!;
    expect(der1.giorni).toEqual(['2026-12-06', '2026-12-07']);
    expect(der1.next).toMatchObject({ rotte: 31, forecast: 30, differenza: 1, differenzaPct: 3.3 });
    expect(der1.same).toMatchObject({ rotte: 1, forecast: 4, differenza: -3 });
    expect(der1.mfn).toMatchObject({ rotte: 1, forecast: 2, differenza: -1, differenzaPct: -50 });
    expect(der1.tutte).toMatchObject({ rotte: 33, forecast: 36 });
    const dlo2 = c.stazioni.find((x) => x.stazione === 'DLO2')!;
    expect(dlo2.tutte.forecast).toBe(0);
    expect(dlo2.mancanti).toEqual(['2026-12-07']);
    expect(c.totale.tutte).toMatchObject({ rotte: 33, forecast: 36 }); // il forecast di DLO2 non entra
    expect(c.forecastSettimanaIntera).toBe(101);
    // la somma dei tipi torna con il totale (prova del 9)
    expect(c.totale.next.rotte + c.totale.same.rotte + c.totale.mfn.rotte).toBe(c.totale.tutte.rotte);
    expect(c.totale.next.forecast + c.totale.same.forecast + c.totale.mfn.forecast).toBe(c.totale.tutte.forecast);
  });
  it('cargo bike e Micro restano dentro le next, ma il giorno dice quanti sono: hanno una tariffa loro', () => {
    const IERI = '2026-12-07';
    const giro = [r(IERI, 'DLO4', 'a', 50), r(IERI, 'DLO4', 'b', 50), r(IERI, 'DLO4', 'm', 40, 'Micro Oversize Parcels - Standard Van'), r(IERI, 'DLO4', 'm2', 3, 'Micro Oversize Parcels - Standard Van'),
      r(IERI, 'DLO4', 'k', 30, 'Cargo Electric Bicycle'), r(IERI, 'DLO4', 'k', 30, 'Cargo Electric Bicycle'), r(IERI, 'DLO4', 'k2', 30, 'Cargo Electric Bicycle')];
    const dentro = new Map<string, { cargo: number; micro: number }>();
    expect(rottePerGiorno(giro, { dentro }).get(`${IERI}|DLO4|next`)).toBe(4); // 2 standard + 1 Micro + 3 blocchi di cargo = 1 rotta
    expect(dentro.get(`${IERI}|DLO4`)).toEqual({ cargo: 1, micro: 1 }); // il Micro quasi vuoto non è una rotta
    const c = confrontoSettimana(giro, [fc(IERI, 'DLO4', 5)], OGGI, { coperti: new Set([`${IERI}|DLO4`]) });
    expect(c.stazioni.find((x) => x.stazione === 'DLO4')!.dettaglio[0]).toMatchObject({ rotte: { next: 4 }, dentroNext: { cargo: 1, micro: 1 } });
    expect(c.totale.dettaglio[0].dentroNext).toEqual({ cargo: 1, micro: 1 });
    // dove c'è Harmony valgono i suoi
    const h = confrontoSettimana(giro, [fc(IERI, 'DLO4', 5)], OGGI, { coperti: new Set([`${IERI}|DLO4`]), pagate: new Map([[`${IERI}|DLO4`, { next: 9, same: 0, mfn: 0, cargo: 5, micro: 1 }]]) });
    expect(h.stazioni[0].dettaglio[0]).toMatchObject({ fonte: 'harmony', rotte: { next: 9 }, dentroNext: { cargo: 5, micro: 1 } });
  });
  it('oggi sta a parte, con le rotte in programma, e non entra nel totale', () => {
    const coperti = new Set(['2026-12-06|DER1', '2026-12-07|DER1']);
    const live = [r(OGGI, 'DER1', 'x', 3), r(OGGI, 'DER1', 'y', 0, 'Sameday Parcel')];
    const c = confrontoSettimana(rotte, forecast, OGGI, { coperti, live });
    expect(c.oggi?.perStazione.find((x) => x.stazione === 'DER1')).toMatchObject({ rotte: { next: 1, same: 1, mfn: 0 }, forecast: { next: 20, same: 0, mfn: 0 } });
    expect(c.totale.giorni).not.toContain(OGGI);
  });
  it('oggi conta anche una rotta in programma ancora senza autista, se non è ancora partita', () => {
    // il giro legge alle 10:24 di Roma (09:24 UTC): il secondo giro di partenze non ha ancora l'autista sul portale
    const letta = `${OGGI}T09:24:00.000Z`;
    const senza = (codice: string, partenza: string | null, rimanenti: number, tipo = 'Standard Parcel'): RigaRotta => ({ data: OGGI, stazione: 'DER1', transporter_id: '', tipo_servizio: tipo, pacchi_consegnati: 0, pacchi_rimanenti: rimanenti, partenza, letta });
    const live = [
      { ...r(OGGI, 'DER1', 'x', 3), letta }, // con l'autista: conta come prima
      senza('A12', `${OGGI}T10:59:00.000Z`, 251), // parte dopo: conta
      senza('A13', `${OGGI}T11:19:00.000Z`, 209), // parte dopo: conta
      senza('A01', `${OGGI}T07:30:00.000Z`, 180), // doveva partire prima del giro e non ha l'autista: non è uscita
      senza('A14', `${OGGI}T10:59:00.000Z`, 4), // quasi vuota: non è una rotta
      senza('A15', null, 200), // senza orario: non si sa
      senza('M1', `${OGGI}T13:00:00.000Z`, 0, 'MFN Pickup - Large Full Van'), // un ritiro in programma non ha pacchi: conta
    ];
    const c = confrontoSettimana(rotte, forecast, OGGI, { coperti: new Set(['2026-12-06|DER1', '2026-12-07|DER1']), live, mappa: new Map(mappa) });
    const der1 = c.oggi!.perStazione.find((x) => x.stazione === 'DER1')!;
    expect(der1.rotte).toEqual({ next: 3, same: 0, mfn: 1 });
    expect(der1.daAssegnare).toBe(3);
    // i giorni chiusi non cambiano: lì una rotta senza autista non conta mai
    expect(rottePerGiorno(live.map((x) => ({ ...x, pacchi_consegnati: 100 }))).get(`${OGGI}|DER1|next`)).toBe(1);
  });
  it('dove c\'è Harmony valgono le rotte pagate; negli altri giorni quelle eseguite del giro; e lo dice', () => {
    const coperti = new Set(['2026-12-06|DER1', '2026-12-07|DER1']);
    // Harmony ha solo domenica: Amazon paga 8 rotte next, il giro ne ha viste 9
    const pagate = new Map([['2026-12-06|DER1', { next: 8, same: 0, mfn: 0 }], ['2026-12-07|DLO2', { next: 14, same: 0, mfn: 0 }]]);
    const c = confrontoSettimana(rotte, forecast, OGGI, { coperti, mappa: new Map(mappa), pagate });
    const der1 = c.stazioni.find((x) => x.stazione === 'DER1')!;
    expect(der1.giorniHarmony).toEqual(['2026-12-06']);
    expect(der1.next.rotte).toBe(8 + 22); // domenica da Harmony, lunedì dal giro
    expect(der1).toMatchObject({ pagateHarmony: 8, eseguiteGiro: 9 });
    // DLO2 lunedì: il giro non l'ha scaricato, ma Harmony sì: entra nel confronto, senza il numero del giro
    const dlo2 = c.stazioni.find((x) => x.stazione === 'DLO2')!;
    expect(dlo2).toMatchObject({ giorni: ['2026-12-07'], mancanti: [], giorniHarmony: ['2026-12-07'], eseguiteGiro: null, pagateHarmony: 14 });
    expect(dlo2.tutte).toMatchObject({ rotte: 14, forecast: 15 });
    expect(c.totale).toMatchObject({ giorniHarmony: ['2026-12-06', '2026-12-07'], pagateHarmony: 22, eseguiteGiro: null });
  });
  it('senza Harmony non cambia niente', () => {
    const c = confrontoSettimana(rotte, forecast, OGGI, { coperti: new Set(['2026-12-06|DER1']), mappa: new Map(mappa) });
    expect(c.totale).toMatchObject({ giorniHarmony: [], pagateHarmony: 0, eseguiteGiro: null });
    expect(c.totale.tutte.rotte).toBe(9);
  });
  it('il lunedì mattina, con le rotte solo di domenica, confronta solo domenica', () => {
    const c = confrontoSettimana(rotte.filter((x) => x.data === '2026-12-06'), forecast, '2026-12-07', { coperti: new Set(['2026-12-06|DER1']) });
    expect(c.totale.giorni).toEqual(['2026-12-06']);
    expect(c.totale.tutte).toMatchObject({ rotte: 9, forecast: 10, differenzaPct: -10 });
  });
});

// Titolare 21/12/2026: una rotta con un tipo che il sito non riconosce non va in nessuno dei tre tipi (il connettore la dà come «altro»).
describe('tipi di servizio riconosciuti', () => {
  it('riconosce i tipi del forecast, same day, MFN e le next delle fatture; non il tipo vuoto o uno mai visto', async () => {
    const { tipoRiconosciuto, rottePerGiorno } = await import('@/lib/portale-sync/rotte-vs-forecast');
    for (const tipo of ['Standard Parcel', 'Nursery Route Level 4', 'ORDT Parcel', 'Cargo Electric Bicycle', 'Standard Parcel - Large Van', 'Sameday Parcel', 'Multi-Use', 'MFN Pickup - Large Full Van']) expect(tipoRiconosciuto(tipo)).toBe(true);
    for (const tipo of ['', '  ', 'Qualcosa di nuovo']) expect(tipoRiconosciuto(tipo)).toBe(false);
    expect(tipoRiconosciuto('Qualcosa di nuovo', new Map([['Qualcosa di nuovo', 'next']]))).toBe(true); // è nel file del forecast
    const ignote = new Map<string, number>();
    const riga = (tipo: string, pacchi: number) => ({ data: '2026-12-07', stazione: 'DER1', transporter_id: 'T', tipo_servizio: tipo, pacchi_consegnati: pacchi });
    const m = rottePerGiorno([riga('Standard Parcel', 50), riga('', 50), riga('', 3), riga('Qualcosa di nuovo', 20)], { ignote });
    expect(m.get('2026-12-07|DER1|next')).toBe(3); // il conto di prima non cambia: le senza tipo con i pacchi restano tra le next
    expect(ignote.get('2026-12-07|DER1')).toBe(2); // e si sa quante sono (quella con 3 pacchi non è contata, quindi nemmeno qui)
    expect([...m.keys()].every((k) => /\|(next|same|mfn)$/.test(k))).toBe(true); // nessuna chiave nuova nella mappa delle rotte
  });
});
