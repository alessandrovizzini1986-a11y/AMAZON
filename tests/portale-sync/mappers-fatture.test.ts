import { describe, it, expect } from 'vitest';
import { mappa, mappaRotte } from '@/lib/portale-sync/mappers';
import { fattureDaScaricare } from '@/lib/portale-sync/fatture';

describe('mappers', () => {
  it('getData con righe stringa JSON', () => {
    const body = { tableData: { dsp_daily_supplemental_quality: { rows: [JSON.stringify({ data_date: '2026-12-10T00:00:00', dispatched: '1200', delivered: 1180, dnr: 2 })] } } };
    const r = mappa('stazione_giorno', 'DER1', body, 'dsp_daily_supplemental_quality');
    expect(r[0]).toMatchObject({ data: '2026-12-10', stazione: 'DER1', spediti: 1200, consegnati: 1180, dnr: 2, rts: 0 });
  });
  it('rotte', () => {
    const r = mappaRotte('DLO2', { rmsRouteSummaries: [{ routeCode: 'CX12', serviceTypeName: 'Standard Parcel', routeDuration: 30000, transporters: [{ transporterId: 'A1', blockDurationInMinutes: 528 }], routeDeliveryProgress: { totalStops: 140, routePackageSummary: { DELIVERED: 210, RETURNED: 3 } } }] });
    expect(r[0]).toMatchObject({ route_code: 'CX12', transporter_id: 'A1', stop_totali: 140, pacchi_consegnati: 210, pacchi_resi: 3, durata_blocco_min: 528 });
  });
});

describe('fattureDaScaricare', () => {
  const f = (numero: string, importo: number, stato: any = 'COMPLETATA') => ({ numero, ds: 'DER1', data: '2026-12-01', importo, stato, draftInvoiceNumber: numero });
  it('nuove, riemesse, in revisione', () => {
    const r = fattureDaScaricare([f('2590', 142394), f('2700', 1000), f('2701', 5, 'IN REVISIONE'), f('2611', 50)], { '2590': 134938, '2611': 50 });
    expect(r.scarica.map(x => [x.numero, x.motivo])).toEqual([['2590', 'riemessa'], ['2700', 'nuova']]);
    expect(r.inRevisione.map(x => x.numero)).toEqual(['2701']);
  });
});

import { statoFattura, elencoDaRighe } from '@/lib/portale-sync/fatture';

describe('fatture dal portale (regole del preferito v3)', () => {
  it('stato', () => {
    expect(statoFattura('PENDING_AMZL_ACTION', 'EMPTY')).toBe('IN REVISIONE');
    expect(statoFattura('APPROVED', 'PAID_V2', 'FINANCE_TIER_TWO')).toBe('IN REVISIONE');
    expect(statoFattura('PENDING_DSP_ACTION', 'EMPTY')).toBe('DA ACCETTARE');
    expect(statoFattura('APPROVED', 'READY_FOR_PAYMENT_V2')).toBe('PRONTA PER IL PAGAMENTO');
    expect(statoFattura('APPROVED', 'PAID_V2')).toBe('COMPLETATA');
  });
  it('elenco: scarta numeri non validi, una riga per numero, in revisione esclusa dal download', () => {
    const el = elencoDaRighe([
      { approvalStatus: 'APPROVED', status: 'PAID_V2', rows: [{ amzlUniqueId: 'INV-IT3JDBF-0002590', serviceArea: 'DER2', draftInvoiceNumber: 'd1', totalAmount: '142394' }, { amzlUniqueId: 'CN-123' }] },
      { approvalStatus: 'PENDING_AMZL_ACTION', status: 'EMPTY', rows: [{ amzlUniqueId: 'INV-IT3JDBF-0002613', serviceArea: 'DER1', draftInvoiceNumber: 'd2' }] },
    ]);
    expect(el.map(x => [x.numero, x.stato, x.importo])).toEqual([['INV-IT3JDBF-0002590', 'COMPLETATA', 142394], ['INV-IT3JDBF-0002613', 'IN REVISIONE', null]]);
    const r = fattureDaScaricare(el, { 'INV-IT3JDBF-0002590': 134938 });
    expect(r.scarica.map(x => x.motivo)).toEqual(['riemessa']);
    expect(r.inRevisione.length).toBe(1);
  });
});
