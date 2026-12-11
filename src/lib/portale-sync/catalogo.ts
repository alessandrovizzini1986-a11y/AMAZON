// Catalogo delle fonti del portale logistics.amazon.it che l'agente sincronizza.
// Fonte dei dati: inventario del portale del 9/12/2026 + thread scorecard dell'11/12/2026.
// Campi "daVerificare: true" = parametri non ancora catturati: vanno confermati nella Fase 0 (docs/FASE0_PROVE.md).

export type Granularita = 'giorno' | 'settimana';

export interface Fonte {
  id: string;
  descrizione: string;
  granularita: Granularita;
  /** Quanti giorni (granularita giorno) o settimane Amazon (granularita settimana) al massimo per chiamata. */
  maxPerChiamata: number;
  /** Quanto indietro il portale conserva il dato (giorni o settimane). null = storico lungo. */
  ritenzione: number | null;
  /** Primo periodo da cui ha senso recuperare lo storico (YYYY-MM-DD). */
  inizioStorico: string;
  /** Quanti periodi recenti rileggere a ogni giro perche' Amazon li corregge nei giorni successivi. */
  rilettura: number;
  /** Priorita' quando il budget di chiamate non basta (1 = prima). */
  priorita: number;
  endpoint: string;
  /** Parametri: {stazione} {serviceAreaId} {da} {a} {dsp} vengono sostituiti dall'agente. */
  parametri: Record<string, string>;
  /** Una chiamata per stazione (true) o una sola per tutto il DSP (false). */
  perStazione: boolean;
  daVerificare?: boolean;
  /** Il sito usa questi dati per: (orientativo, l'integrazione la decide Claude Code). */
  usi: string[];
}

const GETDATA = '/performance/api/v1/getData';

export const FONTI: Fonte[] = [
  {
    id: 'stazione_giorno', descrizione: 'Pacchi spediti/consegnati, DNR, RTS, rotte per stazione e giorno',
    granularita: 'giorno', maxPerChiamata: 7, ritenzione: null, inizioStorico: '2026-01-01', rilettura: 7, priorita: 3,
    endpoint: GETDATA, parametri: { dataSetId: 'dsp_daily_supplemental_quality', dsp: '{dsp}', timeFrame: 'Daily', from: '{da}', to: '{a}', station: '{stazione}' },
    perStazione: true, usi: ['costo per pacco', 'dashboard', 'controllo fatture'],
  },
  {
    id: 'driver_giorno', descrizione: 'Pacchi, DNR, RTS, POD per driver e giorno (presenze effettive)',
    granularita: 'giorno', maxPerChiamata: 7, ritenzione: 365, inizioStorico: '2026-01-01', rilettura: 7, priorita: 2,
    endpoint: GETDATA, parametri: { dataSetId: 'da_dsp_station_daily_supplemental_quality', dsp: '{dsp}', timeFrame: 'Daily', from: '{da}', to: '{a}', station: '{stazione}' },
    perStazione: true, usi: ['presenze', 'scheda driver', 'payroll/incentivi', 'costo per pacco per driver'],
  },
  {
    id: 'stazione_settimana', descrizione: 'Stessi dati di stazione_giorno, per settimana Amazon',
    granularita: 'settimana', maxPerChiamata: 4, ritenzione: null, inizioStorico: '2024-01-01', rilettura: 2, priorita: 4,
    endpoint: GETDATA, parametri: { dataSetId: 'dsp_weekly_supplemental_quality', dsp: '{dsp}', timeFrame: 'Weekly', from: '{da}', to: '{a}', station: '{stazione}' },
    perStazione: true, usi: ['quadratura con fatture (WEEK)', 'trend'],
  },
  {
    id: 'driver_settimana', descrizione: 'Dati per driver per settimana Amazon',
    granularita: 'settimana', maxPerChiamata: 1, ritenzione: 53, inizioStorico: '2025-12-07', rilettura: 1, priorita: 2,
    endpoint: GETDATA, parametri: { dataSetId: 'da_dsp_station_weekly_supplemental_quality', dsp: '{dsp}', timeFrame: 'Weekly', from: '{da}', to: '{a}', station: '{stazione}' },
    perStazione: true, usi: ['scheda driver', 'incentivi'],
  },
  {
    id: 'qualita_stazione_settimana', descrizione: 'Scorecard da API: score, tier, metriche (DCR, DSC, POD, CC, CDF...)',
    granularita: 'settimana', maxPerChiamata: 4, ritenzione: 53, inizioStorico: '2025-12-07', rilettura: 2, priorita: 2,
    endpoint: GETDATA, parametri: { dataSetId: 'dsp_station_weekly_quality', dsp: '{dsp}', timeFrame: 'Weekly', from: '{da}', to: '{a}', station: '{stazione}' },
    perStazione: true, usi: ['scorecard', 'incentivi', 'avvisi qualita'],
  },
  {
    id: 'qualita_driver_settimana', descrizione: 'Metriche scorecard per driver',
    granularita: 'settimana', maxPerChiamata: 1, ritenzione: 53, inizioStorico: '2025-12-07', rilettura: 1, priorita: 2,
    endpoint: GETDATA, parametri: { dataSetId: 'da_dsp_station_weekly_quality', dsp: '{dsp}', timeFrame: 'Weekly', from: '{da}', to: '{a}', station: '{stazione}' },
    perStazione: true, usi: ['scheda driver', 'coaching', 'incentivi driver'],
  },
  {
    id: 'sicurezza_stazione_settimana', descrizione: 'Safety: VSA, DVIC, ecc.',
    granularita: 'settimana', maxPerChiamata: 4, ritenzione: 53, inizioStorico: '2025-12-07', rilettura: 2, priorita: 3,
    endpoint: GETDATA, parametri: { dataSetId: 'dsp_station_weekly_safety', dsp: '{dsp}', timeFrame: 'Weekly', from: '{da}', to: '{a}', station: '{stazione}' },
    perStazione: true, usi: ['scorecard', 'flotta'],
  },
  {
    id: 'scorecard_pdf', descrizione: 'PDF scorecard settimanale: si legge in memoria, si estraggono rank, BOC/CAS, soglie SLS, metriche; il PDF si butta',
    granularita: 'settimana', maxPerChiamata: 1, ritenzione: null, inizioStorico: '2024-01-01', rilettura: 1, priorita: 3,
    endpoint: GETDATA, parametri: { dataSetId: 'dsp_station_weekly_supp_reports', dsp: '{dsp}', timeFrame: 'Weekly', from: '{da}', to: '{a}', station: '{stazione}' },
    perStazione: true, usi: ['scorecard storico lungo', 'avvisi BOC', 'rank DSP in stazione'],
  },
  {
    id: 'rotte_giorno', descrizione: 'Rotte per driver e giorno (Cortex): stop, pacchi, durata, orari partenza, VIN',
    granularita: 'giorno', maxPerChiamata: 1, ritenzione: 92, inizioStorico: '2026-01-01', rilettura: 2, priorita: 1,
    endpoint: '/operations/execution/api/route-summaries',
    parametri: { historicalDay: '{storico}', localDate: '{da}', serviceAreaId: '{serviceAreaId}', statsFromSummaries: 'true' },
    perStazione: true, usi: ['presenze (orari, durata blocco)', 'tracking rotte', 'mezzi (VIN)', 'costo per rotta'],
  },
  {
    id: 'harmony_giorno', descrizione: 'Worksheet Harmony: km rimborsabili, pacchi pianificati/consegnati per rotta, check-in',
    granularita: 'giorno', maxPerChiamata: 1, ritenzione: 35, inizioStorico: '2026-01-01', rilettura: 3, priorita: 1,
    endpoint: '/harmony/api/v2/worksheets', parametri: {}, perStazione: true, daVerificare: true,
    usi: ['controllo rimborso fuel (km)', 'controllo fatture per rotta', 'presenze (check-in)'],
  },
  {
    id: 'piano_mensile', descrizione: 'Piano rotte: target, reservation, rostered, capacita per tipo servizio e ciclo',
    granularita: 'giorno', maxPerChiamata: 7, ritenzione: null, inizioStorico: '2026-01-01', rilettura: 7, priorita: 5,
    endpoint: '/scheduling/home/api/v2/route-plan', parametri: {}, perStazione: true, daVerificare: true,
    usi: ['pianificato vs eseguito', 'forecast fatturato'],
  },
  {
    id: 'fatture', descrizione: 'Elenco fatture + PDF delle sole fatture nuove o con importo cambiato (letti in memoria, mai salvati)',
    granularita: 'giorno', maxPerChiamata: 31, ritenzione: null, inizioStorico: '2026-12-01', rilettura: 1, priorita: 2,
    // endpoint dal preferito scarica_fatture_amazon.html v3: logica in agente/src/fonti/fatture.ts (1 + 4 x regioni chiamate + 1 per PDF)
    endpoint: '/flexpayments/invoices/', parametri: {}, perStazione: false,
    usi: ['modulo fatture (registro anti-doppioni)', 'fatturato', 'controllo pagamento rotte'],
  },
];

export const fonte = (id: string): Fonte => {
  const f = FONTI.find(x => x.id === id);
  if (!f) throw new Error(`Fonte sconosciuta: ${id}`);
  return f;
};

/** Giro "live": rotte di OGGI (Operazioni > Consegna, historicalDay=false), dato parziale che sovrascrive lo snapshot
 *  precedente di oggi. Serve al confronto rotte date da Amazon vs forecast (rotta = driver con > 10 pacchi). Il giorno dopo il giro
 *  normale scarica rotte_giorno definitivo per ieri.
 *  Decisione di Alessandro (11/12/2026): UNA volta al giorno (default 14:00), orari modificabili dal sito
 *  (PortaleConfig.orariLive). Costo: 7 chiamate per ogni orario. */
export const LIVE = {
  id: 'rotte_oggi',
  endpoint: '/operations/execution/api/route-summaries',
  parametri: { historicalDay: 'false', localDate: '{oggi}', serviceAreaId: '{serviceAreaId}', statsFromSummaries: 'true' },
  orariDefault: ['14:00'],
};
