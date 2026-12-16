# Harmony: rotte e km pagati (fase 1, ZIP settimanale)

Consegne del titolare del 16/12/2026 (raccolte in sola lettura dal portale Amazon Logistics). Fase 1 = caricamento a mano dello ZIP; la **fase 2** (scarico automatico) **non è iniziata**: decide il titolare la strada (sessione del portale, termini d'uso).

## Il file
- Harmony → DSP portal → pulsante **Esportazione settimanale**: `PROF Weekly Report-AAAA-MM-GG.zip`, data = **domenica** della settimana (domenica–sabato; per la settimana in corso i giorni fino a ieri). Il portale torna indietro di 4 settimane.
- Dentro 4 CSV (virgola, UTF-8 con BOM, intestazioni in italiano). Si usa `PROF Service Details Report-….csv` (una riga per rotta e driver); `PROF Weekly Report-….csv` fa da controllo dei km (somma per tipo, solo rotte non escluse). Package Report e Unplanned Delay non servono.
- L'ora dei file dentro lo ZIP è in UTC: è l'ora di estrazione.
- `Pacchetti pianificati consegnati` sono i pacchi **consegnati** (il nome inganna). I km percorsi non ci sono.

## Regole (`src/domain/harmony.ts`)
1. Rotta = station + `Data` + `Percorso`.
2. Se nel gruppo c'è almeno una riga `Escluso? = no` valgono solo quelle; se ci sono solo righe `sì` la rotta si conta come pagata ed è **provvisoria** (regola confermata dal titolare).
3. Due driver = due righe, una rotta: pacchi sommati, km su una riga sola.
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

- Scarico automatico (fase 2).
- Regola sugli esclusi verificata solo su DER1: guardare il primo ZIP di ogni altra station (l'anteprima segnala gli esclusi di un tipo nuovo).
- Tariffa €/km, normale e SWA: solo se si vuole il valore in euro.
