import { describe, it, expect } from 'vitest';
import { confrontoSettimana, type RigaForecast, type RigaRotta } from '@/lib/portale-sync/rotte-vs-forecast';
import { rotteWidget } from '@/lib/portale-sync/rotte-widget';

// Dati inventati. Settimana Amazon 2026-W50: domenica 06/12 - sabato 12/12. "Oggi" = martedì 08/12.
const OGGI = '2026-12-08', IERI = '2026-12-07';
const r = (data: string, stazione: string, tid: string, pacchi = 50): RigaRotta => ({ data, stazione, transporter_id: tid, tipo_servizio: 'Standard Parcel', pacchi_consegnati: pacchi });
const fc = (data: string, stazione: string, next: number): RigaForecast => ({ data, stazione, next, same: 0, mfn: 0 });
const tante = (data: string, s: string, n: number, pacchi = 50) => Array.from({ length: n }, (_, i) => r(data, s, `T${i}`, pacchi));
const DS = ['DER1', 'DLO2', 'DLZ2', 'DVN1'];
/** I campi che c'erano prima dei tipi (21/12/2026): il widget li legge, non devono cambiare. */
const senzaTipi = <T extends { tipi: unknown }>(x: T) => { const { tipi: _tipi, ...resto } = x; return resto; };

describe('rotte contro forecast per il connettore', () => {
  const settimana = confrontoSettimana([...tante(IERI, 'DER1', 9), ...tante(IERI, 'DLO2', 22)], [fc(IERI, 'DER1', 10), fc(IERI, 'DLO2', 20), fc(IERI, 'DVN1', 5), fc(OGGI, 'DER1', 8), fc(OGGI, 'DLO2', 20), fc(OGGI, 'DVN1', 4)], OGGI,
    { coperti: new Set([`${IERI}|DER1`, `${IERI}|DLO2`]), live: [...tante(OGGI, 'DER1', 10, 0), ...tante(OGGI, 'DVN1', 3, 0)] });
  const registroOggi = [{ stazione: 'DER1', esito: 'ok' }, { stazione: 'DLZ3', esito: 'vuoto' }, { stazione: 'DVN1', esito: 'ok' }, { stazione: 'DVN6', esito: 'errore' }];
  const x = rotteWidget({ settimana, registroOggi, ds: DS, alle: `${OGGI}T13:05:00.000Z`, ieri: IERI });

  it('settimana: numero e % per DS, solo giorni scaricati; una DS senza giorni resta senza numero', () => {
    expect(x.settimana.finoAl).toBe(IERI);
    expect(senzaTipi(x.settimana.ds[0])).toEqual({ ds: 'DER1', rotte: 9, forecast: 10, differenza: -1, differenzaPct: -10, lateCancel: null, giorni: 1, giorniMancanti: 0 });
    expect(x.settimana.ds[1]).toMatchObject({ rotte: 22, differenza: 2, differenzaPct: 10 });
    expect(x.settimana.ds[3]).toMatchObject({ rotte: null, differenza: null, differenzaPct: null, giorni: 0, giorniMancanti: 1 });
    expect(senzaTipi(x.settimana.totale)).toEqual({ rotte: 31, forecast: 30, differenza: 1, differenzaPct: 3.3, lateCancel: null });
  });
  it('oggi: DS non letta o con una sua station in errore senza numero; il totale conta solo le DS lette', () => {
    expect(x.oggi?.ds.map((d) => d.rotte)).toEqual([10, null, 0, null]);
    expect(x.oggi?.ds[0]).toMatchObject({ forecast: 8, differenza: 2, differenzaPct: 25 });
    expect(senzaTipi(x.oggi!.totale)).toEqual({ rotte: 10, forecast: 8, differenza: 2, differenzaPct: 25, lateCancel: null });
  });
  it('late cancel: il numero solo dove Harmony lo ha scaricato, null altrove, mai zero al suo posto', () => {
    const y = rotteWidget({ settimana, registroOggi, ds: DS, alle: null, ieri: IERI, lateCancel: new Map([[`${IERI}|DER1`, 3], [`${OGGI}|DER1`, 0]]) });
    expect(y.settimana.ds.map((d) => d.lateCancel)).toEqual([3, null, null, null]); // DLO2 ha il giorno ma non il dato
    expect(y.settimana.totale.lateCancel).toBeNull(); // manca DLO2: il totale non si dà monco
    expect(y.oggi?.ds.map((d) => d.lateCancel)).toEqual([0, null, null, null]); // DER1: zero vero, scaricato
    expect(y.oggi?.totale.lateCancel).toBeNull(); // DVN1 è letta ma senza il dato
    const z = rotteWidget({ settimana, registroOggi, ds: DS, alle: null, ieri: IERI, lateCancel: new Map([[`${IERI}|DER1`, 3], [`${IERI}|DLO2`, 4]]) });
    expect(z.settimana.totale.lateCancel).toBe(7);
    // ieri: il dato più fresco; il totale solo se tutte le station lo hanno
    expect(y.ieri).toEqual({ data: IERI, totale: { lateCancel: null }, ds: [{ ds: 'DER1', lateCancel: 3 }, { ds: 'DLO2', lateCancel: null }, { ds: 'DLZ2', lateCancel: null }, { ds: 'DVN1', lateCancel: null }] });
    const tutte = rotteWidget({ settimana, registroOggi, ds: DS, alle: null, ieri: IERI, lateCancel: new Map(DS.map((d, i) => [`${IERI}|${d}`, i] as const)) });
    expect(tutte.ieri.totale.lateCancel).toBe(6);
    expect(JSON.stringify(y)).not.toContain('abort'); // tolto dal titolare il 17/12/2026: era lo stesso dato del late cancel
  });
  it('giro di oggi non fatto, o settimana appena cominciata: manca, non zero', () => {
    const y = rotteWidget({ settimana: confrontoSettimana([], [fc(OGGI, 'DER1', 8)], OGGI, { coperti: new Set() }), registroOggi: [], ds: DS, alle: null, ieri: IERI });
    expect(y.oggi).toBe(null);
    expect(senzaTipi(y.settimana.totale)).toEqual({ rotte: null, forecast: null, differenza: null, differenzaPct: null, lateCancel: null });
    expect(y.settimana.totale.tipi.next.rotte).toBeNull();
    expect(y.settimana.finoAl).toBe(null);
  });
  it('fuori escono solo DS, date e numeri', () => {
    expect(JSON.stringify(x)).not.toContain('T0');
    // lateCancel e il blocco «ieri» li ha decisi il titolare il 17/12/2026, `tipi` il 21/12/2026: un campo nuovo va deciso da lui
    expect(Object.keys(x.oggi!.ds[0]).sort()).toEqual(['differenza', 'differenzaPct', 'ds', 'forecast', 'lateCancel', 'rotte', 'tipi']);
    // le soglie del semaforo le ha decise il titolare il 17/12/2026: solo percentuali e quanti giorni di storico
    expect(Object.keys(x).sort()).toEqual(['ieri', 'oggi', 'settimana', 'soglie']);
    expect(x.soglie).toBeNull(); // non calcolate: null, mai soglie inventate
    const s = { giallo: -4, rosso: -8, campione: 200 }, soglie = { dal: '2026-01-04', al: IERI, giorno: { totale: s, ds: DS.map((d) => ({ ds: d, ...s })) }, settimana: { giorni: 2, totale: s, ds: DS.map((d) => ({ ds: d, ...s })) } };
    expect(rotteWidget({ settimana, registroOggi, ds: DS, alle: null, ieri: IERI, soglie }).soglie).toEqual(soglie);
    expect(Object.keys(x.ieri.ds[0]).sort()).toEqual(['ds', 'lateCancel']);
  });
});

// Titolare 21/12/2026: le rotte divise per tipo di servizio, solo aggiunte. Dati inventati.
describe('connettore: rotte divise per tipo', () => {
  const t = (data: string, stazione: string, tid: string, tipo: string, pacchi = 50, partenza: string | null = null): RigaRotta => ({ data, stazione, transporter_id: tid, tipo_servizio: tipo, pacchi_consegnati: pacchi, partenza });
  const n = (data: string, s: string, tipo: string, quante: number, pacchi = 50, partenza: string | null = null) => Array.from({ length: quante }, (_, i) => t(data, s, `${tipo}${i}`, tipo, pacchi, partenza));
  const f3 = (data: string, stazione: string, next: number, same: number, mfn: number): RigaForecast => ({ data, stazione, next, same, mfn });
  // ieri DER1: 8 next, 2 senza tipo, 3 SWA, 4 same del mattino; DLO2: Harmony (pagate) 20 next, 5 same, 1 swa
  const rotte = [...n(IERI, 'DER1', 'Standard Parcel', 8), ...n(IERI, 'DER1', '', 2), ...n(IERI, 'DER1', 'MFN Pickup - Large Full Van', 3, 0), ...n(IERI, 'DER1', 'Sameday Parcel', 4, 30, `${IERI}T07:00:00.000Z`)];
  const live = [...n(OGGI, 'DER1', 'Standard Parcel', 6, 0), ...n(OGGI, 'DER1', '', 1, 0), ...n(OGGI, 'DER1', 'MFN Pickup - Large Full Van', 2, 0), ...n(OGGI, 'DLO2', 'Nursery Route Level 4', 5, 0), ...n(OGGI, 'DLO2', 'Multi-Use', 3, 0, `${OGGI}T15:00:00.000Z`)];
  const settimana = confrontoSettimana(rotte, [f3(IERI, 'DER1', 10, 4, 2), f3(IERI, 'DLO2', 22, 6, 0), f3(OGGI, 'DER1', 7, 0, 2), f3(OGGI, 'DLO2', 6, 3, 0)], OGGI,
    { coperti: new Set([`${IERI}|DER1`]), live, pagate: new Map([[`${IERI}|DLO2`, { next: 20, same: 5, mfn: 1 }]]) });
  const registroOggi = [{ stazione: 'DER1', esito: 'ok' }, { stazione: 'DLO2', esito: 'ok' }];
  const DUE = ['DER1', 'DLO2', 'DLZ2'];
  const x = rotteWidget({ settimana, registroOggi, ds: DUE, alle: null, ieri: IERI, lateCancel: new Map([[`${IERI}|DER1`, 3], [`${IERI}|DLO2`, 4]]), lateCancelTipi: new Map([[`${IERI}|DER1`, { next: 2, same: 0, swa: 1 }]]) });
  const somma = (r: { tipi: { next: { rotte: number | null }; same: { rotte: number | null }; swa: { rotte: number | null }; cargo: { rotte: number | null }; altro: number | null } }) => (r.tipi.next.rotte ?? 0) + (r.tipi.same.rotte ?? 0) + (r.tipi.swa.rotte ?? 0) + (r.tipi.cargo.rotte ?? 0) + (r.tipi.altro ?? 0);
  const ZERO = { rotte: 0, forecast: 0, differenza: 0, differenzaPct: null };

  it('settimana: next, same e swa, con le rotte senza tipo in «altro»; la differenza delle next è sul forecast delle sole next', () => {
    const der1 = x.settimana.ds[0];
    expect(der1.rotte).toBe(17); // il totale non cambia: 10 contate tra le next (8 + 2 senza tipo) + 4 same + 3 swa
    expect(der1.tipi).toEqual({ next: { rotte: 8, forecast: 10, differenza: -2, differenzaPct: -20, lateCancel: 2 }, same: { rotte: 4, lateCancel: 0 }, swa: { rotte: 3, lateCancel: 1 }, cargo: ZERO, altro: 2 });
    const dlo2 = x.settimana.ds[1];
    expect(dlo2.tipi).toEqual({ next: { rotte: 20, forecast: 22, differenza: -2, differenzaPct: -9.1, lateCancel: null }, same: { rotte: 5, lateCancel: null }, swa: { rotte: 1, lateCancel: null }, cargo: ZERO, altro: 0 }); // Harmony: tipi tutti riconosciuti; annullate per tipo non ancora salvate
    expect(x.settimana.totale.tipi.next).toEqual({ rotte: 28, forecast: 32, differenza: -4, differenzaPct: -12.5, lateCancel: null }); // manca DLO2: il totale per tipo non si dà monco
    expect(x.settimana.totale.lateCancel).toBe(7); // il totale di prima resta
  });
  it('controllo: next + same + swa + cargo + altro = rotte, per ogni station e nel totale, settimana e oggi', () => {
    for (const r of [...x.settimana.ds.filter((d) => d.rotte !== null), x.settimana.totale, ...x.oggi!.ds.filter((d) => d.rotte !== null), x.oggi!.totale]) expect(somma(r)).toBe(r.rotte);
    expect(x.oggi!.ds[0].tipi).toMatchObject({ next: { rotte: 6, forecast: 7, differenza: -1 }, swa: { rotte: 2 }, altro: 1 });
    expect(x.oggi!.ds[1].tipi).toMatchObject({ next: { rotte: 5, forecast: 6 }, same: { rotte: 3 }, swa: { rotte: 0 }, altro: 0 }); // «Nursery» è una next: le fatture la conoscono
    expect(x.oggi!.totale.tipi).toMatchObject({ next: { rotte: 11, forecast: 13, differenza: -2, differenzaPct: -15.4 }, same: { rotte: 3 }, swa: { rotte: 2 }, altro: 1 });
  });
  it('la micro cargo (cargo bike più Micro Oversize: a DLO4 sono la stessa cosa) sta fuori dalle next: ha la sua tariffa (titolare 22/12/2026)', () => {
    // DLO4 ieri: 50 next a blocco pieno, 10 blocchi di cargo bike (5 rotte) e 1 Micro; Amazon prevedeva 52 next e 7 di cargo. Oggi: 40, 4 blocchi, 1 Micro
    const std = (data: string, n: number, tipo = 'Standard Parcel') => Array.from({ length: n }, (_, i): RigaRotta => ({ data, stazione: 'DLO4', transporter_id: `${tipo}${i}`, tipo_servizio: tipo, pacchi_consegnati: 50 }));
    const giro = [...std(IERI, 50), ...std(IERI, 10, 'Cargo Electric Bicycle'), ...std(IERI, 1, 'Micro Oversize Parcels - Standard Van')];
    const live = [...std(OGGI, 40), ...std(OGGI, 4, 'Cargo Electric Bicycle'), ...std(OGGI, 1, 'Micro Oversize Parcels - Standard Van')];
    const fcst: RigaForecast[] = [{ data: IERI, stazione: 'DLO4', next: 59, same: 0, mfn: 0, cargo: 7 }, { data: OGGI, stazione: 'DLO4', next: 47, same: 0, mfn: 0, cargo: 5 }];
    const w = rotteWidget({ settimana: confrontoSettimana(giro, fcst, OGGI, { coperti: new Set([`${IERI}|DLO4`]), live }), registroOggi: [{ stazione: 'DLO4', esito: 'ok' }], ds: ['DLO4'], alle: null, ieri: IERI });
    const sett = w.settimana.ds[0], oggi = w.oggi!.ds[0];
    expect(sett.rotte).toBe(56); // il totale è quello di prima
    expect(sett.tipi).toMatchObject({ next: { rotte: 50, forecast: 52, differenza: -2 }, cargo: { rotte: 6, forecast: 7, differenza: -1 }, altro: 0 }); // 5 di cargo bike + 1 Micro
    expect(oggi.tipi).toMatchObject({ next: { rotte: 40, forecast: 42 }, cargo: { rotte: 3, forecast: 5 } });
    for (const r of [sett, w.settimana.totale, oggi, w.oggi!.totale]) expect(somma(r)).toBe(r.rotte);
    expect(w.settimana.totale.tipi.cargo).toEqual({ rotte: 6, forecast: 7, differenza: -1, differenzaPct: -14.3 });
  });
  it('una station senza dati ha i tipi a null, mai a zero', () => {
    expect(x.settimana.ds[2].tipi).toEqual({ next: { rotte: null, forecast: null, differenza: null, differenzaPct: null, lateCancel: null }, same: { rotte: null, lateCancel: null }, swa: { rotte: null, lateCancel: null }, cargo: { rotte: null, forecast: null, differenza: null, differenzaPct: null }, altro: null });
    expect(x.oggi!.ds[2].tipi.altro).toBeNull();
  });
  it('le annullate per tipo: il totale solo se tutte le station confrontate le hanno divise', () => {
    const y = rotteWidget({ settimana, registroOggi, ds: DUE, alle: null, ieri: IERI, lateCancelTipi: new Map([[`${IERI}|DER1`, { next: 2, same: 0, swa: 1 }], [`${IERI}|DLO2`, { next: 1, same: 3, swa: 0 }]]) });
    expect([y.settimana.totale.tipi.next.lateCancel, y.settimana.totale.tipi.same.lateCancel, y.settimana.totale.tipi.swa.lateCancel]).toEqual([3, 3, 1]);
    expect(y.oggi!.totale.tipi.next.lateCancel).toBeNull(); // per oggi il dato non c'è
  });
  it('i campi di prima ci sono tutti e fuori escono ancora solo DS, date e numeri', () => {
    expect(Object.keys(x.settimana.ds[0]).sort()).toEqual(['differenza', 'differenzaPct', 'ds', 'forecast', 'giorni', 'giorniMancanti', 'lateCancel', 'rotte', 'tipi']);
    expect(Object.keys(x.oggi!.totale).sort()).toEqual(['differenza', 'differenzaPct', 'forecast', 'lateCancel', 'rotte', 'tipi']);
    expect(Object.keys(x.settimana.ds[0].tipi).sort()).toEqual(['altro', 'cargo', 'next', 'same', 'swa']);
  });
});
