# Regole incentivi Peak 2026 (verificate) e come le applica la libreria

Fonti: FAQ Peak 2026 (D1–D16), Peak_Examples_Incremental_Routes, Eligible_Routes (PDF Amazon), simulatore SD del capo,
fatture incentivo wk41–wk43, file di lavoro `Incentivi_Peak_2026_PROF`. Tutte le cifre qui sotto sono ricalcolate dai test
(`tests/calcolo.test.ts`, `tests/verifica.test.ts`) sui dati reali in `fixtures/`.

## Periodi e settimane
| Voce | Valore | Stato |
|---|---|---|
| P1 (rotte idonee) | 11/10/2026 – 21/11/2026 | verificato (fatture P1 wk42, wk43) |
| P2 (rotte incrementali) | 04/10/2026 – 24/12/2026 | **portale dice 26/12: da confermare col DPM** (parametro) |
| Settimana | Amazon, domenica–sabato, numerata come la ISO del lunedì (= WEEK delle fatture) | verificato |
| Fattura incentivo | settimana di servizio + 2 (FAQ D15), voce "Incentivo stagionale" | verificato |
| Data sulla riga fattura incentivo | domenica di inizio settimana di servizio (0002589 → 04/10) | verificato |
| Ricorso | entro 14 giorni dall'**emissione** (FAQ D16) | la data di emissione non è in fatt_2026: va presa dal portale |

## Rotte idonee (classificazione `classificaServizio`)
- **ND**: Standard Parcel (tutte le varianti e durate, Away Team, LEV, Small Van), Nursery L1–L4 (entrambe le grafie), ORDT,
  Rescue, MFN Pickup, Micro Oversize, Cargo Electric Bicycle.
- **SD**: Sameday Parcel (tutte le durate, anche "Block of Hours 3"), Multi-Use.
- **Escluse**: Training, Late Cancel, Bonus Coverage, FuelAllowance, OTR, ogni riga "Incentiv…" (anche "Incentivi settimanali - DEI").
- Note di credito: quantità negative, si sommano. Servizio sconosciuto: non contato e segnalato (mai indovinare).
- DS: DER1, DER2, DLO2, DLO4, DLO5, DLZ2, DVN1 con baseline; **DVN5 e DVN6 solo P1, con fatture proprie, mai sommate a DVN1**.
  DLZ3 nel forecast SD: fuori perimetro, scartata con avviso.

## P2 – rotte incrementali (per DS e linea, per settimana)
1. Giorni lavorati = giorni del P2 con rotte > 0 (DVN1 wk41: 6 giorni).
2. Media = rotte / giorni lavorati. Fattore = media − baseline. **Arrotondamento per eccesso** (27,1 → 28 → L3; 17,9 → 18 → L2; 0,4 → 1 → L1).
   La libreria arrotonda prima a 6 decimali per evitare errori di virgola mobile.
3. Livello = ultima soglia ≤ fattore arrotondato (ND 1/18/28/38/44; SD 1/18/28/34/41). Fattore < 1 → livello 0, nessun P2.
4. Incrementali = max(0, rotte − baseline × giorni), separati tra giorni CR 100% e CR < 100%.
5. P2 = incrementali CR100 × €CR100 + incrementali CRsotto × €CRsotto (16/25/35/53/74 €; ridotti 8/13/18/27/37 €).
6. Rotte < 4,5 h contano intere.

Baseline ND: DER1 39, DER2 54, DLO2 34, DLO4 34, DLO5 39, DLZ2 35, DVN1 41. SD: DLO2 37, DLO4 7, DLO5 3, DVN1 13.

## P1 – rotte idonee
- **12 € per rotta ND, 7 € per rotta SD, qualsiasi durata** (anche MFN 4 h e Cargo Bike: niente metà sotto 4,5 h).
- Solo giorni del P1 con CR 100%. Regola "giornaliera" (default) o "settimanale" (un giorno sotto azzera la settimana): **non ancora
  verificata**, finora CR sempre 100%. Parametro con tendina nell'Excel.

## Prove (golden test)
| Settimana | Ricalcolo libreria | Pagato Amazon | Esito |
|---|---|---|---|
| wk41 P2 | 15.817 (DER1 656, DER2 576, DLO2 2.176, DLO4 6.650, DLO5 1.088, DLZ2 1.696, DVN1 2.975) | 15.820 | OK (+3) |
| wk42 P2 | 7.893 | 7.893 | al centesimo |
| wk42 P1 | 30.428 sulle 7 DS (+ DVN5 564 = 47×12, DVN6 144 = 12×12) | 30.397 (+708) | OK (−31: 1 rotta su 3 DS) |
| wk43 P1+P2 | 32.223 | 35.797 | +3.574: DLO4/DLO5 al centesimo, le altre 5 DS avevano settimanali **in revisione poi riemesse** |
| wk44 | 33.724 (stima da fatt_2026) | non nel fixture | — |

## Pagato vs calcolato (`verifica`)
- Chiave: domenica della settimana di servizio × DS. Si sommano **tutte** le fatture "Incentivo stagionale" della chiave:
  P1 e P2 possono essere separate (wk42) o insieme (wk43). La separazione P1/P2 del pagato non è nota: si confronta il totale.
- Esiti (stessa logica nel sito e nell'Excel):
  | Esito | Condizione |
  |---|---|
  | Stima: rotte non fatturate | nessuna fattura e almeno un giorno da forecast/portale |
  | In attesa di fattura | nessuna fattura, rotte da fattura, oggi ≤ attesa + 7 gg |
  | Fattura mancante | nessuna fattura e oggi > attesa + 7 gg (attesa = sabato della settimana + 2 settimane) |
  | Dati rotte provvisori | settimanali della settimana in revisione o riemesse: riscaricare prima di contestare |
  | OK | \|delta\| ≤ soglia (50 €) |
  | Pagato in più: controlla rotte | delta > soglia → nel registro fatture mancano rotte (anche ricavo rotte mancante!) |
  | P1 non ancora pagato | pagato ≈ P2 calcolato e P1 calcolato > 0 |
  | Pagato in meno: valuta ricorso | altrimenti; scadenza = emissione + 14 gg |
- "Rotte equivalenti al delta" = delta / (€P1 se nel P1 + €P2 del livello). Indicativo: DLZ2 wk43 +420 € = 15 rotte (306 vs 291, confermato);
  DER1 +740 € = 61,7 (l'analisi manuale ne trova 55, perché con più rotte cambia anche il livello).
