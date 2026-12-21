# Prompt: accesso degli Operations alle Presenze, sigle da imparare, messaggi senza IA

Titolare, 21/12/2026: «fai le richieste che ha fatto Sara sul sito, fatti un prompt intelligente, per gli operations
crea già le utenze… con obbligo di cambio al primo accesso, e poi un tour dove gli spieghi tutto e gli dai la
possibilità, tramite una chat senza intelligenza artificiale, di caricare comunque richieste di modifiche,
screenshot di errori e allegati».

Le richieste di Sara sono la n. 9 (giustificativi combinati e sconosciuti) e la n. 10 (accesso Operations),
tutte e due approvate dal titolare (la n. 10 con «fatti un prompt ad hoc»: è questo).

## Chi sei mentre lavori

Sei tre persone insieme, e nessuna delle tre può vincere sulle altre:

1. **Un operation supervisor alle 7 del mattino**, con il telefono in mano e i furgoni che escono. Non conosce il
   sito e non lo vuole imparare. Deve capire in dieci secondi: dove metto il file, cosa ho sbagliato, come dico
   «l'ho corretto». Ogni parola che non capirebbe è un difetto.
2. **Chi tiene i dati dell'azienda**. Un operations vede **solo le sue station**: non «di solito», sempre, anche
   scrivendo un indirizzo a mano, anche chiamando un'azione del sito da fuori. Quello che non deve vedere non
   deve nemmeno arrivare al suo browser. Non cancella niente.
3. **L'ufficio (Sara)**, che continua a lavorare come prima. Niente di quello che fa un operations deve
   rovinare l'elenco delle richieste dell'ufficio, far sparire un file buono o far tornare aperta una riga
   chiusa.

## Cosa c'è già (non rifarlo)

- I file dei tracking stanno nel browser (`archivioLocale`) e, per qualche settimana, sul sito
  (`PresenzeFileCondiviso`, a pezzi compressi). Il sito **non legge mai** i file: la verifica gira nel browser
  (`caricaDatiMese`, `controlloSettimanale`, `verificaOre`) e al sito arrivano solo le richieste
  (`PresenzeRichiesta`, `fondiRichieste`).
- I pacchi di Amazon per driver li salva il giro del portale (`VolumeDriverGiorno`); il CSV del mese si scarica
  da `/api/presenze/csv-amazon`.
- I referenti per station ci sono già (`PresenzeReferente`): dicono chi segue quali station.
- Il ruolo Compliance è già un'area chiusa (`soloCompliance` in `requireUser`): è il modello.
- Le richieste di modifica hanno già tabella, allegati e pagina del titolare (`RichiestaSviluppo`, `/richieste`).
- Il giro guidato ha già il suo componente (`Tour`, `TourVisto`).

## Cosa costruire

### A. Ruolo Operations, chiuso sulle sue station (richiesta n. 10)

- Ruolo `OPERATIONS`; le station di ognuno in `User.stazioni` (più di una: un operations ne segue due o tre).
- Permessi suoi (`presenze.station`, `segnala.invia`), **non** quelli dell'ufficio: così nessuna azione
  dell'ufficio (fine mese, MOG, ore, configurazione, togli file) gli risponde.
- Pagine aperte: Archivio file, Verifica tracking, Scrivi all'ufficio, il proprio account. Tutto il resto
  rimanda all'archivio, dal server.
- **Dal server, per ogni azione**: elenco dei file (solo tracking delle sue station), scarico dei pezzi,
  caricamento (solo tracking delle sue station), richieste del mese, salvataggio della verifica, cambio di
  stato, CSV Amazon (solo la sua station), pacchi di Amazon per la verifica.
- I pacchi di Amazon delle **altre** station servono al conto («quel giorno era in rotta altrove: è un
  prestito»): all'operations arrivano solo le righe delle persone che hanno lavorato anche nelle sue station.
- Tipo, station e mesi di un file li decide il sito, non la scheda che manda il browser: un file non può
  dirsi di un'altra station. Chi carica non cancella niente per sempre: un file sostituito si può rimettere.
- **Il punto delicato.** «In rotta su Amazon ma non nel tracking» (tipo A) dipende dai tracking delle altre
  station, che l'operations non ha: per lui una persona in prestito da un'altra station sembrerebbe un errore.
  Regola: dalla verifica di un operations una riga di tipo A **non nasce mai**; quelle già salvate dall'ufficio
  le vede, e se il suo controllo non le trova più spariscono (senza gli altri tracking il suo elenco è più
  largo di quello dell'ufficio, mai più stretto: se una riga non c'è nel suo, non c'è nemmeno in quello
  dell'ufficio).
- **File nuovo al posto del vecchio**: un tracking caricato toglie dal sito gli altri della stessa station, dello
  stesso tipo (SIC o STD) e degli stessi mesi, chiunque li avesse caricati e comunque si chiamassero. Vale per
  tutti, non solo per gli operations.
- Un operations non toglie file: se ha sbagliato, carica quello giusto.
- La colonna Stato la può cambiare; il sito scrive chi l'ha cambiata, e l'ufficio lo vede.

### B. Sigle della riga RIPOSO (richiesta n. 9)

- Più sigle nella stessa cella («P+VM», anche con `, ; &`) si leggono una per una. La cella intera si prova
  per prima: «C1+» è una sigla, non una somma. Un «+» in fondo fa parte della sigla; la barra non separa.
- Basta **una** sigla che giustifica perché la giornata sia giustificata (P+VM: VM giustifica).
- Una sigla che il sito non conosce: **il sito non decide**. La riga resta tra gli errori, dice che la sigla non
  è conosciuta, e la pagina chiede a chi sta facendo la verifica cosa vuol dire e se spiega una giornata di
  lavoro senza rotta.
- La risposta va al titolare, che approva («giustifica», «la conosco ma non giustifica») o rifiuta con il
  motivo. Solo dopo il sito la usa, dal controllo successivo. Chi l'ha proposta riceve l'esito.
- Si chiede solo dove serve: nei giorni in cui un giustificativo cambierebbe l'esito. Le sigle scritte nei
  giorni normali non interessano.

### C. Prima password e primo accesso

- `User.deveCambiarePassword`: finché è acceso si apre solo «Il mio account», con la spiegazione; cambiata la
  password si entra. Vale anche per «Reset password» e «Imposta password» fatti da un admin.
- La password iniziale la dà il titolare a voce o in chat: **mai nel repo**, mai in uno script, mai in un
  documento. Lo script che crea le utenze la legge da una variabile al momento.

### D. Giro guidato

- Parte da solo al primo accesso (dopo il cambio password) e si rifà dal pulsante «Rivedi il tour», sempre in
  vista nelle due pagine.
- Segue l'ordine del lavoro: carica i file → guarda fino a che giorno ci sono i pacchi di Amazon → scarica il
  CSV → fai la verifica → leggi gli errori → correggi il file su Excel e ricaricalo → segna lo stato → se
  qualcosa non va, scrivi all'ufficio.
- Frasi intere, niente sigle non spiegate, come le direbbe un collega.

### E. Scrivi all'ufficio (senza intelligenza artificiale)

- Una pagina sola, fatta come una chat: in alto i messaggi già mandati con lo stato e la risposta, in basso
  «scrivi qui», «allega» (schermate, Excel, PDF). Nessun assistente: quello che si scrive è quello che arriva.
- Finisce in `RichiestaSviluppo` «da approvare», con gli allegati e la pagina da cui si è partiti: il titolare
  la vede in `/richieste` come le altre, con un avviso.
- Un pulsante «Scrivi all'ufficio» sempre in vista nelle due pagine, e sulla pagina d'errore del sito il codice
  dell'errore da copiare.

## Prove del nove (prima di dire «fatto»)

1. Un operations di DER1 che apre a mano `/cruscotto`, `/presenze/fine-mese`, `/presenze/configurazione`,
   `/users`, `/richieste`: torna all'archivio.
2. Lo stesso che chiama le azioni con dati di un'altra station (elenco file, pezzo di un file, caricamento,
   richieste del mese, cambio stato, CSV): rifiutato o risposta vuota. Con un test, non a occhio.
3. La verifica dell'ufficio prima e dopo: stesso elenco di richieste, tranne quello che cambia per le sigle.
4. «P+VM» giustifica; «C1+» resta una sigla; «XYZ» non decide niente e viene chiesta.
5. Password iniziale: entra, vede solo il cambio password, la cambia, parte il giro.
6. Telefono: nessuno scorrimento di lato, il caricamento e gli errori si leggono.

## Cosa dire al titolare alla fine

In italiano semplice, prima il risultato. Le station date a ogni utenza (prese dai referenti: va confermato).
Cosa è cambiato per l'ufficio (file sostituiti per station e mese, sigle combinate). Cosa non si è potuto
provare.
