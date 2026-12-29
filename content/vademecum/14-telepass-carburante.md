---
title: "Telepass e gasolio"
order: 14
category: "Soldi"
updated: "2026-12-29"
---

Ogni mese i pedaggi, l'Area C e i parcheggi dei furgoni (**Telepass**) e i rifornimenti con le carte carburante (**Q8**) vanno messi nella station giusta (DER1, DER2, DLO2, DLO4, DLO5, DLZ2, DVN1), in GLS o nella SEDE. Si fa tutto dal sito, nel gruppo **Soldi** del menu: il Telepass in **Telepass e Area C**, il Q8 in **Gasolio**. Trascini il file, guardi l'anteprima, lo salvi e scarichi l'Excel del mese, già nel formato che usa il titolare.

Con **Salva il Telepass di …** e **Salva il gasolio di …** il sito tiene i totali per station; per il Q8 anche i rifornimenti uno per uno, per il Telepass anche gli accessi Area C con giorno e targa. I file che trascini restano su questo PC e, per 90 giorni, nell'archivio del sito.

**Quando**: a inizio mese, sul mese appena chiuso (Telepass e Q8 sono due file separati). Quali mesi sono fatti lo vedi in [/carburante-telepass](/carburante-telepass).

### Passo 1 — Fuel card e Telepass aggiornati ([/carburante-telepass/anagrafiche](/carburante-telepass/anagrafiche))

La station di ogni riga dipende da due elenchi: la **mappa Telepass** (dispositivo → station) e il **censimento fuel card** (PAN della carta → DS e appalto AMZ/GLS).

1. Aggiornale **ogni volta che arriva una mail** di nuovo dispositivo, nuova carta, carta riemessa o cambio station, e comunque prima di caricare il mese.
2. Trascina `TBusiness_carica_veicoli.xlsx` (il sito legge il foglio `TELEPASS FINALE`) e/o il censimento `AAMM_Censimento_fuel_card.xlsx` (foglio `Carte Q8 Flotte`).
3. Leggi cosa cambia: **nuovi**, **cambiati** (con l'elenco), **uguali**, **spariti**. Se torna, premi **Conferma e salva**. Gli spariti non si cancellano: restano in tabella segnati "non più nel file" e non si usano più.
4. Per un cambio singolo (per esempio un Telepass passato da DLO2 a DLO4) puoi usare **Modifica** sulla riga: cambi station o DS e aggiungi una nota. Ogni modifica resta scritta in «Chi ha fatto cosa».

Le carte con **DS vuoto o "Da verificare"** sono evidenziate in giallo: vanno sistemate prima di caricare il file di Q8.

### Passo 2 — Telepass ([/carburante-telepass/telepass](/carburante-telepass/telepass))

1. Scarica il CSV: portale **Telepass Business → Transazioni → Esporta CSV**. Il nome cambia ogni volta (`_lista_transazioni_<data>_<ora>.csv`): non importa, il sito lo riconosce dal contenuto e legge il mese dalla colonna Data.
2. Trascinalo nella pagina. Nell'anteprima controlla: mese, numero di transazioni, totale e la griglia **station × settimana**.
3. Guarda il riquadro **Da guardare prima di salvare**:
   - **dispositivi non mappati** (NON MAPPATO): manca il dispositivo nella mappa → aggiungilo in TBusiness_carica_veicoli, ricarica l'elenco e rifai il mese;
   - **ricondotti a GLS - CASTEL MAGGIORE**: nella mappa la STATION non è standard (es. un nome di persona); la regola li porta a GLS - CASTEL MAGGIORE, è normale, ma segnalali al titolare se compaiono nomi nuovi;
   - **righe fuori dal mese**: il CSV contiene giorni di un altro mese; restano nel file ma controlla di aver scaricato il periodo giusto.
4. Sotto la griglia c'è il riquadro **Pedaggi, Area C e altro per station**: lo stesso totale diviso per voce (gli RMPP del mese stanno nei pedaggi). Serve a vedere il costo dell'Area C del mese senza aspettare la contabilità.
5. Premi **Salva il Telepass di …** e poi **Scarica in Excel** (`MM_Telepass_<Mese>_<AAAA>.xlsx`). Salvando, il sito tiene anche l'elenco degli accessi Area C del mese (giorno e targa: l'Area C si paga una volta al giorno): il riepilogo mese per mese è in [/carburante-telepass/area-c](/carburante-telepass/area-c).

### Passo 3 — Q8 ([/carburante-telepass/q8](/carburante-telepass/q8))

1. Scarica l'export: portale **Q8 Flotte → Transazioni → Esporta Excel**.
2. Trascinalo nella pagina. Il sito tiene solo le carte con Identificativo **AMZ** o **GLS** e scarta le altre (LOR, SMA, GRA…: non sono nostri appalti), mostrandone il conteggio.
3. Guarda il riquadro **Da guardare prima di salvare**:
   - **carte non censite** (NON CENSITA): la carta non è nel censimento o non ha DS → aggiorna il censimento e rifai il mese;
   - **abbinate per Identificativo**: il PAN non è censito ma esiste un'altra carta con lo stesso Identificativo (carta riemessa: cambia il PAN, resta AMZxxx) → la DS è presa da quella carta; aggiungi il nuovo PAN al censimento.
4. Scegli per quale station vuoi il giornaliero nel foglio Recap (di base GLS), premi **Salva il gasolio di …** e poi **Scarica in Excel** (`MM_Transazioni_<Mese>_<AA>_Q8.xlsx`).

5. Salvato il file, il sito guarda da solo le **tessere usate in modo strano** e avvisa il titolare. Le trovi in [/carburante-telepass/tessere](/carburante-telepass/tessere).

**Tessere da controllare**: il sito segnala una tessera quando è usata in un giorno in cui la station non ha lavorato (Amazon o GLS), quando è usata tra le 22 e le 5, o quando di sera, dalle 21, va a un distributore dove non era mai andata. Nella pagina si sceglie la station e il tipo di problema. È un segnale, non una prova: prima si chiede alla station chi aveva la tessera. L'avviso parte quando si carica il file: se lo carichi ogni settimana, arriva prima.

**Ogni giorno, senza scaricare il file.** In testa alla pagina c'è il preferito «FleetDSP – Gasolio Q8»: si trascina una volta nella barra dei preferiti. Poi ogni giorno si entra nel portale delle carte Q8 e lo si preme lì. Si apre una finestra del sito che prende i rifornimenti del mese fino a oggi e li salva, e aggiorna l'elenco delle carte: quelle nuove, quelle bloccate e quelle tornate attive. Se Q8 dà un file diverso da quello chiesto il sito non salva niente e lo dice. Il preferito legge e basta: password e codici restano nel browser. Una carta nuova senza station va completata in Fuel card e Telepass.

### Passo 4 — Consegna

1. Manda al titolare i due Excel del mese.
2. Il foglio **ztlrimini** si riempie da solo se nel sito è stato caricato il file `TARGHE_ZTL_RIMINI_CESENA.xlsx` (in Telepass del mese: si carica una volta e resta salvato, va ricaricato quando si aggiungono permessi). Ci finiscono i permessi con **data di richiesta nel mese**; il loro importo (colonna NOTE) va nella colonna ZTL del foglio PVT, su DER2. Il foglio **RMPP** si riempie allo stesso modo dal file `RMPP_<MESE>_<AA>.xlsx` caricato nella pagina Telepass (il mese si legge dal nome del file; si possono trascinare più mesi insieme, e ricaricare un mese lo sostituisce). Il costo va nel **mese del file**, non nella data del passaggio; l'importo è IMPORTO DOVUTO (se vuoto: importo + spese − versato) e finisce nella colonna RMPP del PVT per station. Le righe con una DS che non è una nostra station (`#N/D`, vuota) non vengono sommate: la pagina le elenca. Salvando il Telepass del mese, gli RMPP entrano nel costo Telepass del mese.
3. In [/carburante-telepass](/carburante-telepass) il mese deve risultare "fatto" per Telepass e Q8.

**Cosa c'è negli Excel**

| File | Fogli | Note |
|---|---|---|
| Telepass | tabella **Toll** (una riga per transazione, colonna STATION, WEEK), **PVT** (somma Importo per station e settimana, con RMPP, ZTL e TOTALE), **ztlrimini**, **RMPP**, **Voci** (pedaggi, Area C e altro per station), **Area C** (un accesso per riga: giorno, targa, 7,50 €), **Anomalie** | gli importi sono negativi come nel CSV; TOTALE = −Totale + RMPP + ZTL |
| Q8 | **Recap** (Imp. Scontato no IVA per station e settimana + giornaliero della station scelta), tabella **Q8_** (una riga per rifornimento, colonne STATION, AMZ, WEEK), **Anomalie** | le griglie sono a formule: se il titolare vuole la pivot la aggiunge lui |

### Mesi elaborati fuori dal sito ([/carburante-telepass/storico](/carburante-telepass/storico))

Per i mesi lavorati a mano (prima del sito, o in emergenza) trascini i file già elaborati: **Q8** con la colonna STATION su ogni transazione e **Telepass** con il foglio **PVT**. Anche tanti mesi insieme. Il sito legge mese, totali per station e settimana e li confronta con quello che ha già: i mesi già presenti sono deselezionati e li salvi solo se vuoi che valga il file. Salvando, il mese vale in Rimborsi, nel foglio F.O. e nello stato del mese, come se l'avesse elaborato il sito.

**Regole fisse**

- Il tipo di file e il mese si capiscono dal **contenuto**, mai dal nome.
- La STATION è un **valore** preso dalle anagrafiche del momento: l'Excel del mese resta storico anche se dopo la mappa cambia. Rifare un mese vecchio con gli elenchi di oggi può dare station diverse: è normale.
- Quello che non torna **non si corregge nell'Excel**: si aggiornano gli elenchi e si rifà il mese.
- Le settimane sono quelle di WEEKNUM di Excel (la settimana inizia di domenica).
- **Area C (pagamento con targa) → DLO4**: tutte le transazioni Telepass con Pagamento = "Targa" (gli accessi Area C Milano) vanno a **DLO4**, qualunque sia il codice dispositivo, e l'importo è sempre **−7,50** (i −4,50 diventano −7,50). Lo fa il sito da solo e lo dice nel riquadro «Da guardare prima di salvare», con il numero di righe e di importi corretti.

### Tessera Telepass smarrita o rubata

1. Manda una mail a **assistenzabusiness@telepass.com**.
2. Scrivi il **numero del dispositivo** (il codice che trovi in [Anagrafiche](/carburante-telepass/anagrafiche)) e se serve un **dispositivo in sostituzione**.
3. Telepass blocca la tessera e manda quella sostitutiva.
4. Quando arriva la tessera nuova, aggiorna la mappa dei dispositivi (TBusiness_carica_veicoli) e ricarica l'elenco: altrimenti i pedaggi della tessera nuova risultano NON MAPPATO.

**Escalation**

- STATION non standard nuova nella mappa, carte senza DS che non sai attribuire, dispositivi non mappati che non trovi in TBusiness → al titolare.
- Un file che il sito non riconosce → al titolare, con il messaggio di errore.
