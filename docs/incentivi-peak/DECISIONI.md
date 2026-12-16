# Incentivi Peak: decisioni del titolare e ricognizione (16/12/2026)

Kit «fleetdsp-incentivi-peak-kit-v1»: documenti in questa cartella, libreria in `src/lib/incentivi-peak` (periodi da
`src/lib/costo-pacco/periods.ts`, identici a `periodi.ts` del kit), test e fixture in `tests/incentivi-peak`.

## Decisioni (titolare, 16/12/2026: «sì a tutto»)
1. **DVN5 e DVN6** restano DVN1 per fatturato, forecast e costi (`dsAmazon`), ma per gli incentivi si usa la **DS della fattura**
   (nuova colonna sulla fattura): dal nome del PDF («DVN5-INV-…»); per lo storico wk41–42 dalle rotte (0002568 = DVN5, 47 rotte;
   0002564 = DVN6, 12 rotte). Solo P1, mai sommate a DVN1.
2. **DLZ3** con fatture proprie, mai sommata a DLZ2, e **baseline 0 sulla linea same day** (titolare 16/12/2026, seconda risposta): in wk46 Amazon le ha pagato 45 rotte × (7 € P1 + 16 € P2 livello 1) = 1.035 €, esattamente il calcolo con baseline 0. Non conta per «consuntivo fino a» (fatture solo ogni tanto).
3. **«Modifiche – Ore Variabili»** non è una rotta: esclusa in `classificaServizio`.
4. **Chi vede la pagina**: titolare e Sara (`portale.utenti`); le contestazioni le segnano tutti e due; regole e CR solo il super admin.
5. Restano parametri, in attesa del DPM: fine del P2 (24 o 26/12) e regola della CR per il P1 (giornaliera o settimanale).

## Ricognizione sulle fatture vere (libreria del kit, Neon, oggi 16/12)
W43, W44, W45 e W48 uguali al pagato al centesimo (le settimanali riemesse di W43 sono già nel database). W41 e W42 diverse
solo per DVN1 (DVN5 e DVN6 dentro DVN1: decisione 1). W46: DLZ2 −315 e DLZ3 +1.035 (decisione 2). W47: DLO4 −70 €, da guardare.

## Fonti nel sito
- Rotte: righe delle fatture settimanali (`AmazonInvoiceLine`); giorni non fatturati da Harmony (rotte pagate), poi rotte del giro
  (`RottaGiorno`), poi l'ultimo forecast (`forecastInUso`). Ordine: fattura > Harmony > portale > forecast.
- Pagato: righe «Incentivo stagionale»; data di emissione = `AmazonInvoice.dataFattura` (vera per i PDF, dalla 0002626; le 14
  fatture storiche 0002574–0002611 non hanno una data affidabile: scadenza del ricorso non calcolabile).
- In revisione: `PortaleDatoGrezzo` fonte `fatture_in_revisione` (dal giro). Riemesse: si correggono in Importa.
- Capacity Reliability: non c'è nel sito. Inserimento a mano (super admin), 100% assunto e segnalato.

## Ricorsi decisi
- DLO4, wk47 (dal 15/11): pagato 70 € in meno (fattura 0002741, emessa il 2/12, scadenza 16/12) = probabilmente 10 rotte same day del P1. Il titolare ha deciso di **non contestare** (`IncentivoVerificaStato`, stato `non_contestata`).
