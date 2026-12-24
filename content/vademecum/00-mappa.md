---
title: "Mappa"
order: 0
category: "Riferimenti"
updated: "2026-12-24"
---

Professional Solutions (Adecco Group) gestisce per Amazon Italia Transport le consegne last mile come DSP su 7 station. Il team Business Analysis segue costi, flotta, DPI, multe e fatturazione.

| Station | Sede |
|---|---|
| DER1 | Valsamoggia / Crespellano (BO) |
| DER2 | Santarcangelo di Romagna (RN) |
| DLO2 | Origgio (MI) |
| DLO4 | Buccinasco (MI) |
| DLO5 | Castegnato (BS) |
| DLZ2 | Pomezia (RM) |
| DVN1 | Vigonza (PD) |

**Dove vive ogni file** (SharePoint `IT_Amazon Last Mile - General`)

| File | Percorso | A cosa serve |
|---|---|---|
| Query_DPI.xlsx | SharePoint `General/01. Costi/Costi/05_DPI` | Registro acquisti DPI (foglio `Ordini_bis`), giacenze, taglie, consegne |
| Multe.xlsx | OneDrive del titolare `Multe+Danni/Multe` (si fa dare l'accesso chi segue le multe) | Registro verbali (foglio `2026`), classificazione motivi, pivot mensili |
| AGGREGATO_DETTAGLI_FATTURA_conto_economico.xlsx | SharePoint `General/01. Costi/Costi/06_Fatture/Fatture/2026` | Dettaglio riga per riga delle fatture Amazon (foglio `fatt_2026`) |
| PDF fatture Amazon | `.../06_Fatture/Fatture/2026/<STATION>/` | Una cartella per station, un PDF per fattura |
| RMPP_[MESE]_26.xlsx | SharePoint `General/01. Costi/Costi/015_Telepass Business` | Mancati pagamenti pedaggio (RMPP) del mese |
| Stima_Costi.xlsx / Stima_Costo_personale.xlsx | SharePoint `General/01. Costi/Costi/04_Costo personale` | Stima costi parziale e totale |
| Tracking e Format controllo trasferte | Cartella Condivisione File Amazon / `04_Costo personale` | Ore driver e controllo trasferte per station |
| Lista Targhe | cartella `Teste+mezzi` | Da targa a station e noleggiatore |
| Lista attività completa | Sezione 11 di questo documento | Tutte le attività del ruolo, referenti, periodicità |

![Anteprima: Lista attività](img/lista_attivita.png)

**Calendario attività della stagista**

| Quando | Attività | Sezione |
|---|---|---|
| Ogni giorno | Controllo mail Sanzioni CDS e apertura pratiche multe | 3-5 |
| Ogni ordine | Registrazione in `Ordini_bis` | 2 |
| Ogni lunedì | Controllo tracking e controllo presenze tracking vs Amazon della settimana precedente, per station; entro il 25 sul periodo 1-25 | 7 |
| Ogni lunedì | Inserimento fatture settimanali della settimana precedente in `fatt_2026` | 6 |
| Entro il 5 del mese | Fatture mensili incentivi (parcheggi/pedaggi) in `fatt_2026` | 6 |
| Terza settimana | Stima costi parziale per chi segue i costi | 8 |
| Ultima settimana | Invio presenze parziali STD | 7 |
| Fine mese | Chiusura foglio multe + pivot per chi segue i costi; chiusura tracking | 3, 7 |
| 1° del mese | Presenze finali STD + SIC a payroll; stima costo personale totale | 7, 8 |
| 6 settimane prima delle rampe | Inventario DPI + ordini | 2 |
