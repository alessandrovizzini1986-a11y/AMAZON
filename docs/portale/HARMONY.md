# Harmony: rotte e km pagati (fase 1, ZIP settimanale)

Consegne del titolare del 16/12/2026 (raccolte in sola lettura dal portale Amazon Logistics). Fase 1 = caricamento a mano dello ZIP. **Fase 2 fatta il 16/12/2026** (vedi in fondo): lo ZIP lo scarica il giro del portale, dal browser di chi è loggato.

## Il file
- Harmony → DSP portal → pulsante **Esportazione settimanale**: `PROF Weekly Report-AAAA-MM-GG.zip`, data = **domenica** della settimana (domenica–sabato; per la settimana in corso i giorni fino a ieri). Il portale torna indietro di 4 settimane.
- Dentro 4 CSV (virgola, UTF-8 con BOM, intestazioni in italiano). Si usa `PROF Service Details Report-….csv` (una riga per rotta e driver); `PROF Weekly Report-….csv` fa da controllo dei km (somma per tipo, solo rotte non escluse). Package Report e Unplanned Delay non servono.
- L'ora dei file dentro lo ZIP è in UTC: è l'ora di estrazione.
- `Pacchetti pianificati consegnati` sono i pacchi **consegnati** (il nome inganna). I km percorsi non ci sono.

## Regole (`src/domain/harmony.ts`)
1. Rotta = station + `Data` + `Percorso`.
2. Se nel gruppo c'è almeno una riga `Escluso? = no` valgono solo quelle; se ci sono solo righe `sì` la rotta si conta come pagata ed è **provvisoria** (regola confermata dal titolare).
3. Due driver = due righe, una rotta: pacchi sommati, km su una riga sola.
   **Eccezione, le rescue** (titolare 28/12/2026): hanno tutte lo stesso `Percorso` del giorno, quindi conta ogni riga. Se sono su una riga sola
   vale il numero di «completato» nel Weekly Report, e i km si dividono.
4. Km pagati = somma di `Indennità Distanza Totale`; cella vuota = 0.
5. Un escluso che non è MFN Pickup (SWA) **non si conta** e si segnala: decide il titolare.
6. La riga `Training Day` (senza driver né km) **conta come rotta** (titolare 16/12/2026).
7. Buchi nella sequenza `SWAIN1…n` del giorno: indizio di SWA chieste e non ancora entrate (il 15/12 DER1: SWAIN2, 5, 6 = le 3 chieste da un collega).

## Salvataggio (`src/lib/portale-sync/harmony.ts`)
- Lo ZIP si legge nel browser (`HarmonyZip.tsx` in Dati Amazon, `#harmony`): al sito arrivano solo le rotte contate, **senza nomi né ID dei driver**; il file non va nell'archivio condiviso (`condividi={false}`).
- Ogni station e giorno del file si **sostituisce tutto** in una transazione, solo se il file è estratto dopo quello salvato (`sostituisce`). `HarmonyGiorno` tiene rotte e km dell'importazione prima (`rottePrima`, `kmPrima`).
- Tabelle: `HarmonyRotta`, `HarmonyGiorno`, `HarmonyImport`.

## Valori di prova (DER1, settimana 51, `tests/fixtures/harmony_der1_2026-12-13_anonimo.csv`)
13/12 35 rotte 4617 km · 14/12 60 rotte 7752 km (17 SWA, 2230 km) · 15/12 66 rotte 8411 km (11 SWA provvisorie, 1437 km) · totale 161 rotte, 20780 km. Errori tipici: 22687 (SWA del 14/12 contate due volte), 19343 (senza le provvisorie). La testata del portale del 15/12 dice 6974 km e 55 rotte perché non conta le escluse.

## Punti aperti (decide il titolare)

Decisi il 16/12/2026: Training Day conta come rotta; scadenza nel registro di completezza 7 giorni.

- Regola sugli esclusi verificata solo su DER1: guardare il primo ZIP di ogni altra station (l'anteprima segnala gli esclusi di un tipo nuovo).
- Tariffa €/km, normale e SWA: solo se si vuole il valore in euro.

## Fase 2: lo ZIP lo scarica il giro (16/12/2026)
Prompt in `PROMPT_giro_harmony_fatture_csv.md`. Verificato con un preferito di prova sul portale (solo indirizzi e nomi dei campi):
- `GET /harmony/api/v2/work-summaries?serviceAreaId=…&sunday=AAAA-MM-GG`: stato dei fogli della settimana; la chiave sotto ogni
  giorno è il codice dell'azienda (`amzn1.flex.provider…`). Resta nel browser: non si salva e non va nel repo.
- `GET /harmony/api/v2/worksheets/dspWeeklyReport.zip?localDate=…&providerId=…&serviceAreaId=…&demoInProd=false&demoInProdOverride=&end=1`:
  lo ZIP, lo stesso del pulsante. `serviceAreaId` è quello di `listStations`.
- 3 ZIP veri letti con le regole della fase 1 (DER1, DER2, DLO2, settimana del 13/12): km uguali al Weekly Report in tutti i giorni.

Come funziona (`src/domain/harmonyGiro.ts`, `src/app/giro-portale/harmony.ts`, `src/lib/portale-sync/harmony.ts`):
- Preferito versione 3 (`VERSIONE_SEGNALIBRO`): passa gli ZIP (formato `zip`, inizio `PK`, massimo 20 MB). Con il preferito 2
  (`VERSIONE_MINIMA`) il giro si fa senza Harmony e il sito dice di rifarlo (fine del giro e Dati Amazon).
- Harmony è l'ultimo passo del giro: un blocco di Amazon ferma solo Harmony.
- Settimane lette (`settimaneDaLeggere`): quella in corso da lunedì; quelle prima solo se **non ancora fatturate** per la DS
  (`fatturatoFinoAl`) e non chiuse (file estratto da martedì della settimana dopo e nessun giorno con provvisorie, escluse da
  decidere o SWA mancanti). Dopo la fattura le rotte sono a consuntivo: Harmony non si rilegge. Al massimo 60 ZIP per giro (10 station × 5 settimane = 50 al primo giro dopo l'accensione).
- Controlli (`controllaZip`): la station chiesta deve essere nel file e tutti i giorni nella settimana chiesta, altrimenti non
  si salva. Poi `salvaHarmony` della fase 1 (mai un file più vecchio sopra uno più recente).
- AppConfig `portale.harmony`: `prova` (default: legge e mette i giorni in `PortaleDatoGrezzo`, fonte `harmony_prova`),
  `attivo` (salva), `spento`. Si cambia da Dati Amazon → Rotte e km pagati (solo super admin). Registro delle letture in
  `PortaleSyncPeriodo`, fonte `harmony` o `harmony_prova`, periodo = domenica.

Prova del 16/12/2026 (giro vero): 7 file, 21 giorni, km uguali al riepilogo di Amazon; DVN5, DVN6 e DLZ3 danno un file senza
righe. Acceso lo stesso giorno. Da verificare: che `localDate` = sabato scelga la settimana prima (se Amazon dà un'altra
settimana il sito non salva e lo scrive).
