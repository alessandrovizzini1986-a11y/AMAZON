# Inventario dati del portale Amazon Logistics (9/12/2026)

Verificato in sola lettura sul portale del DSP. Storico = quanto indietro il portale restituisce dati.

| Sezione | API / dataset | Livello | Granularita | Storico | Uso per costo per pacco |
|---|---|---|---|---|---|
| Performance > Panoramica sulla consegna | GET /performance/api/v1/getData / dsp_agg_weekly_supplemental_quality / dsp_agg_daily_supplemental_quality | DSP totale | settimana / giorno | dal 2024-W01 almeno (verificato 2024 e 2025) | ALTO: denominatore pacchi spediti/consegnati e rotte DSP |
| Performance > Metriche - Dettaglio DS (per stazione) | GET /performance/api/v1/getData / dsp_weekly_supplemental_quality / dsp_daily_supplemental_quality (+station) | Stazione | settimana / giorno | da gennaio 2026 verificato (W01); presumibilmente come la Panoramica | ALTO: pacchi e rotte per stazione -> costo per pacco per stazione. ESTRATTO W01-W50 2026 |
| Performance > Scorecard qualita stazione | GET /performance/api/v1/getData / dsp_station_weekly_quality | Stazione | settimana | da gennaio 2026 verificato | MEDIO: qualita/incentivi, non volumi |
| Performance > Delivery Associate (per driver) | GET /performance/api/v1/getData / da_dsp_station_weekly_supplemental_quality / da_dsp_station_daily_supplemental_quality / da_dsp_station_weekly_quality | Driver x stazione | settimana / giorno | finestra mobile ~53 settimane: dati da 2025-W50 (2025-W49 vuota) | ALTO: pacchi per driver -> costo per pacco per driver (incrocio con payroll). URGENTE: gennaio 2026 esce dalla finestra a gennaio 2027 |
| Operazioni > Consegna (Cortex) | GET /operations/execution/api/route-summaries / rmsRouteSummaries | Rotta x driver | giorno | finestra mobile ~92 giorni: dati dal 2026-09-09 | ALTO per stop/rotta e ore, ma solo ultimi 3 mesi: da salvare in continuo |
| Strumento di riepilogo del lavoro (Harmony) | GET /harmony/api/v2/worksheets ; /work-summaries / worksheets | Rotta (work order) | giorno | solo ultime 5 settimane (errore 406 oltre) | MEDIO-ALTO: km rimborsabili e pacchi per rotta (base rimborso fuel); finestra breve |
| Pianificazione > Piano mensile | GET /scheduling/home/api/v2/route-plan / planSummariesByDate | Stazione x tipo servizio x ciclo | giorno | dal 2025 almeno (verificato giugno 2025) | MEDIO: rotte pianificate vs eseguite per tipo servizio |
| Pagamenti > Insights (Dashboard analisi fatture, QuickSight) | dashboard AWS QuickSight incorporata (non API diretta) / Revenue Snapshot YTD, Weekly Variable Payment Summary, Invoice Summary Report, Invoice Detail Report | Fattura / riga fattura / stazione / tipo servizio | settimana / mese / anno | YTD + confronto anno precedente | ALTO lato ricavi: ricavo per pacco per stazione; sostituisce i PDF per fatt_2026 |
| Pagamenti > Fatture | (gia mappata nel thread fatture) / fatture PDF | Fattura | settimana | 2026 completo | ALTO lato ricavi |
| Performance della flotta | GET /fleet-performance/api/fleetExecutionMetrics / FleetExecutionSummary (XML) | Stazione / veicolo | settimana | risposta vuota per DLO5 su tutte le date provate | BASSO: nessun dato restituito |
| Configurazione > Delivery Associates / Flotta / Partecipazioni itinerario | non esplorate in dettaglio (anagrafiche) / - | Driver / veicolo | anagrafica | stato attuale | SUPPORTO: chiavi di incrocio transporter_id e VIN |

Campi per sezione: file inventario_portale_amazon_2026-12-09.json nella cartella inventario-portale del progetto.
