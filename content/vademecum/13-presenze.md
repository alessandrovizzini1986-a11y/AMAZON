---
title: "Controlli presenze Amazon"
order: 13
category: "Persone"
updated: "2026-12-26"
---

Il **controllo presenze** confronta i tracking delle station con quello che vede Amazon (e, a fine mese, con Zucchetti). Serve a intercettare **prima della chiusura payroll** trasferte pagate non dovute, giornate lavorate non registrate nel tracking e autisti nel tracking che Amazon non ha visto lavorare. Si fa tutto dal sito, in **Presenze Amazon**: trascini i file, il sito fa i conti e prepara i messaggi per le station.

I file stanno nell'archivio del browser e vanno **anche sul sito per qualche settimana**: chi apre le Presenze da un altro PC (per esempio il titolare che guarda il lavoro della stagista) li trova già pronti, senza ricaricarli. Un file resta sul sito finché serve ai controlli: un file di novembre fino al 15 gennaio, poi si cancella da solo. In Archivio la colonna **Sul sito** dice chi l'ha caricato e fino a quando resta; **Togli** lo toglie anche agli altri PC.

**Frequenza**: ogni lunedì sui giorni fino alla domenica precedente; entro il 25 del mese sul periodo 1–25 per i parziali; a inizio mese il controllo di fine mese sul mese chiuso.

### Passo 1 — Archivio file ([/presenze/archivio](/presenze/archivio))

1. I pacchi di Amazon li porta il [giro del portale](/portale-amazon): non serve scaricare niente. Solo se un giorno manca: portale logistics.amazon.it → Performance → Addetti alla consegna → station e giorno (o intervallo di date) → Download. Il nome va bene così com'è; va bene anche un CSV unico con la colonna Station.
2. Prendi i tracking del mese: uno dei dipendenti (**SIC**) e uno dei somministrati (**STD**) per station. Non serve aprirli né copiarli.
3. A fine mese prendi anche i 7 export **Zucchetti** (`Amazon_<AAAA>_<MM>_<Città>_….xlsm`).
4. Trascina tutto insieme nella zona grigia. Il sito riconosce da solo tipo, station e mese di ogni file; se un file non va, lo dice subito con il motivo (foglio del mese non trovato, riga "Tipo" assente, station non nel nome) e carica gli altri. Poi apri **Cosa c'è e cosa manca, giorno per giorno**: blu = i pacchi li ha portati il giro, verde = c'è il CSV, rosso = giorno passato senza pacchi. Accanto c'è scritto quali tracking e quali Zucchetti mancano.

### Passo 2 — Verifica tracking ([/presenze/verifica](/presenze/verifica))

È il controllo da fare ogni lunedì e il primo del mese. Mette insieme tutto: chi ha lavorato davvero (tracking contro Amazon), i 6 giorni, le ore nella riga giusta secondo CCNL e Accordo. Ne esce un solo elenco di **richieste per le station**.

1. Scegli il **mese** e **fino al** (di base l'ultima domenica: le settimane si controllano intere, da lunedì a domenica).
2. Premi **Fai la verifica**. Il riquadro "Cosa ho letto" dice, station per station, se ci sono i due tracking, quello del mese prima e per quali giorni mancano i pacchi di Amazon: in rosso quello che manca.
3. Scegli una station, premi **Copia il messaggio**, incollalo in Teams e poi **Segna come chieste**.
4. Quando la station risponde e corregge il tracking, metti **OK, chiusa** (e la risposta nella Nota).
5. Ricarica i tracking corretti e rifai la verifica: le righe sistemate diventano "Sparita da sola", gli OK restano OK, compaiono solo le novità. Il primo del mese basta aggiungere i tracking degli ultimi giorni: non rifai niente da capo.
6. **Scarica in Excel** quando ti serve il file: è leggero, senza formule. Puoi cambiare lo Stato anche lì e ricaricarlo con **Carica l'Excel con gli stati** (non toccare la colonna Chiave; l'Excel può solo far avanzare una riga, mai riportarla indietro).

| Tipo di richiesta | Cosa vuol dire |
|---|---|
| 7 o più giorni di fila | Violazione: il massimo è 6. Si vede anche a cavallo del mese se c'è il tracking del mese prima. Avvisa subito il titolare |
| Straordinario prima delle 39 ore | Lo Straordinario parte solo dopo 39 ore di Standard nella settimana (Standard e Supplementare per i part time): le ore scritte nella riga Accordo non contano per arrivare a 39. La riga Accordo **non compilata non è un errore**: se lo Standard è a 39, le ore dopo possono stare nello Straordinario (deciso il 24/11/2026). Resta un errore l'Accordo di domenica. Un'eccezione: le ore oltre l'**ottava lavorata nello stesso giorno** possono stare in Straordinario anche se la settimana è sotto le 39 (tipico dei part time) |
| Assenza segnata senza le ore | Nella riga RIPOSO c'è la sigla di un'assenza (F, ROL, EXF, M, I) ma nella riga dell'assenza non ci sono ore. Le ore servono solo se quel giorno la persona doveva lavorare **da contratto**, e il tracking non dice quali sono i giorni di contratto. Per questo si chiede solo ai **tempo pieno** che nella settimana hanno meno di 5 giorni tra lavorati e assenze con le ore. **Non si chiede** a MOG e part time, né di domenica o nei festivi (deciso il 25/11/2026 dopo le risposte delle station). Per i part time la sigla conta lo stesso verso le 39 ore |
| Standard oltre le ore di contratto | Full time oltre 39 ore, o part time oltre le sue ore, nella riga Standard. Per chi non è part time le ore in più vanno **tutte in Straordinario**, non divise con l'Accordo: se da lunedì a sabato ci sono già 39 ore, la domenica va tutta in Straordinario. **A DER2 i controlli sul Supplementare non si fanno**: lì i part time sono gestiti come MOG, quindi né «Standard oltre le ore del part time» né «Supplementare su un non part time» |
| Supplementare su un non part time | Il Supplementare è solo per i part time |
| Ore e assenze: troppe nella settimana | Ore lavorate più assenze ben oltre una settimana piena: una delle due è sbagliata |
| Straordinario oltre 12 h in settimana | Limite del CCNL e dell'Accordo. Lo Standard oltre 8h24 in un giorno **non si segnala più** (deciso il 24/11/2026) |
| +1, −1, H, A, ORE | Gli stessi del controllo con Amazon (tabella dei simboli più sotto). L'**ACC** (Accordo di domenica dei somministrati) nella Verifica tracking non compare più tra le richieste: lo controlla il titolare (deciso il 24/11/2026) |

Nel conto delle 39 ore entrano anche le **assenze non retribuite** (sciopero, permesso non retribuito, assenza ingiustificata): non si pagano, ma il giorno conta. Per questo, in una settimana con ferie o sciopero, il sabato lavorato può stare in Straordinario.

**Contano anche le feste non lavorate.** Una festa senza ore vale la giornata che la persona avrebbe fatto. Esempio: chi è a tempo pieno e il 25 dicembre resta a casa ha già 7,8 ore verso le 39.
- **Tempo pieno**: 7,8 ore, finché la settimana non arriva a cinque giorni.
- **Part time**: solo se la festa cade in uno dei suoi giorni. Il sito li legge dalla colonna «Giorni da contratto»: se è vuota, la festa non conta.
- **MOG**: no, non ha giorni fissi.
- **24 e 31 dicembre**: un'assenza scritta solo per la mattina vale la giornata intera.

**Il sesto giorno, tempo pieno.** Se la station risponde «è un sesto giorno», per un tempo pieno la regola non cambia: lo Straordinario va solo dopo le 39 ore della settimana, anche quando il giorno in più è il sesto lavorato. Confermato con HR il 25/11/2026.

**Il sesto giorno, part time** (dal 29/12/2026). Per un part time il quarto e il quinto giorno della settimana sono Supplementare e **il sesto è Straordinario**, anche se la settimana non arriva a 39 ore. I giorni si contano così: prima i suoi giorni di contratto (lavorati, in ferie o permesso, o di festa), poi i giorni lavorati in più, in fila. Esempio: contratto venerdì, sabato e domenica; lavora anche martedì, mercoledì e giovedì. Martedì e mercoledì sono Supplementare, giovedì è Straordinario. Vale anche nelle settimane con le feste: se il 25 e il 26 dicembre sono suoi giorni di contratto, contano come giorni. Se nel tracking i giorni di contratto non sono scritti, il sito conta i giorni in fila da lunedì.

**6° giorno di domenica**: chi ha lavorato 5 giorni più la domenica, quindi 6 in tutto nella settimana (non 7). È dentro la regola ma al limite: l'elenco è sempre in fondo alla pagina e nel foglio dell'Excel, già pronto per la chiusura del mese.

Per i part time un giorno in più è Supplementare anche se la settimana resta sotto le ore di contratto (il sesto è Straordinario: vedi sopra). **Poche ore e un permesso nello stesso giorno**: se chi è in rotta su Amazon ha meno di 4 ore di lavoro ma il resto della giornata è ROL, ex festività o ferie a ore (in tutto almeno 4 ore), il sito non chiede più «le ore sono complete?». La mezz'ora o l'ora in più del giorno scritta nella riga Accordo va bene anche sotto le 39 ore, per tutti (part time e MOG compresi), fino a 3 ore a settimana. Le assenze retribuite possono contare o no verso le 39 ore: il sito segnala solo se le ore non tornano in nessuno dei due modi. I dispatcher sono esclusi dal controllo delle ore.

### Controllo settimanale con Amazon, facoltativo ([/presenze/settimanale](/presenze/settimanale))

Serve quando vuoi guardare i giorni di una station uno per uno: le rotte, le domeniche, i giorni di fila, le giornate troppo lunghe, il monte ore dei somministrati. L'elenco dei giorni non si salva e non ci sono messaggi (si salva solo il conto del monte ore): **le richieste alle station si segnano nella [Verifica tracking](/presenze/verifica)**.

1. Scegli **Dal** e **Al** (stesso mese) e la station, oppure "Tutte".
2. Premi **Fai il controllo**. In alto tre riquadri: autisti con più di 6 giorni di fila nel mese (rosso se ce ne sono), cinque giorni più la domenica nel periodo, e **ORE** (giornate oltre 10 h o numeri impossibili). Toccando ORE la tabella mostra solo quegli autisti.
3. Leggi il riepilogo per station e la tabella degli autisti (di base solo quelli da guardare). La colonna **Giorni da guardare** è già pronta, per esempio `5(-1), 6(H)`.
4. Premi **Scarica in Excel** se ti serve il file con tutti i giorni.

I controlli settimanali salvati prima si aprono ancora, in fondo alla pagina, ma solo per rileggerli.

### Passo 3 — Controllo di fine mese ([/presenze/fine-mese](/presenze/fine-mese))

1. Scegli il **mese** (di base quello appena chiuso).
2. Premi **Fai il controllo**: confronta, giorno per giorno, le ore del tracking dei dipendenti (lavoro + assenze, esclusi i riposi) con la riga TOTALE di Zucchetti.
3. In testa c'è la risposta: **Sì**, torna tutto in tutte le station, oppure **No** e, station per station, cosa non torna o quale file manca. Subito sotto, il monte ore dei somministrati da chiudere **prima di mandare i tracking ad Adecco**.
4. Copia i messaggi Teams e scarica l'Excel (`Controllo_fine_mese_<AAAA-MM>.xlsx`). I dettagli si aprono al tocco: **Giorni con ore diverse** (con la lettura: "manca su Zucchetti", "ore diverse"…), **Persone che ci sono da una parte sola**, tracking e Zucchetti giorno per giorno, le ore di Adecco, i giorni di fila e le domeniche.
5. Premi **Salva il controllo**: senza, si perde uscendo dalla pagina (le ore del mese per Buste paga invece si salvano da sole).

### Passo 4 — Dopo le risposte

1. Le station correggono il tracking e lo rimandano, o lo caricano da sole.
2. Ricarica il nuovo tracking nell'archivio (il più recente sostituisce il vecchio per lo stesso mese).
3. Rilancia il controllo sullo stesso periodo: devono restare solo le righe non ancora spiegate.
4. Le risposte delle station segnale nella **Verifica tracking**, nella colonna Stato. Per il fine mese segna l'esito di ogni riga nel controllo salvato.
5. A fine settimana manda al titolare il riepilogo per station (Trasferte, Rotte Amazon, +1, −1, H, A, € +1), che trovi nell'Excel del [Controllo settimanale](/presenze/settimanale), e le righe ancora aperte della Verifica tracking.

**Simboli del controllo settimanale** (una riga per driver, una colonna per giorno)

| Simbolo | Significato | Cosa fare |
|---|---|---|
| ok | trasferta nel tracking e rotta Amazon coincidono | nulla |
| +1 | trasferta pagata ma Amazon non lo vede in rotta quel giorno (o ha lavorato 4 ore o meno) | chiedere alla station cosa ha fatto; se mezzi, altra station o corso devono scriverlo nella riga RIPOSO |
| −1 | Amazon lo vede in rotta ma nel tracking ha 0 ore | giornata che manca nel tracking: la scrive la station |
| H | ore nel tracking ma su Amazon non c'è, oppure c'è con zero o pochi pacchi (fino a 10), senza trasferta e senza giustificativo | chiedere cosa ha fatto (spesso mezzi o errore di compilazione); se è spostamento mezzi o same day basta scriverlo nella riga RIPOSO o nel commento della cella |
| −1 "ha lavorato in altra DS" | il driver è nel tracking di questa station con 0 ore, ma quel giorno ha una rotta Amazon su un'altra DS (capita tra DER1 e DER2, DLO2 e DLO4, da DVN1 a DVN5/DVN6, da DLZ2 a DLZ3) | il problema è sempre della **station di appartenenza**: è lei che deve scrivere ore e trasferta. Nella station dove ha lavorato non compare tra gli A. I pacchi di DVN5, DVN6 e DLZ3 li porta già il giro del portale |
| A | su Amazon con rotta ma assente da tutti i tracking della station | la Nota dice se è "presente in Amazon anche su" un'altra station (prestito: cercarlo in quel tracking) oppure se è un nuovo assunto/dimesso non ancora inserito |
| ORE | più di 10 ore lavorate nel giorno, oppure una cella con un valore oltre 24 (es. 78: errore di digitazione) | chiedere alla station di guardare e correggere le ore del giorno; il valore oltre 24 non viene usato per trasferta e rotta |
| ? | mancano i pacchi di Amazon di quel giorno | fare il giro del portale (o caricare il CSV) e rifare il controllo |
| vuoto | niente da segnalare | nulla |

**Regole fisse**

- Rotta Amazon = pacchi consegnati **più di 10**. Trasferta dovuta solo se le ore lavorate sono **più di 4** (servizi da 4 ore: nessuna segnalazione).
- Trasferta a 0 nel tracking non si segnala mai: se la station l'ha messa a zero, è voluto.
- Un **giustificativo** nella riga RIPOSO chiude il giorno senza segnalazioni: MEZZI, SM (spostamento mezzi), UFF, UFFICIO, CORSO, FORMAZIONE, RESCUE, VM, **AFFIANCAMENTO, AFFIANCO, AFF**, **SWA** (Ship with Amazon), **4H**, **8H**, i turni **L1, L2, L3, L4, C1, C1+, N**, DVN5, DVN6 e le sigle o i nomi delle altre station (DLO4, ORIGGIO, BUCCINASCO…). Il sito legge anche i **commenti** nelle celle del giorno: se contengono uno di questi codici valgono come giustificativo e lo riporta in nota. L'elenco lo gestisce il titolare.
- I **dispatcher** non si segnalano mai: non guidano e non hanno trasferta. L'elenco lo gestisce il titolare.
- **Malattia e infortunio battono il lavorato**: se nel tracking il giorno ha ore di malattia o infortunio (e 0 ore di lavoro) e Amazon lo vede in rotta, **nessun −1** (nota "malattia batte il lavorato"). Se è davvero andato a lavorare in malattia è un tema HR, non un errore di tracking: non va in questo controllo.
- Gli **addetti ai mezzi** (elenco in Presenze Amazon → Impostazioni delle presenze, accanto ai dispatcher) spostano i furgoni e Amazon non li vede in rotta: per loro non si chiede «cosa ha fatto?» (+1 e H). Il −1 e i controlli sulle ore restano.
- Il giro del portale conta anche **DVN5 e DVN6 dentro DVN1** e **DLZ3 dentro DLZ2**: le rotte fatte lì non risultano più come giornate senza Amazon.
- **Driver in tutti e due i tracking**: se la stessa persona (stesso codice fiscale, ID o nome) è sia tra i dipendenti sia tra i somministrati della station, la Verifica tracking lo segnala come prima cosa: è il caso più grave, perché le ore finiscono due volte nei costi.
- Se nel blocco di un driver manca il suo ID e in una riga c'è l'ID di un altro driver (cella finita nella riga sbagliata), quell'ID non viene usato: il driver si cerca per nome e non viene più confuso con il collega.
- Se lo stesso driver (stesso ID o stesso nome) ha ore **sia nel tracking STD sia in quello SIC** nello stesso giorno, le ore si sommano: il messaggio ORE lo dice e indica le ore dei due file.
- **ORE** si segnala sempre, anche quando trasferta e rotta coincidono. L'Accordo di domenica dei somministrati (ACC) non si segnala più, né qui né nella Verifica tracking: lo controlla il titolare (deciso il 24/11/2026).
- **Non** sono giustificativi: SB (turno "Same B"), R, D, F, P. Se c'è un codice di assenza ma anche ore lavorate, è un errore di compilazione da segnalare.
- Fine mese: **6° giorno di domenica** = 5 giorni lavorati più la domenica, 6 in tutto nella settimana che finisce di domenica; **7 o più giorni di fila** è sempre una violazione da segnalare subito.

**Attenzione: trappole note**

- Driver di una station che lavora in un'altra (DLO2↔DLO4 succede spesso): compare come **A** nella station Amazon e come +1/H nella station del tracking. Il sito cerca il driver anche negli altri tracking caricati: carica sempre tutte le station. Si chiude se la station scrive la sigla della station nella riga RIPOSO.
- Nomi scritti diversi (D'Andrea / Dandrea, Rossi Mario / Rossi Bianchi Mario) o due account Amazon per lo stesso driver: compaiono un A e un +1 per lo stesso periodo. È la stessa persona: far inserire il Driver ID nel tracking.
- Driver senza Driver ID nel tracking: il sito lo aggancia per nome, ma fai scrivere l'ID alla station.
- Driver con contratto scaduto che compare ancora su Amazon: segnalarlo subito al titolare, non alla station.
- Tracking che sconfinano nel mese precedente o successivo (DLO4, DLO5, DVN1) o con colonne "totale" in mezzo alle date: il sito legge solo i giorni del periodo scelto; non modificare le date in intestazione.
- Un foglio con un nome che non corrisponde al mese (es. "08.26" che contiene settembre): il sito guarda le date dentro il foglio, non il nome. Se il mese riconosciuto non torna, dillo al titolare.
- Archivio vuoto su un altro PC o dopo aver cancellato i dati del browser: apri Archivio, i file ancora sul sito arrivano da soli. Ricarica solo quelli che non ci sono più (scaduti o tolti).

**Escalation**

- Station che non risponde entro 2 giorni lavorativi → al titolare.
- File che il sito non riconosce e non capisci perché → al titolare, con il messaggio di errore.
- Driver A senza altra station in nota e non confermati dalla station come nuovi assunti → al titolare (possibile uso improprio dell'account).
- Qualsiasi caso di 7 o più giorni consecutivi → al titolare subito.

## Controllo MOG (somministrati con monte ore garantito)
Se un MOG chiude il mese sotto il suo monte ore, Adecco fattura comunque la differenza come "Integrazione MOG" (20,86 €/h). Il controllo serve a vederlo **durante** il mese.

| Passo | Dove | Cosa fai |
|---|---|---|
| 1 | Costo del personale Amazon → Parametri → MOG | Carichi il file `ADECCO_PS_AAAA_MM.xlsx` del mese (arriva dal payroll). Se ha più di 40 giorni il sito te lo ricorda. Quando arrivano gli aumenti, trascini insieme il PDF `Mog_Cambio_Lavoratore…` e l'Excel `Aumenti MOG PS`: dalla data della lettera il MOG sale. |
| 2 | [Presenze Amazon → Verifica tracking](/presenze/verifica) | Tra le righe da chiedere c'è chi è **a rischio** (la proiezione a fine mese è sotto il MOG di oltre 4 h) o a **zero ore**: sono già nel messaggio della station, che assegna rotte a chi è sotto. Quando la verifica la fa l'ufficio, il conto si salva da solo e i controlli si aggiornano. Per vedere la tabella completa: Controllo settimanale. |
| 3 | Presenze Amazon → Fine mese | Vedi il monte ore di tutti e scarichi `Controllo_MOG_<DS>_<mese>.xlsx`. Il conto si salva da solo, ma solo per le station con il tracking dei somministrati compilato fino all'ultimo giorno: se si ferma prima il sito lo dice e lascia il conto di prima. |
| 4 | Costo del personale Amazon → Fine mese | La riga "Integrazione MOG" della stima dei somministrati usa le ore mancanti × tariffa Standard. |

Come fa Adecco (integrazioni MOG di ottobre 2026): il MOG del mese è ore MOG al giorno (% MOG × 169 / 26) × giorni del contratto da lunedì a sabato nel mese, al massimo 26. Nel computo contano le ore del tracking: lavorate, assenze retribuite (ferie, ROL, ExF, 104, permessi), permessi non retribuiti e assenze ingiustificate. La malattia e l'infortunio valgono le ore MOG di un giorno per ogni giorno da lunedì a sabato di ogni evento, non le ore scritte nel tracking: chi è in malattia tutto il mese non ha integrazione. Si conta evento per evento: un giorno lavorato, o un'altra assenza, chiude l'evento; i giorni senza niente scritto tra due giorni di malattia restano nello stesso evento. Le ore di «Accordo» le paga l'azienda e Adecco non le vede: non entrano nel computo. Chi ha il contratto anche solo per una parte del mese (anche finito nel mese) e nessuna ora ha l'integrazione del MOG di quei giorni. Il Riposo non conta.

**Consolidamento:** se la media delle ore retribuite degli ultimi 6 mesi supera il MOG di oltre il 20 %, il contratto può consolidarsi a una % più alta. Il sito legge la previsione dal file MOG e la mostra in Parametri e nel blocco MOG. "Non in file MOG" = assunto dopo la chiusura del payroll: chiedi il MOG. "Non nel tracking" = nel file ma senza righe: cessato o dimenticato.

Per **GLS** il controllo è diverso (niente CSV di Amazon: si incrociano Zucchetti, file presenze, log giornaliero e timbrature): vedi [Verifica presenze GLS](/vademecum/19-verifica-gls).
