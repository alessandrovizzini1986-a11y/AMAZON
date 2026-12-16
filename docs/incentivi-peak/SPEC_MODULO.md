# Modulo "Incentivi Peak" – specifica (proposta: l'integrazione la decide Claude Code sul codice reale)

## Obiettivo
Il sito calcola da solo gli incentivi Peak (P1 + P2) per DS, settimana, mese di calendario e settimana ISO, li verifica contro le
fatture "Incentivo stagionale" già caricate, segnala cosa contestare e quando, e fa scaricare l'Excel con le formule vive
(`costruisciExcel`). Niente caricamenti manuali: tutti i dati esistono già nel sito.

## Da dove prende i dati (nessun nuovo upload)
| Dato | Fonte nel sito | Funzione |
|---|---|---|
| Rotte consuntive per giorno/DS/linea | righe delle fatture settimanali (modulo Fatture) | `rotteDaFatture` |
| Stato fatture (in revisione, riemessa con importo diverso) | registro fatture / `elenco_portale.csv` / agente sync | `statoProvvisorio`, `settimaneProvvisorie` |
| Rotte dei giorni non ancora fatturati | portale (rotte_giorno / route-summaries per tipo servizio, kit sync) | `RotteGiorno` con fonte `portale` |
| Rotte future | forecast PROF next/same già importati (modulo Forecast), **sempre l'ultimo emesso** | `rotteDaForecast` |
| Incentivo pagato | righe fattura con descrizione "Incentivo stagionale" | `filtraFattureIncentivo` |
| Data di emissione fattura | registro fatture (campo data fattura del portale) | `FatturaIncentivo.dataEmissione` |
| Capacity Reliability giornaliera | portale (Capacity Reliability Summary) se disponibile, altrimenti correzione manuale ADMIN | `CrGiorno` |
| Regole / baseline / importi | record `ParametriPeak` in DB (seed = `PEAK_2026`) | `parametri.ts` |

`consuntivoFinoA` = ultimo giorno coperto da fatture settimanali **non provvisorie** per tutte le DS. Prima di quella data valgono solo
le fatture (un giorno senza righe = 0, mai riempito dal forecast); dopo, portale se c'è, altrimenti forecast (`unisciFonti`).

## Pagina `/incentivi-peak` (nome e posizione li decide Claude Code)
1. **Testata KPI**: incentivo stagione (consuntivo + stima), pagato finora, delta, € da contestare con giorni alla prima scadenza,
   fatture mancanti. Filtri: stagione, DS, periodo (settimana Amazon / mese / settimana ISO).
2. **Verifica** (tabella principale): settimana × DS con calcolato P1/P2, pagato, delta, esito colorato, numeri fattura cliccabili
   (aprono la fattura nel modulo Fatture), scadenza ricorso. Azione "Segna come contestata / chiusa" con nota e importo recuperato.
3. **Calcolo settimanale**: per settimana e DS/linea tutti i passaggi (giorni, media, fattore, livello, incrementali, € P1/P2) e
   "mancano N rotte al livello X" / "perdendo N rotte scendi al livello Y".
4. **Previsione**: settimane future da forecast/portale, con fascia stress (rotte −10%/+10%) e livello atteso per DS.
5. **Stress test** (pannello sempre visibile, protocollo di Alessandro): vedi `docs/CONTROLLI_E_STRESS_TEST.md`.
6. **Pulsante "Scarica Excel"**: genera nel browser l'Excel con formule (`costruisciExcel` + `stressTest` + dati mancanti +
   tracciabilità). Nome file `Incentivi_Peak_2026_<AAAA-MM-GG>.xlsx`.
7. **Impostazioni** (ADMIN): baseline, importi, date, regole non confermate, soglia. Ogni modifica storicizzata (chi/quando).

## Ruoli (adattare a quelli reali)
| Ruolo | Vede | Modifica |
|---|---|---|
| ADMIN | tutto | parametri, CR manuale, stato contestazioni |
| CONTROLLO (stagista) | tutto | stato contestazioni, note |
| RESP_MEZZI | KPI + "rotte al livello successivo" della settimana in corso | — |
| DRIVER | — | — |

## Collegamenti con il resto del sito (sistema unico: nessun dato chiuso in questa pagina)
| Modulo esistente | Cosa riceve / dà | Priorità |
|---|---|---|
| **Fatture** | Fornisce rotte e pagato. Riceve: badge "incentivo verificato / da contestare" sulle fatture incentivo; avviso "Amazon conta più rotte del registro: fattura settimanale forse incompleta o riemessa" sulla settimanale collegata | alta |
| **Fatturato / Forecast ricavi** | Oggi gli incentivi sono esclusi dalla previsione: aggiungere la riga "Incentivi Peak" (consuntivo + stima) per mese di calendario e settimana ISO, separata dalle rotte | alta |
| **Dashboard** | Avvisi da `avvisi()`: ricorso in scadenza, fattura mancante, pagato in più, P1 non pagato, settimana in corso vicina a un cambio di livello | alta |
| **Sync portale / rotte vs forecast** | Rotte del giorno → livello della settimana in corso aggiornato ogni giorno; scostamento rotte vs forecast tradotto in € di incentivo | alta |
| **Costo per pacco / margini** | Incentivo come voce di ricavo per mese/DS (ripartizione per giorno `ripartisciPerGiorno`) → margine per pacco nel peak | media |
| **Driver / payroll** | Rotte peak per driver (nomi ok) dalle rotte del portale: chi ha coperto le rotte incrementali; base per eventuali premi interni | media |
| **Flotta / mezzi** | Rotta massima giornaliera per settimana (Rotta_Max) vs mezzi disponibili per DS: avviso se il forecast chiede più rotte dei mezzi | media |
| **Scorecard / qualità** | Se il portale espone la CR giornaliera, alimenta `CrGiorno`; giorni CR < 100% evidenziati con il loro costo in € | media |

## Criteri di accettazione
- I golden test passano: wk41 P2 15.817, wk42 P2 7.893, wk42 P1 30.428 (+564 +144), wk43 32.223, wk44 33.724.
- Con le fatture reali del DB la pagina mostra wk41 delta +3 €, wk42 −31 €, e per wk43 l'esito dipende dalle settimanali riemesse
  (se nel DB ci sono le versioni nuove, il delta deve scendere vicino a 0: è la prova che il sistema regge).
- L'Excel scaricato, aperto in Excel, ricalcola senza errori e mostra gli stessi numeri della pagina (foglio Controlli tutto OK).
- Mai cancellare dati: le correzioni manuali (CR, rotte) sono record separati con autore e data, e vincono sulle fonti automatiche.
- Nessun numero inventato: se manca un dato, la pagina lo dice (lista "Dati mancanti").
