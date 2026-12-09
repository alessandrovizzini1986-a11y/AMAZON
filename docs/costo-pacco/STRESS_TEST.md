# Stress test sui dati (protocollo standard di Alessandro)

Dati: export portale `amazon_portale_PROF_2026-01-01_2026-12-08.json` (estrattore v1.1, 9/12/2026, 2.871 chiamate, 0 errori).
Copertura: 10 stazioni, 2.441 giorni-stazione, 119.677 righe driver-giorno, 31.023 driver-settimana, 37.697 rotte (dal 9/9).

## A. Tracciabilita'

| Dato | Fonte | Trasformazione | Assunzioni | Punto debole |
|---|---|---|---|---|
| Pacchi spediti/consegnati per stazione e giorno | Performance > `dsp_daily_supplemental_quality` | nessuna; somme per periodo | dispatched = pacchi affidati al DSP | ultimi ~7 giorni non consolidati (DLO4 1-8/12: consegnati 89,6% vs 94,5% medio) |
| Settimane Amazon | dai giorni (dom-sab) | somma | numerazione = WEEK fatture | verificato: 367/367 stazione-settimane W02-W49 identiche alla tabella settimanale del portale |
| Settimane ISO / mesi | dai giorni | somma | - | nessuno: totali per stazione identici nelle 3 viste (test `dati-reali`) |
| Pacchi per driver | Delivery Associate, giornaliero | nessuna | transporter_id stabile nel tempo | **non verificato**: stesso driver con piu' transporter_id; nomi scritti in modi diversi |
| Somma driver vs stazione | controllo estrattore | confronto | - | scarto 0,00% su tutte le stazioni |
| Rotte, stop, ore | Operazioni > Consegna | stop da `routeDeliveryProgress` | durata in secondi (mediana 6-7 h, coerente con blocco 468 min) | solo 92 giorni |
| Ricavo per pacco (sotto) | memoria progetto: fatturato mensile AVERE fatt_2026 | / pacchi spediti mese | mese fattura = mese servizio | **non verificato**: le fatture settimanali a cavallo di mese spostano ricavo |

Volumi 2026 per mese di calendario (DSP):

| Mese | Spediti | Rotte | Pacchi/rotta | Consegnati % | DNR ppm |
|---|---|---|---|---|---|
| Gen | 1.661.831 | 9.496 | 175,0 | 97,11 | 1.338 |
| Feb | 1.523.603 | 10.291 | 148,1 | 97,13 | 1.091 |
| Mar | 1.675.676 | 11.206 | 149,5 | 96,55 | 1.070 |
| Apr | 1.511.061 | 8.075 | 187,1 | 96,61 | 881 |
| Mag | 1.572.128 | 8.606 | 182,7 | 96,70 | 948 |
| Giu | 1.668.618 | 8.832 | 188,9 | 96,56 | 971 |
| Lug | 1.692.867 | 9.067 | 186,7 | 97,01 | 1.008 |
| Ago | 1.528.047 | 8.995 | 169,9 | 96,54 | 1.100 |
| Set | 1.767.483 | 9.574 | 184,6 | 96,31 | 1.007 |
| Ott | 1.862.666 | 10.966 | 169,9 | 96,68 | 1.022 |
| Nov | 2.103.376 | 12.130 | 173,4 | 96,61 | 1.296 |
| Dic 1-8 | 659.890 | 3.416 | 193,2 | 96,04 | 1.521 (non consolidato) |
| **Totale** | **19.227.246** | | | | |

Per stazione (gen-nov):

| Stazione | Spediti | Consegnati % | Pacchi/rotta | DNR ppm | RTS % | Rotte brevi (ult. 92 gg) |
|---|---|---|---|---|---|---|
| DER2 | 3.567.574 | 98,51 | 212,2 | 926 | 1,48 | 0% |
| DLO2 | 2.995.683 | 94,56 | 113,8 | 1.359 | 5,44 | 48% |
| DLO4 | 2.883.841 | 94,49 | 221,9 | 1.034 | 5,48 | 21% |
| DVN1 | 2.678.783 | 97,80 | 184,1 | 974 | 2,19 | 23% |
| DLO5 | 2.322.187 | 98,05 | 192,0 | 805 | 1,94 | 2% |
| DLZ2 | 2.299.401 | 96,64 | 182,3 | 1.002 | 3,35 | 0% |
| DER1 | 1.802.700 | 96,95 | 152,9 | 1.555 | 3,04 | 0% |

## B. Robustezza

**Driver del costo per pacco** (CPP = costi / pacchi): costi totali, pacchi spediti, scelta del denominatore.

| Leva | -10% | +10% |
|---|---|---|
| Costi | CPP -10,0% | CPP +10,0% |
| Pacchi | CPP +11,1% | CPP -9,1% |

| Denominatore consegnati invece di spediti | Effetto su CPP |
|---|---|
| DER2 | +1,5% |
| DLO5 | +2,0% |
| DVN1 | +2,2% |
| DLZ2 | +3,5% |
| DER1 | +3,1% |
| DLO2 | +5,8% |
| DLO4 | +5,8% |

**Ricavo per pacco** (riferimento per il margine; fatturato AVERE / spediti calendario): Gen 1,764 · Feb 1,788 · Mar 1,679 ·
Apr 1,699 · Mag 1,774 · Giu 1,766 · Lug 1,835 · Ago 1,857 · Set 1,757 €/pacco. Gen-Set: 25,82 M€ / 14,60 M pacchi = **1,768 €/pacco**.
Scenari sul margine per pacco (ricavo 1,768): se il CPP fosse 1,60 -> margine 0,168 (9,5%); CPP +10% (1,76) -> margine 0,008;
CPP -10% (1,44) -> margine 0,328. Il pareggio e' a un CPP di 1,768: margine molto sensibile al CPP, quindi ogni voce di costo
mancante pesa direttamente.

**Scelta del periodo**: mese di calendario e settimana ISO danno gli stessi totali; la vecchia assegnazione "settimana al mese
del giovedi'" (inventario del 9/12) sovrastimava gennaio del 15,4% (1,92 M contro 1,66 M). Usare solo i giorni.

**Controfattuale**: senza dati per driver si ha solo il CPP per stazione (7 numeri al mese); senza rotte non si ha costo per
stop/ora. I dati per driver da gennaio sono salvi solo grazie a questa estrazione (finestra portale 53 settimane).

**Materialita'**: DVN5, DVN6, DLZ3 = 17.187 pacchi (0,09%): rumore. Giorni senza righe = festivi (6/4, 25/4, 1/5): non anomalie.
DVN1 4/10 con 0 pacchi: da verificare.

## Domande probabili di un revisore
1. *I pacchi del portale tornano con le rotte pagate in fattura?* Da verificare nel sito: rotte completate per stazione/settimana
   Amazon vs quantita' rotte in fatt_2026 (stessa settimana WEEK).
2. *Perche' DLO2 costa di piu' per pacco?* Meta' delle rotte sono brevi (Sameday/Multi-Use): va confrontata per tipo servizio.
3. *I dati di dicembre sono definitivi?* No: consegnati/DNR si consolidano in ~2 settimane, reimportare.

## Dati mancanti per chiudere il calcolo
- Costi per mese e stazione (gia' in FleetDSP: Claude Code li mappa).
- Collegamento transporter_id -> dipendente (per payroll per driver).
- Assegnazione mezzo -> driver/giorno (per costo per pacco per mezzo).
- Fatturato per stazione e settimana di servizio (non solo per mese fattura).

## Cosa deve mostrare il pannello "Stress test" nel sito
Per periodo e stazione selezionati: tabella sensibilita' (+-10% costi e pacchi), effetto denominatore, scenari
base/favorevole/sfavorevole sul margine, controfattuale "senza la voce di costo maggiore", materialita' (voci < 1% del costo),
le 3 domande con risposta calcolata, elenco dati mancanti (giorni senza costi, driver non collegati, periodi incompleti).
