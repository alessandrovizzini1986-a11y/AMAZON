---
title: "Costi del personale a fine mese"
order: 15
category: "Soldi"
updated: "2026-12-26"
---

A fine mese il sito stima quanto costa il personale delle sette station (DER1, DER2, DLO2, DLO4, DLO5, DLZ2, DVN1), prima che arrivino le fatture. Si fa tutto nella sezione **Costo del personale Amazon**. A metà mese c'è anche la stima parziale, con GLS: è il primo capitolo qui sotto.

Le popolazioni sono due:

- **STD** (somministrati Adecco): costo di **competenza del mese M**. Si confronta con la fattura **ADIT di M**, che arriva circa 5 settimane dopo.
- **SIC** (dipendenti interni): costo del mese M = **busta pagata il 27 di M**: base CDL del mese + istituti, assenze e ferie godute dei tracking del **mese prima** (M-1), perché si pagano un mese dopo. Si confronta con i **Costi del personale PS** di M. Le stime SIC salvate prima del 04/12/2026 erano la busta del mese dopo: il sito le legge ancora così.

Il sito legge i file **nel tuo browser** e tiene i risultati e solo le righe che servono. I tracking vanno nell'archivio delle Presenze, se puoi caricarli; se no restano solo in questo browser. Gli altri file che trascini restano su questo PC e, per 90 giorni, nell'archivio del sito. Il sito non fa nessuna chiamata a servizi esterni.

### A metà mese: la stima parziale ([/costi/meta-mese](/costi/meta-mese))

Il **terzo lunedì del mese**, dopo la [Verifica tracking](/vademecum/13-presenze), si stima quanto costerà il personale a fine mese. Il sito conta le ore dai tracking e prepara il foglio del mese per il file **Stima Costi_.xlsx**, quello che si allega alla mail mensile.

**Cosa serve**

| File | Dove si trova |
|---|---|
| Tracking SIC e STD delle 7 station, già verificati | Sono già nell'archivio se tu o un collega avete fatto la Verifica tracking. Se ne manca uno si carica in [Presenze Amazon → Archivio file](/presenze/archivio) |
| Presenze GLS del mese, **solo il file Delivery** | `Adecco › IT_ADECCO-Outsourcing_OPS-Industrial-Logistic - GLS - CASTEL MAGGIORE › 04-PRESENZE`, file `GLS Castel Maggiore - Presenze MESE_ANNO_Delivery` |

**I passi**

1. Scegli il **mese** e guarda il riquadro **Cosa serve**: deve dire «Tracking 14 su 14» (7 SIC e 7 STD). Se ne manca uno dice quale, con il collegamento a Presenze Amazon → Archivio file: quando torni, la pagina rilegge l'archivio da sola.
2. Trascina il file **presenze GLS Delivery**. Se qualcuno l'ha già caricato e puoi vederlo, si apre da solo: controlla la data. Il file Magazzino viene rifiutato: per ora non serve.
3. In **Stima fino al giorno** scrivi l'ultimo giorno che i tracking coprono per intero, di solito la domenica appena passata. Non la data di oggi.
4. Premi **Calcola la stima al …**. Escono i tre totali (Amazon SIC, Amazon STD, GLS) e le ore per station. Se compare **Stima incompleta**, manca un file: aggiungilo e ricalcola.
5. Premi **Scarica il foglio Nov_26** (il nome è quello del mese): è un Excel con un solo foglio, con gli stessi colori e le stesse formule dei mesi precedenti.
6. Copialo nel file storico: tasto destro sulla linguetta → **Sposta o copia** → scegli `Stima Costi_.xlsx`, **(sposta alla fine)**, spunta **Crea una copia**. Il file è in `Adecco › IT_Amazon Last Mile - General › 01. Costi › Costi › 04_Costo personale › Stima costi Annalisa`.

**Come si legge il foglio**

| Riga del foglio | Da dove viene |
|---|---|
| STANDARD | Riga Standard nei giorni feriali |
| MAGGIORAZIONE 50% | Riga Standard di domenica o festivo, patrono della station compreso |
| SUPPLEMENTARI 18% / 65% | Riga Supplementare: feriale / domenica o festivo |
| STRAORDINARI 30% / 65% | Riga Straordinario: feriale / domenica o festivo |
| TRASFERTE ORD / DOM | Giorni con più di 4 ore lavorate: feriali / domenica. Ai dispatcher dipendenti non si conta |
| Ferie, ROL, ExFest e Malattie | Ore ÷ 8 = giornate |

Un festivo infrasettimanale lavorato come **6° giorno** non va al 50% ma al **65%**.

**I conti**

- Costo di una riga = ore × costo orario. Il costo orario si può cambiare dalla pagina, ma vale solo su quel PC: finché è cambiato la pagina lo dice, con il pulsante **Rimetti i costi di partenza**. Le trasferte seguono le tariffe del sito.
- **Mese intero = totale ÷ giorno della stima × giorni del mese.** I giorni del mese li mette il sito.
- Nel totale **SIC** entra solo la parte variabile, dalla Maggiorazione 50% alle trasferte: lo Standard dei dipendenti no. Nel totale **STD** entrano tutte le righe. Il totale **GLS** somma dipendenti e somministrati.

Per impararlo passo per passo c'è il corso **La stima di metà mese** in [Corsi](/corsi).

### Il giorno di chiusura ([/costi/fine-mese](/costi/fine-mese))

1. Scegli il **mese** e guarda il riquadro **Cosa serve**:
   - i 14 tracking del mese (7 STD e 7 SIC) nell'archivio, gli stessi del modulo Presenze (arrivano anche quelli caricati da un altro PC): se ne mancano, dice quali e ti porta a [Presenze Amazon → Archivio file](/presenze/archivio), dove si caricano. Quando torni la pagina rilegge l'archivio da sola;
   - il controllo Zucchetti di fine mese fatto;
   - l'anagrafica CDL con al massimo 3 mesi;
   - l'ADIT del mese prima caricato, da cui si prendono le tariffe STD.
2. Premi **Calcola costi**. Escono due tabelle per station più il totale:
   - **STD competenza M**: ore per voce (MAGG50, STR65 e SUPP65 sono le ore di domenica o festivo della station), trasferte, voci non da tracking (festività, ferie godute, carenza, CTRB, altro, MOG) e teste;
   - **SIC costo di M (busta del 27/M)**: base CDL di chi è nel tracking di M, poi istituti, assenze e ferie godute presi dai tracking di M-1 (il sito li cerca da solo nell'archivio), totale. Dice quanti CDL sono stimati (persona senza CDL in anagrafica = media del suo contratto nella station) e quante persone non c'erano il mese prima (assunti: solo la base). Se manca il tracking SIC di M-1 di una station, un riquadro rosso lo dice.
3. Leggi i **controlli rossi**:
   - ore lette diverse dalla riga Totali del file;
   - ore stima/ADIT fuori 0,85–1,15;
   - ore del mese fuori 0,7–1,4 rispetto al mese prima;
   - trasferte scritte a mano;
   - settimane oltre il tetto CCNL (42 h dal 1/6/2026);
   - Accordo di domenica.
   
   Le ore Accordo 39-44 h si vedono ma **non si valorizzano**. Ai dispatcher la trasferta non si paga mai, anche se il tracking la segna.
4. **Salva la stima dei somministrati** e **Salva la stima dei dipendenti**: il mese entra nell'indice [/costi](/costi).
5. **Copia il testo per Teams**: la tabella per station con i totali e i 3 avvisi principali è già negli appunti, incollala nella chat.
6. I permessi **ZTL di Rimini e Cesena** del foglio F.O. si leggono dal file salvato in [Telepass del mese](/carburante-telepass/telepass): si carica lì, una volta.
7. **Scarica il calcolo in Excel**: è il file `Stima_AMZ_MM_AA.xlsx`. Contiene la pagina con le formule, Rettifiche, Parametri, i fogli DWH e i Festivi; si può ricontrollare cella per cella.

### Quando arrivano ADIT e Costi del personale ([/costi/consuntivo](/costi/consuntivo))

1. Trascina la fattura ADIT (`MMAA_Doc._emessi_ADIT_STD-SL_*.xlsx`) o i Costi del personale PS (`Costi_del_Personale_PS_MMAA_*.xlsx`): il sito li riconosce dal contenuto. Controlla l'anteprima e salva. Per il payroll verifica il **mese di paga**: lo stesso file ha dentro Amazon (CDC 5569) e GLS (CDC 5565), l'anteprima mostra i due totali separati e il sito li salva tutti e due. Se nel file una delle due parti non c'è lo dice, e quella già salvata resta com'era. Vale anche per l'**ADIT**: dal 29/12/2026 il sito salva pure le righe di **GLS Bologna** (CDC 5565, progetto «GLS - Servizi di distribuzione Bologna»), separate da Amazon. I mesi salvati sono in «Costo vero, mese per mese».
2. Scegli il mese e leggi le differenze, station per station:
   - **STD**: stima M contro ADIT M, con la differenza divisa in tariffe, ore, trasferte, voci non da tracking, voci non modellate e residui di altri mesi;
   - **SIC**: la paga del 27 di M+1 contro la stima di quella busta (stima SIC di M+1).
   
   Colori: entro ±5 % verde, entro ±15 % giallo, oltre rosso. **Salva il confronto dei somministrati** (o **dei dipendenti**) lo conserva.
3. **Rifai i coefficienti dei dipendenti** ricalcola: €/h di straordinario, supplementare, domenica e malattia, carenza e moltiplicatore oneri. È la media degli ultimi 3 mesi di paga e vale dal mese successivo. Fa vedere prima e dopo: **Usa questi coefficienti** si preme **solo se il titolare conferma**.

### Costi delle persone, il file CDL ([/costi/parametri](/costi/parametri))

- Aggiornala **ogni volta che HR la manda** (`DB_CDL_base_MMAA_AmazonGLS_BO.xlsx`, foglio `SIC Amazon TR`). Ogni caricamento è una nuova versione e l'anteprima mostra entrati, usciti e CDL cambiati. Se ha più di 3 mesi, il sito lo dice in testa alla pagina.
- Nella stessa pagina ci sono:
  - le **tariffe trasferta per data**: 22,50 € dal 1/1/2026, 23,50 € dal 1/1/2027, 24,00 € dal 1/6/2027; la domenica +7,00 €. Un avviso compare 60, 30 e 7 giorni prima di ogni cambio;
  - i **coefficienti con storico**;
  - i **festivi**: nazionali, 24/12 e 31/12, e il patrono di ogni station.

### GLS Castel Maggiore ([/costi/gls](/costi/gls), GLS → Costo del personale GLS)

L'appalto GLS (CDC **5565**) è **open book**: ogni mese si fatturano a GLS i costi del mese prima più le percentuali del contratto. Le ore non vengono dai tracking ma dal **file presenze di Castel Maggiore** compilato in sede.

1. Trascina insieme nella pagina: le presenze di Castel Maggiore del **mese** e del **mese prima** e il **DB_CDL_base** (il sito legge il foglio **SIC GLS BO**). Il **Costi del personale** del mese non va trascinato qui: si carica in [Consuntivo](/costi/consuntivo), che salva anche la parte GLS. Le presenze già caricate da qualcuno (qui, in Presenze GLS o in Metà mese) si aprono da sole, se puoi vederle: la pagina dice chi le ha caricate e quando. Se il file si ferma prima della fine del mese (per esempio quello della stima di metà mese) lo dice: i costi uscirebbero più bassi del vero, e va trascinato quello completo. Il sito riconosce i file dal contenuto; quelli che trascini restano 90 giorni nell'archivio del sito, dove li vedono chi li ha caricati, il titolare e chi sceglie lui. Se un mese il Costi del personale non è stato caricato in Consuntivo, si può ancora trascinare qui: la parte GLS si conserva per il mese della pagina, e se il nome del file non dice il mese, o ne dice un altro, il sito te lo chiede prima.
2. **Busta SIC pagata il 27**: CDL dei SIC attivi nel mese + variabili del mese prima (trasferte, straordinari, festività non godute, malattia netta della carenza, assenze non pagate, ferie/ROL/ExF godute). Stesse regole e parametri di Amazon. Su settembre 2026 la stima (circa 297.900 €) era a +2,2 % dal payroll vero (291.633 €). La trasferta GLS è 25 € al giorno, anche la domenica (che non si lavora). Se il payroll del mese c'è, nel F.O. va la busta vera.
3. **STD**: ore degli STD del file presenze × tariffe ADIT (oggi quelle Amazon: le righe GLS dell'ADIT il sito le salva dal 29/12/2026, ma la stima non le usa ancora).
4. Scarica i fogli **MM_AA** e **MMAA_ft** per il file **GLS_Costi_F.O.** e il foglio **GLS_MMM_AA** per **Stima_Costo_personale**, e spostali nei tuoi file con *Sposta o copia*.
   - Nel foglio F.O.: P60 = busta del mese − accantonamenti del mese prima + accantonamenti del mese; P61 = stima STD; danni a forfait (4.050 €/mese); P71 = totale del foglio _ft.
   - Nel foglio _ft: costo del lavoro, mezzi e carburante dal foglio F.O. del **mese prima**, pedaggi da **due mesi prima**; voci b e c = persone **attive** nell'anagrafica del file presenze × 129,25 € e × 37,42 €; poi 7 % di struttura e 6,5 % di margine.
5. **Badgebox (timbrature)**, cioè chi timbra e chi no: si controlla in [Presenze GLS](/presenze/gls), non qui. Il sito tiene solo il gruppo *GLS - Castel Maggiore (BO)* e segnala chi lavora nel file presenze ma non timbra mai, i giorni lavorati senza ore Badgebox, gli scarti oltre 8 ore nel mese e le timbrature dispari. Scarica la tabella e mandala al referente di sede: il costo si calcola comunque dal file presenze.

Gli **extra costi** (autisti Amazon mandati su GLS nei picchi) non entrano nel F.O. GLS né nell'open book: si fatturano a GLS a parte, dopo la sua autorizzazione. Il patrono di Castel Maggiore è il **30 novembre**.
