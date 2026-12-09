# Formato del file esportato dal portale: `fleetdsp-amazon-portale/v1`

File JSON prodotto da `estrattore/estrai_portale_amazon.js` (nome: `amazon_portale_<DSP>_<da>_<a>.json`).
Ogni tabella e' compatta: `colonne` (ordine fisso) + `righe` (array di array). La funzione `righe()` in
`src/lib/costo-pacco/export-schema.ts` le trasforma in oggetti.

```jsonc
{
  "formato": "fleetdsp-amazon-portale/v1",
  "versione_estrattore": "1.0",
  "generato_il": "2026-12-09T20:40:00.000Z",
  "periodo": { "da": "2026-01-01", "a": "2026-12-08" },
  "definizioni": { "settimana_amazon": "...", "settimana_iso": "..." },
  "dsp": { "codice": "PROF", "nome": "...", "companyId": "uuid", "providerId": "amzn1.flex.provider..." },
  "stazioni": [ { "codice": "DLO5", "nome": "Castegnago (DLO5)", "serviceAreaId": "uuid", "spediti_periodo": 2442274 } ],
  "tabelle": { "stazione_giorno": {...}, "stazione_settimana": {...}, "driver_giorno": {...}, "driver_settimana": {...}, "rotte_giorno": {...} },
  "controlli": { "chiamate": 2400, "errori": [], "periodi_vuoti": [], "quadratura_stazioni": [...], "quadratura_driver_vs_stazione": [...], "stazioni_escluse": [...], "righe_<tabella>": 0 }
}
```

## Tabelle

| Tabella | Grana | Fonte portale (API) | Storico disponibile |
|---|---|---|---|
| `stazione_giorno` | data x stazione | Performance, dataset `dsp_daily_supplemental_quality` | dal 2024 |
| `stazione_settimana` | settimana Amazon x stazione | Performance, dataset `dsp_weekly_supplemental_quality` | dal 2024 |
| `driver_giorno` | data x stazione x transporter_id | Delivery Associate, `da_dsp_station_daily_supplemental_quality` | finestra mobile ~53 settimane |
| `driver_settimana` | settimana Amazon x stazione x transporter_id | `da_dsp_station_weekly_supplemental_quality` | finestra mobile ~53 settimane |
| `rotte_giorno` | data x stazione x route_code | Operazioni > Consegna, `route-summaries` | ~92 giorni |

### Colonne

**stazione_giorno**: `data` (YYYY-MM-DD), `stazione`, `spediti` (dispatched), `consegnati` (delivered), `dnr`,
`rotte_completate`, `rotte_next_day`, `rts` (return_to_station_all), `tentativi` (delivery_attempt),
`rts_cliente_assente` (cu), `rts_attivita_chiusa` (bc), `rts_accesso` (uta), `rts_indirizzo` (utl),
`non_sul_furgone`, `rifiutati`.

**stazione_settimana**: `anno`, `settimana_amazon`, `stazione` + le stesse metriche.

**driver_giorno**: `data`, `stazione`, `transporter_id`, `nome` (da_name, dato personale), `spediti`, `consegnati`,
`dnr`, `rts`, `rts_cliente_assente`, `rts_attivita_chiusa`, `rifiutati`, `pod_opportunita`, `pod_ok`.

**driver_settimana**: `anno`, `settimana_amazon`, `stazione`, `transporter_id`, `nome` + le stesse metriche.

**rotte_giorno**: `data`, `stazione`, `route_code`, `tipo_servizio`, `transporter_id` (primo driver), `n_driver`,
`stop_totali`, `stop_completati`, `stop_tentati`, `stop_annullati`, `consegne_totali`, `consegne_completate`,
`consegne_riuscite`, `pickup_totali`, `pickup_completati`, `pacchi_consegnati`, `pacchi_resi`, `pacchi_rimanenti`,
`durata_rotta`, `durata_blocco_min`, `partenza_pianificata_utc`, `inizio_itinerario_utc`, `stato_itinerario`.

## Regole

- Tutti i numeri sono interi >= 0. I campi testo sono stringhe.
- Le colonne non possono cambiare senza cambiare `formato` (v2). L'import rifiuta un file con colonne diverse.
- Stazioni incluse: quelle con almeno 1.000 pacchi spediti nel periodo (`controlli.stazioni_escluse` elenca le altre).
- Il file contiene **nomi di persone**: non va caricato sul server come file. Il sito lo legge nel browser e invia solo le righe.
