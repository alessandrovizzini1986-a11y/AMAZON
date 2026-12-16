# Controlli, stress test e dati mancanti (protocollo STANDARD di Alessandro)

Il sito deve mostrarli **sempre** nella pagina Incentivi Peak (pannello "Stress test") e metterli nel foglio Controlli dell'Excel.
Numeri sotto: dati reali (fatture wk41–44 da fatt_2026 al 31/10) + forecast PROF_42 come stima wk45–52 (vecchio: solo ND, DVN5/6
dentro DVN1). Servono come esempio e come collaudo; con i dati del DB cambieranno.

## Controlli automatici (bloccanti se falliscono)
| # | Controllo | Atteso | Dove |
|---|---|---|---|
| 1 | Totale riepilogo = totale calcolo | 0 | sito + Excel |
| 2 | Somma ripartizione per giorno = totale calcolo (viste mese / ISO) | 0 | sito + Excel |
| 3 | Rotte senza riga di calcolo (DS o settimana nuova) | 0 | sito + Excel |
| 4 | Fatture incentivo non abbinate a settimana × DS | 0 | sito + Excel |
| 5 | Errori formula (Calcolo, Verifica) | 0 | Excel |
| 6 | Servizi in fattura non riconosciuti (`nonRiconosciute`) | 0 | sito: blocca il "consuntivo" della settimana finché non si classificano |
| 7 | Settimanali provvisorie (in revisione / riemesse) nel perimetro | 0 per chiudere una settimana | sito |
| 8 | Golden test wk41–44 | passano | CI (`npm test`) |
Informativi: giorni da stima, giorni senza CR, righe senza baseline, settimane fatturate non OK.

## Blocco A – Tracciabilità
| Dato | Fonte | Trasformazione | Assunzioni | Punto debole |
|---|---|---|---|---|
| Rotte consuntive | fatture settimanali Amazon (modulo Fatture), per giorno | servizi idonei → ND/SD, note di credito sommate | fattura = rotte che conta Amazon | ⚠ fatture in revisione poi riemesse (wk43: 5 DS, +95.583 € lordi): il calcolo è giusto solo sulla versione definitiva |
| Rotte future | ultimo forecast PROF next (3 sett.) / same (13 sett.) | service type → ND/SD; DLZ3 scartata | forecast ≈ rotte reali | ⚠ errore di volume del forecast (backtest ricavi: DLO4 −16% rotte) |
| Rotte di oggi/settimana in corso | portale (sync) | per tipo servizio | rotta = driver con > 10 pacchi | ⚠ non ancora verificato su giornata aperta |
| CR giornaliera | portale o manuale | SI/NO | **assunta 100% se manca** ⚠ NON verificata | un giorno < 100% costa: P1 perso quel giorno + P2 a metà prezzo |
| Pagato | fatture "Incentivo stagionale" | somma per domenica × DS | P1 e P2 non distinguibili | ⚠ data di emissione spesso assente → scadenza ricorso non calcolabile |
| Regole | FAQ + verifiche wk41–43 | parametri | fine P2 24/12 ⚠, regola CR P1 ⚠ | due regole non confermate dal DPM |

## Blocco B – Robustezza (stagione esempio: consuntivo 120.793 € + stima 468.026 € = 588.819 €)
**Driver**: 1) volume rotte vs baseline (effetto leva: le rotte sopra baseline sono una piccola parte delle rotte totali);
2) livello raggiunto (soglie a gradino); 3) CR giornaliera.

| Scenario | Totale € | Δ vs base |
|---|---|---|
| Base | 588.819 | — |
| Rotte −10% | 396.426 | −192.393 (−32,7%) |
| Rotte +10% | 874.518 | +285.699 (+48,5%) |
| Un giorno a settimana CR < 100% (il più carico) | 516.019 | −72.800 (−12,4%) |
| Arrotondamento per difetto | 579.799 | −9.020 (−1,5%) |
| Fine P2 al 26/12 | 588.819 | 0 (con questo forecast 25–26/12 senza rotte) |
| Controfattuale senza P1 | 402.828 | −185.991 (−31,6%) |
| Controfattuale senza P2 | 185.991 | −402.828 (−68,4%) |

Sensibilità ±10% rotte, solo settimane da stima, per DS: DER1 −30%/+58%, DER2 −31%/+63%, DLO2 −40%/+50%, DLO4 −36%/+53%,
DLO5 −26%/+59%, DLZ2 −37%/+49%, DVN1 −39%/+60%. **±10% di rotte muove l'incentivo di −30%/+50%**: la stima va sempre mostrata
come fascia, non come numero secco.

**Soglie di livello (l'informazione più utile per chi pianifica le rotte)** – esempi dal forecast:
- DVN1 wk51 ND: 1 rotta in più nella settimana porta da L4 a L5 → circa +6.300 € (301 incrementali × 21 €).
- DLO2 wk48 ND: perdendo 1 rotta scende da L4 a L3 → circa −4.700 € (260 incrementali × 18 €).
- DER2 wk49 e wk51: 1 rotta per passare a L3.
Il sito deve mostrarlo per la settimana in corso (con le rotte del portale) e la prossima: è l'unico punto in cui una decisione
operativa (accettare o rifiutare rotte extra, coprire un buco) vale migliaia di euro.

**Materialità**: scarti di 1 rotta (wk42: −7/−12 €) = rumore, sotto soglia 50 €. Wk43 +3.574 € = rilevante, non come incentivo
ma perché segnala fatture settimanali da riscaricare (ricavo rotte). Un pagato in meno anche di poche centinaia di € va contestato
entro 14 giorni.

## Le 3 domande più probabili (capo / revisore) – il sito deve rispondere da solo
1. *Amazon ci ha pagato tutto?* Verifica wk41–43: P2 +3 € wk41, 0 wk42; P1 wk42 −31 € (3 rotte); wk43 +3.574 € dovuti a settimanali
   riemesse. Nessun importo da contestare finora. La risposta del sito: recap per DS con "righe da controllare" e prossima scadenza.
2. *Quanto vale ancora il Peak?* Con il forecast di esempio ~468 k€ da wk45 a wk52 (con PROF_46: ~439 k€ wk46–52), ma con
   fascia −33%/+49% per ±10% di rotte. Il sito mostra sempre la fascia.
3. *Cosa ci fa perdere soldi?* Un giorno con CR < 100% (−12% sulla stagione se capita ogni settimana) e le settimane a 1–5 rotte
   da un cambio di livello. Entrambi come avvisi in dashboard.

## Dati mancanti (il sito li elenca da solo, qui quelli noti al 16/12/2026)
- Capacity Reliability giornaliera per DS e linea (portale > Capacity Reliability Summary): oggi assunta 100%.
- Date di emissione delle fatture incentivo (almeno 0002574–0002641 e successive): servono per la scadenza ricorso.
- Fatture settimanali wk43 riemesse (0002590–0002593, 0002597) e wk44 aggiornate nel DB: senza, wk43 resta "Pagato in più".
- Fatture incentivo wk44 in poi già arrivate (da wk44 la fattura era attesa dal 14/11).
- Conferma DPM: fine P2 24/12 o 26/12; regola CR P1 giornaliera o settimanale.
- Ultimo forecast PROF (next + same) per le settimane residue; nel PROF_42 le SD sono vuote e DVN5/DVN6 sono dentro DVN1.
