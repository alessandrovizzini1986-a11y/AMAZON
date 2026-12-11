// Da risposta grezza del portale a righe con nomi stabili. Stesse colonne dell'estrattore v1.1 (kit costo-pacco),
// cosi' il sito puo' riusare l'import gia' fatto per il file JSON.

const N = (v: unknown) => (v === null || v === undefined || v === '' || isNaN(Number(v)) ? 0 : Number(v));
const S = (v: unknown) => String(v ?? '').trim();

/** getData restituisce tableData[dataSetId].rows, a volte come stringhe JSON. */
export function righeGetData(body: unknown, dataSetId: string): Record<string, unknown>[] {
  const rows = (body as any)?.tableData?.[dataSetId]?.rows ?? [];
  return (rows as unknown[]).map(r => (typeof r === 'string' ? JSON.parse(r) : r) as Record<string, unknown>);
}

const volumi = (x: any) => ({
  spediti: N(x.dispatched), consegnati: N(x.delivered), dnr: N(x.dnr), rotte_completate: N(x.completed_routes),
  rotte_next_day: N(x.next_day_routes), rts: N(x.return_to_station_all), tentativi: N(x.delivery_attempt),
  rts_cliente_assente: N(x.return_to_station_cu), rts_attivita_chiusa: N(x.return_to_station_bc),
  rts_accesso: N(x.return_to_station_uta), rts_indirizzo: N(x.return_to_station_utl),
  non_sul_furgone: N(x.packages_not_on_van), rifiutati: N(x.rejected_packages),
});
const volumiDriver = (x: any) => ({
  spediti: N(x.dispatched), consegnati: N(x.delivered), dnr: N(x.dnr), rts: N(x.return_to_station_all),
  rts_cliente_assente: N(x.return_to_station_cu), rts_attivita_chiusa: N(x.return_to_station_bc),
  rifiutati: N(x.rejected_packages), pod_opportunita: N(x.pod_opportunity), pod_ok: N(x.pod_success),
});

export function mappa(fonte: string, stazione: string, body: unknown, dataSetId?: string): Record<string, unknown>[] {
  switch (fonte) {
    case 'stazione_giorno':
      return righeGetData(body, dataSetId!).map(x => ({ data: S(x.data_date).slice(0, 10), stazione, ...volumi(x) }));
    case 'stazione_settimana':
      return righeGetData(body, dataSetId!).map(x => ({ anno: N(x.year), settimana_amazon: N(x.week), stazione, ...volumi(x) }));
    case 'driver_giorno':
      return righeGetData(body, dataSetId!).map(x => ({ data: S(x.data_date).slice(0, 10), stazione, transporter_id: S(x.transporter_id), nome: S(x.da_name), ...volumiDriver(x) }));
    case 'driver_settimana':
      return righeGetData(body, dataSetId!).map(x => ({ anno: N(x.year), settimana_amazon: N(x.week), stazione, transporter_id: S(x.transporter_id), nome: S(x.da_name), ...volumiDriver(x) }));
    case 'qualita_stazione_settimana':
    case 'qualita_driver_settimana':
    case 'sicurezza_stazione_settimana':
      // campi numerosi e non ancora tutti mappati: si passano grezzi (+ stazione), il sito li tiene in JSON
      return righeGetData(body, dataSetId!).map(x => ({ stazione, ...x }));
    case 'rotte_giorno':
      return mappaRotte(stazione, body);
    default:
      // harmony_giorno, piano_mensile, scorecard_pdf, fatture: mappati dal loro modulo dedicato
      return Array.isArray(body) ? (body as Record<string, unknown>[]) : [body as Record<string, unknown>];
  }
}

const isoOrVuoto = (v: unknown) => (v ? new Date(v as string | number).toISOString() : '');

/** Stessi campi e stesse regole dell'estrattore v1.1 (verificato sul portale il 9/12/2026). Il giorno lo aggiunge l'agente. */
export function mappaRotte(stazione: string, body: unknown): Record<string, unknown>[] {
  const arr = ((body as any)?.rmsRouteSummaries ?? []) as any[];
  return arr.map(x => {
    const p = x.routeDeliveryProgress ?? {};
    const ps = p.routePackageSummary ?? {};
    const tr = (x.transporters ?? [])[0] ?? {};
    return {
      stazione, route_code: S(x.routeCode), tipo_servizio: S(x.serviceTypeName),
      transporter_id: S(tr.transporterId), n_driver: (x.transporters ?? []).length,
      stop_totali: N(p.totalStops || x.totalStops), stop_completati: N(p.completedStops), stop_tentati: N(p.attemptedStops),
      stop_annullati: N(p.cancelledStops), consegne_totali: N(p.totalDeliveries), consegne_completate: N(p.completedDeliveries),
      consegne_riuscite: N(p.successfulDeliveries), pickup_totali: N(p.totalPickUps), pickup_completati: N(p.completedPickUps),
      pacchi_consegnati: N(ps.DELIVERED), pacchi_resi: N(ps.RETURNED), pacchi_rimanenti: N(ps.REMAINING),
      durata_rotta: N(x.routeDuration), // secondi
      durata_blocco_min: N(tr.blockDurationInMinutes),
      partenza_pianificata_utc: isoOrVuoto(x.plannedDepartureTime),
      inizio_itinerario_utc: isoOrVuoto(tr.itineraryStartTime),
      stato_itinerario: S(tr.itineraryStatus),
    };
  });
}
