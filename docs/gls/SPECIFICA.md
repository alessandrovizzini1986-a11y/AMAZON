# Controllo giornaliero GLS E3 su FleetDSP — specifica

Versione del 23/12/2026. Scritta per chi sviluppa il sito (Claude Code).
Tutte le regole qui sotto sono state provate sui file veri del 2026; i numeri attesi sono in `riferimento/valori_controllo.json`.

## 1. Che cosa si costruisce

Tre cose nuove nella parte GLS del sito, sede E3 Castel Maggiore:

1. **Caricamento guidato dei file GLS**, con archivio degli originali.
2. **Pagina "Controllo giornaliero GLS"**: una riga per giorno, come la pagina di controllo delle rotte Amazon che il sito ha già. Stessa impaginazione, stessi componenti, stesso semaforo: non va inventato un layout nuovo.
3. **Pagina "Giornata tipo dell'autista"**: grafico degli orari medi della giornata, totale e per tipo di mezzo.

Amazon e GLS restano separati: i numeri non si sommano mai.

## 2. I file in ingresso

Il sito riconosce il file dal **contenuto**, mai dal nome. Nel 2026, su 708 file txt, 86 hanno un nome senza data completa e 11 hanno nel nome una data diversa da quella che c'è dentro. La data buona è sempre quella dentro il file.

| Tipo | Come si riconosce | Nome che di solito ha | Quando si carica | Che cosa dà | Lettore |
|---|---|---|---|---|---|
| MANDATO | testo `MANDATO DI PAGAMENTO` nelle prime righe | `E3_A_GGMMAA.txt` (un giorno), `E3_AL_GGMMAA.txt` (dal primo del mese alla data) | ogni giorno per il giorno prima; a fine mese quello del mese intero | rotte, affidate, consegnate, ritiri, stop, per PDA e giorno | `mandato_parser.py` |
| CONSEGNE | `Stampa PDX Autista` | `consegne GG.MM.AA.txt` | ogni giorno | un esito per spedizione con l'ora, per PDA | `lettori_txt.py` |
| RITIRI_ORARIO | `Stampa Ritiri del Giorno` con colonne `N.Ritiro  Rag. Sociale` | `ritiri orario GG.MM.AA.txt` | ogni giorno | un ritiro per riga con zona, esito e ora | `lettori_txt.py` |
| RITIRI_PANNELLO | `Stampa Pannello di Gestione` | `ritiri pannello GG.MM.AA.txt` | ogni giorno | ritiri per PDA e zona; serve a legare la zona al PDA | `lettori_txt.py` |
| LOG_GIORNALIERO | xlsx con il foglio `LOG_GIORNALIERO` | `GLS_Log_Giornaliero.xlsx` | ogni giorno (file intero, cresce) | autista, targa, zona, orari E1/U1/E2/U2; serve anche per le presenze | `lettori_xlsx.py` |
| REPORT_GIORNALIERO | xlsx, `Foglio1` con `AUTISTI INDETERMINATI` e `MEZZI USCITI` | `REPORT GIORNALIERO.xlsx` | ogni giorno (file intero, cresce) | backlog 9002, malattie, ferie, permessi, organico, mezzi usciti per tipo | `lettori_xlsx.py` |
| FORECAST_GLS | xlsx con `Previsione Volumi per data prevista consegna` | nome libero | quando GLS lo manda | previsione spedizioni per giorno, riga `E3` | `lettori_xlsx.py` |
| STATO_PARCO | xlsx con il foglio `Stato parco` | `GLS-Stato parco auto.xlsx` | solo se serve (vedi 5.3) | targa → tipo di mezzo | `lettori_xlsx.py` |

Il formato del mandato è descritto colonna per colonna in `MANDATI_E3_formato.md`. Gli altri formati sono nei commenti dei lettori, con le posizioni delle colonne.

Tre attenzioni valide per tutti i txt:

- **Le colonne si tagliano sui byte, non sui caratteri.** 249 file su 708 sono UTF-8 e gli altri cp1252. In un file UTF-8 una lettera accentata occupa due byte e sposta le colonne di una posizione se si conta a caratteri.
- **Dentro le stampe ci sono righe che non c'entrano** (`mv: cannot stat ...`, `chmod: ...`, `** Impossibile visualizzare il valore ...`): si saltano e si contano. Dopo una di queste, la stampa dei ritiri ripete la riga dello stesso ritiro: è lo stesso ritiro, non uno nuovo.
- **Un valore `???`** vuol dire numero più largo della colonna: diventa "mancante", non zero.

## 3. Caricamento guidato

Chi carica può non sapere che cosa serve. La pagina di caricamento ha due parti.

**Che cosa manca.** Per ogni giorno lavorato da lunedì a venerdì fino a ieri (e per i sabati in cui c'è almeno un file), una riga con sei caselle: mandato, consegne, ritiri orario, ritiri pannello, log, report. Verde se c'è, rossa se manca. Per ogni casella rossa il sito scrive il nome atteso del file, già con la data giusta, per esempio:

> Manca **consegne 23.12.26.txt** — è la stampa "Stampa PDX Autista" del 23/12/2026.

Per log e report la casella è verde se il file caricato contiene la riga di quel giorno compilata. Per il forecast una riga a parte dice fino a che giorno è coperto.

**Trascina qui i file.** Si possono trascinare più file insieme, anche uno zip con cartelle (serve per il primo caricamento dello storico: 2026 = circa 700 file). Per ogni file il sito risponde in chiaro:

| Caso | Che cosa fa il sito |
|---|---|
| Riconosciuto e letto | dice tipo, giorno o periodo, numero di righe, e quali caselle ha riempito |
| Nome con data diversa dal contenuto | lo carica con la data del contenuto e lo scrive: "Il nome dice 06/03, dentro c'è il 05/03: caricato come 05/03" |
| File identico a uno già caricato (stesso hash) | "Già caricato il ..., non cambia niente" |
| Stesso tipo e stesso giorno, contenuto diverso | mostra righe prima e dopo, sostituisce, tiene tutti e due gli originali in archivio |
| Stampa dei ritiri sbagliata (un solo autista o una sola zona) | "Questa è la stampa di un solo autista. Serve quella di tutti i ritiri del giorno" |
| Non riconosciuto | "Non è un file GLS che conosco", con l'elenco dei tipi accettati |
| Letto ma con controlli non superati | lo carica in stato "da verificare", elenca i controlli falliti, non lo usa nei numeri finché qualcuno non conferma |

I controlli di ogni tipo sono nei lettori (`controlli_*`). Esempi: nel file consegne le righe lette per autista devono essere uguali al "Totale Sped. in Consegna" scritto nel file; nei ritiri orario le righe devono essere uguali a "N Ritiri Totali"; nel mandato le somme devono chiudere con le righe di totale.

Le anomalie piccole (un'ora illeggibile, una riga di sistema) non bloccano: si contano e si mostrano.

## 4. Archivio e sostituzione

- Ogni originale caricato si salva così com'è, con hash, data e ora di caricamento, chi l'ha caricato, tipo, giorni coperti, stato (valido, sostituito, da verificare). Non si cancella mai niente.
- **Mandati**: per ogni giorno vale un solo file, quello con il periodo che finisce più tardi; a parità, l'ultimo caricato. Così il mandato del 10 sostituisce quello del 5 e il mensile sostituisce i giornalieri. Il 01/08/2026 è sia nel file di luglio sia in quello di agosto: vale agosto. Funzione di riferimento: `calcolo.scegli_mandati`.
- **Consegne, ritiri orario, ritiri pannello**: un file valido per giorno. Un nuovo file dello stesso giorno sostituisce il precedente.
- **Log e report**: sono file che crescono. A ogni caricamento si aggiornano tutte le righe che contengono; le righe che il nuovo file non ha più restano com'erano.
- **Forecast**: una riga per giorno; un valore nuovo per lo stesso giorno sostituisce il vecchio, e si tiene la data di caricamento.

Dal mandato si salvano tutte le righe e tutte le colonne (vedi `MANDATI_E3_formato.md`). Dei file consegne e ritiri **non** si salvano nomi e indirizzi dei destinatari: per le pagine bastano, per giorno e PDA, il numero di esiti, gli orari (primo, metà, 95%) e i conteggi per mezz'ora. L'originale resta comunque in archivio.

Il file Stato parco contiene anche i PIN delle carte carburante: se si usa, si leggono solo TARGA, PARK, VEICOLO, COMPAGNIA e il file non si mostra né si salva in chiaro.

## 5. Regole di calcolo

### 5.1 Rotte e volumi (dal mandato)

| Dato | Regola |
|---|---|
| Rotta (giro uscito) | riga con `gg > 0`, PDA diverso da 0, società Professional Solutions (codici 91 e 94). `gg = 0,5` vale una rotta |
| Dentro le rotte | taskforce (`TKS n`, PDA 970–997), dedicati clienti 900 e 950 (solo fino al 31/12/2026), city depot 8500 |
| Fuori dal 1/1/2027 (deciso da Alessandro il 30/12/2026) | dedicati clienti 900 e 950: li fa un camion già uscito. I loro ritiri restano nei volumi |
| Fuori dalle rotte | motrici di terzi 770, 775, 780 (società 92 e 93); riga della società (PDA 0) |
| Giorno operativo | giorno con almeno una rotta. I sabati lavorati contano |
| Affidate | `cons_affid`, somma di tutte le righe del giorno (anche dei terzi: sono 157 spedizioni in tutto il 2026) |
| Consegnate | `cons_fatte + cons_shop` (il GLS Point vale consegnato) |
| Performance | consegnate / affidate |
| Ritiri affidati | `rit_fatti + rit_non_fatti` |
| Media per rotta | volumi / rotte dello stesso insieme. Sempre rapporto di somme, mai media di medie |
| Media totale per rotta | (affidate + ritiri affidati) / rotte |

Con questa regola le rotte per mese sono uguali, 9 mesi su 9, alla tabella di Alessandro (gennaio 1.208 … settembre 1.566) e i giorni operativi pure. Ottobre 1.571 su 23 giorni, novembre 1.727 su 23. Vedi `dati_2026/rotte_per_mese_2026.csv`.

Il report giornaliero ha una sua colonna GIRI compilata a mano: è uguale al mandato solo 40 giorni su 240 (di solito il mandato ne ha una o due in più, perché conta i dedicati 900/950). In pagina vale il mandato; il numero del report si mostra solo al passaggio del mouse, come confronto.

### 5.2 Altri dati

| Dato | Fonte | Regola |
|---|---|---|
| Week | data | settimana ISO. Il 2026 ha 53 settimane |
| Forecast | tabella forecast | spedizioni previste per il giorno. Scostamento = affidate − forecast, anche in % sul forecast. Forecast 0 = giorno chiuso |
| Backlog 9002 | report giornaliero, colonna `9002` | com'è. Vuoto = non compilato, non zero |
| Malattie, ferie, permessi, altro | report giornaliero | com'è |
| % assenze | report giornaliero | valore / `TOT AUTISTI`. `TOT AUTISTI` è l'organico del giorno: indeterminati + determinati + malattie + ferie + permessi + altro |
| Presenti | log giornaliero | PDA distinti con una riga nel giorno |

Nel report i dati di presenze, mezzi e 9002 partono dal 24/03/2026; prima c'è solo la colonna GIRI.

### 5.3 Tipo di mezzo

Catena: **PDA del giorno → targa (log giornaliero) → tipo (anagrafica mezzi)**.

- L'anagrafica giusta è **quella dei mezzi che il sito ha già**, perché ha anche i mezzi resi. Il file Stato parco ha solo i 102 mezzi di oggi: usato da solo abbina il 100% delle rotte del 22/12 ma il 51% di aprile e il 12% di gennaio (prima del 17/03 non c'è nemmeno il log). L'elenco delle 100 targhe che mancano, con quante rotte hanno fatto, è in `dati_2026/targhe_da_classificare.csv`.
- I tipi sono cinque: FURGONE, ELETTRICO, CASSONATO, SPONDA, MOTRICE. In pagina si raggruppano in quattro, come nel report giornaliero: **Van** (furgone + elettrico), **Cassonati**, **Sponde**, **Motrici**. Verificato sul 22/12: 52 / 19 / 6 / 2, uguale al report.
- Se nel giorno l'autista ha cambiato mezzo vale quello del primo giro.
- Se la targa non si trova, si guarda la descrizione del PDA nel mandato (`200,Sponda P`, `330,Motrice`). È giusta 218 volte su 239 dove si può confrontare: va bene come ripiego, non come fonte.
- Se non si trova niente la rotta va nel gruppo **Non abbinato**, che si mostra sempre con il suo numero. Non si indovina e non si spalma sugli altri gruppi.
- I volumi delle motrici di terzi vanno nel gruppo **Terzi** (zero rotte).
- La somma dei gruppi è sempre uguale al totale: è un controllo da tenere acceso.

Quando il report giornaliero ha i mezzi usciti per tipo, la pagina li confronta con le rotte per tipo e segnala la differenza.

### 5.4 Tendenza e previsione della performance

- **Media 5 giorni**: performance degli ultimi 5 giorni lavorati da lunedì a venerdì, come rapporto di somme.
- **Tendenza**: media 5 giorni meno la media dei 5 giorni prima, in punti. Freccia su, giù o stabile (stabile entro ±0,5 punti).
- **Previsione**: per oggi e per i prossimi giorni che hanno il forecast, la media degli ultimi 5 giorni lavorati già noti.
- Fuori dalle medie: i sabati e i giorni con meno della metà delle rotte normali (scioperi; "normali" = mediana degli ultimi 20 giorni). Nel 2026 sono 11 giorni.

Quanto vale la previsione, provata su 215 giorni del 2026: sbaglia in media di **2,2 punti**; entro 2 punti nel 64% dei giorni, entro 1 punto nel 39%. Sono state provate anche: il giorno prima (2,4), la media a 10 giorni (2,3), lo stesso giorno della settimana (2,8), una retta sul carico per rotta (3,3). Nessuna fa meglio. Il carico per rotta non spiega la performance (correlazione −0,13), quindi il forecast dei volumi non migliora la previsione. In pagina la previsione va mostrata con il suo margine ("92% ± 2").

Funzione di riferimento: `calcolo.tendenza_previsione`.

## 6. Pagina "Controllo giornaliero GLS"

Una riga per giorno, la più recente in alto, filtro per mese e per settimana. I giorni futuri con forecast compaiono con forecast e previsione.

Colonne, nell'ordine:

| Colonna | Contenuto |
|---|---|
| Week | W52 |
| Data | 22/12/2026 |
| Giorno | lun, mar, mer, gio, ven, sab |
| Forecast | spedizioni previste; sotto, lo scostamento delle affidate in % |
| Rotte | rotte uscite dal mandato |
| Pacchi affidati | affidate |
| Media pacchi per rotta | affidate / rotte |
| Ritiri affidati | fatti + non fatti |
| Media ritiri per rotta | ritiri affidati / rotte |
| Media totale per rotta | (affidate + ritiri) / rotte |
| Backlog 9002 | dal report |
| Performance | consegnate / affidate, con semaforo |
| Tendenza | media 5 giorni e freccia |
| Previsione | per oggi e per i giorni futuri |
| Assenze | malattie · ferie · permessi (· altro) |

**Totale e mezzi.** La tabella parte sempre dal totale. Un interruttore "Dividi per mezzo" apre, sotto ogni giorno, le righe Van, Cassonati, Sponde, Motrici (e Non abbinato, Terzi se ci sono) con: rotte, pacchi affidati, media pacchi per rotta, ritiri affidati, media ritiri per rotta, media totale, performance. Forecast, 9002 e assenze esistono solo nel totale.

**Passaggio del mouse.**
- Sulle assenze: per ogni voce numero e % sull'organico del giorno ("Malattie 5 su 101 = 5,0%"), più presenti indeterminati e determinati.
- Sulle rotte: il numero GIRI del report e i presenti del log, per confronto.
- Sulla performance: consegnate, non consegnate, affidate.

**Semaforo della performance.** Come per le rotte Amazon, le soglie si calcolano sullo storico dell'ultimo anno: giallo sotto il valore in cui è finito il 30% dei giorni, rosso sotto quello del 10%. Sul 2026 sono 88,5% e 85,1% (mediana 90,1%).

**Righe di riepilogo.** Per ogni settimana e per ogni mese una riga con rotte, giorni operativi, volumi e medie (rapporto di somme). In alto la tabellina del mese: Mese, Rotte, Giorni operativi.

**Giorni senza dati.** Un giorno senza mandato mostra un trattino e un link alla pagina di caricamento, non zero.

Esempio vero, 22/12/2026: W52 · mar · forecast 5.435 (−20,7%) · rotte 79 · affidate 4.309 · 54,5 per rotta · ritiri 510 · 6,5 per rotta · totale 61,0 · 9002: 5 · performance 93,3% · media 5 giorni 91,9% · malattie 5, ferie 3, permessi 2, altro 12 su 101.
Divisione: Van 52 rotte, 3.097 pacchi (59,6 per rotta), 234 ritiri · Cassonati 19, 1.093 (57,5), 226 · Sponde 6, 94 (15,7), 32 · Motrici 2, 25 (12,5), 18.

## 7. Pagina "Giornata tipo dell'autista"

Scelta del periodo (default: ultimo mese chiuso) e del gruppo di mezzo (totale, poi i quattro gruppi affiancati o selezionabili).

Per ogni autista e giorno si calcolano:

| Orario | Fonte | Regola |
|---|---|---|
| Arrivo in magazzino (E1), partenza (U1), rientro (E2), fine giro (U2) | log | se ha fatto due giri: primo E1 e U1, ultimi E2 e U2. Valgono solo se ci sono tutti e quattro e sono in ordine |
| Prima consegna | consegne | primo esito del giorno |
| Metà consegne | consegne | ora in cui ha chiuso metà degli esiti |
| Fine consegne | consegne | ora in cui ha chiuso il 95% degli esiti. Non l'ultimo: a novembre il 52% dei furgoni ha uno o due esiti chiusi in sede dopo il rientro |
| Primo e ultimo ritiro | ritiri orario + pannello | il ritiro ha la zona, non il PDA: la zona si lega al PDA con il pannello dello stesso giorno, solo se quel giorno la zona è di un solo PDA. Nel 2026 si lega l'85% degli esiti |

La giornata tipo è la **mediana** di ogni orario sulle giornate del periodo (da lunedì a venerdì), più tre durate: carico (U1 − E1), in giro (E2 − U1), giornata (U2 − E1). Accanto a ogni gruppo va scritto su quante giornate è calcolato.

Grafico: una fascia oraria orizzontale per gruppo, con i tratti carico → viaggio → consegne → ritiri → rientro → chiusura, e sotto la curva degli esiti per mezz'ora (consegne e ritiri, in quota sul totale).

Esempio vero, novembre 2026, totale (1.637 giornate): arrivo 09:10, partenza 09:56, prima consegna 10:31, metà 12:26, fine consegne 15:46, primo ritiro 13:38, ultimo ritiro 16:41, rientro 17:00, fine 17:19. Carico 44 minuti, in giro 7 ore e 8 minuti, giornata 8 ore e 12 minuti. Le motrici chiudono le consegne alle 14:04 e poi fanno ritiri fino alle 17:26.

Funzioni di riferimento: `calcolo.giornate_autista` e `calcolo.giornata_tipo`. Valori per mese in `dati_2026/giornata_tipo_2026.json`.

## 8. Confronto con l'anno precedente (dal 2027)

- Il confronto è tra **stessa settimana ISO e stesso giorno della settimana**, non tra stesse date: il martedì della W10 2027 con il martedì della W10 2026. Con le date uguali si confronterebbe un lunedì con una domenica.
- In ogni riga del 2027: differenza e % rispetto all'anno prima per rotte, pacchi affidati, ritiri affidati, media per rotta, e differenza in punti per la performance. Se nell'anno prima quel giorno non è operativo (festa, sciopero) si scrive "n.d.".
- Nelle righe di riepilogo di settimana e mese lo stesso confronto, settimana con settimana e mese con mese.
- Nella giornata tipo: stesso periodo dell'anno prima, in trasparenza sotto.
- Il 2026 ha 53 settimane: la W53 non ha un confronto nel 2027.
- Per questo lo storico 2026 va caricato tutto subito. I mandati ci sono da gennaio a novembre più il 22/12; di dicembre manca il mensile.

## 9. Dati da salvare (minimo)

| Tabella | Chiave | Contenuto |
|---|---|---|
| file caricati | id | originale, hash, tipo, giorni coperti, stato, chi, quando |
| mandato righe | file, data, società, PDA | le 44 colonne del mandato |
| mandato valido per giorno | data | quale file vale |
| consegne per giorno e PDA | data, PDA | esiti, consegnate, prima, metà, 95%, conteggi per mezz'ora |
| ritiri per giorno, PDA e zona | data, PDA, zona | affidati, fatti, non fatti (pannello); orari degli esiti (orario) |
| log | data, PDA, giro | autista, targa, zona, E1, U1, E2, U2, km |
| report giornaliero | data | le colonne del report |
| forecast | data | valore, quando è stato caricato |
| mezzo per rotta | data, PDA | targa, tipo, gruppo, da dove viene l'abbinamento |

I numeri della pagina si ricalcolano da queste tabelle; non si salvano medie già fatte.

## 10. Prove di accettazione

1. `python3 riferimento/prova.py` finisce con `TUTTO OK` (lettori, calcolo, giornata tipo sui file di `esempi/`).
2. Caricati i 12 mandati del 2026, rotte e giorni operativi per mese sono quelli di `dati_2026/rotte_per_mese_2026.csv`.
3. Ogni giorno del 2026 dà i numeri di `dati_2026/controllo_giornaliero_2026.csv` (le colonne che dipendono dal mezzo cambiano quando l'anagrafica del sito abbina più targhe: allora deve scendere "Non abbinato", non cambiare il totale).
4. Quattro dei cinque file di `esempi/casi_difficili/` si caricano senza errori, con le anomalie contate come in `valori_controllo.json`; il quinto, `ritiri orario 13.05.26.txt`, viene rifiutato con il messaggio della stampa sbagliata.
5. Caricando due volte lo stesso file il secondo viene riconosciuto come già caricato.
6. Caricando `E3_A_221226.txt` e poi un mensile di dicembre, il 22/12 passa al mensile e il giornaliero resta in archivio come sostituito.

## 11. Scelte fatte e punti aperti

Scelte fatte senza conferma di Alessandro (si cambiano in un punto solo):

1. 9002, malattie, ferie e permessi si leggono dal file REPORT GIORNALIERO caricato, non da un modulo sul sito.
2. "Ferie/ROL" = colonna FERIE; "altri permessi" = colonna PERMESSI; la colonna ALTRO si mostra a parte perché contiene anche cose che non sono assenze (il 22/12: 12, con nota "4 Florin + 4 affiancamenti").
3. Tendenza e previsione come al punto 5.4.
4. Quattro gruppi di mezzi come nel report; l'elettrico sta nei Van.
5. Confronto con l'anno prima per settimana e giorno della settimana.

Punti aperti:

1. Manca il mandato mensile di dicembre 2026.
2. Le 100 targhe da classificare, se l'anagrafica del sito non le ha tutte.
3. Per ogni stampa, da quale menù del gestionale GLS si scarica: va scritto nella pagina di caricamento, lo sa Alessandro.
