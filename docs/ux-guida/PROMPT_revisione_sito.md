# Revisione completa del sito

Richiesta del titolare (dicembre 2026): scansionare tutto il sito e sistemarlo secondo quattro criteri. Il sito deve essere semplice come lo penserebbe Steve Jobs e permettere di andare a fondo su tutto come vorrebbe Jeff Bezos.

## I quattro criteri

1. **Velocità di caricamento.** Ogni pagina deve aprirsi in fretta, anche da telefono.
2. **Trasparenza.** Ogni numero deve dire cosa è, da dove arriva, come è calcolato e perché è lì.
3. **Collegamento.** Le informazioni sono legate tra loro: lo stesso dato ha un solo conto e una sola fonte in tutto il sito.
4. **Dal numero alla fonte con un clic.** Se mi chiedo "da dove viene?", devo poter cliccare sul numero e arrivare alle righe che lo compongono, fino al documento di origine (la busta, la fattura, il file caricato).

## Come si misura ogni pagina

Per ogni pagina del menu e ogni sua scheda, una riga di verbale con:

- **Velocità:** tempo di risposta del server, peso della pagina, tempo in cui il telefono resta bloccato (misure su una copia locale con i volumi veri, PC e telefono con processore rallentato). Soglie: risposta sotto 400 ms, pagina sotto 500 kB, blocco sotto 300 ms su telefono.
- **Semplicità:** una pagina risponde a una domanda. Si contano titoli, tabelle, pulsanti e schermate di lunghezza. Sopra 3 schermate o 5 tabelle la pagina va divisa in schede o va tolto qualcosa. Ogni elemento deve servire: quello che nessuno usa (statistica d'uso) si toglie o si sposta.
- **Trasparenza:** ogni riquadro e tabella ha la "i" completa (cosa, da dove, come, perché). Le "i" senza "come si calcola" vanno completate leggendo il codice, non inventate.
- **Clic verso la fonte:** ogni numero di sintesi porta al dettaglio che lo spiega; ogni riga di dettaglio porta al documento (cedolino in archivio, fattura nel registro, file caricato). Si segna ogni numero che non porta da nessuna parte.
- **Coerenza:** lo stesso dato mostrato in due pagine deve essere uguale e calcolato dalla stessa funzione. Si confrontano i numeri che compaiono in più posti (persone, rotte, fatturato, costo del personale, carburante, furgoni) e si segna ogni differenza con la sua causa.
- **Senso:** ogni informazione ha un motivo per stare lì. Si segna quello che è doppio, quello che non porta a una decisione, i nomi poco chiari.

## Ordine del lavoro

1. **Verbale.** Scansione di tutte le pagine con le misure sopra. Nessuna modifica. Il verbale va in `docs/ux-guida/REVISIONE_<data>.md`, senza nomi di persone né importi.
2. **Coerenza dei numeri.** Prima le differenze tra pagine: un numero sbagliato o doppio è più grave di una pagina lenta.
3. **Clic verso la fonte.** Un componente comune per "numero che si apre": dal totale alle righe, dalle righe al documento. Si parte dal Cruscotto e dai Controlli.
4. **Velocità.** Le pagine fuori soglia, dalla più usata: caricare solo i dati della scheda aperta, riassunto prima e dettaglio a richiesta.
5. **Semplicità.** Dividere o alleggerire le pagine fuori soglia; togliere i doppioni.
6. **Trasparenza.** Completare le "i" mancanti o senza "come".
7. **Verifica finale.** Rifare le misure del punto 1 e confrontare prima e dopo.

## Regole

- Un punto alla volta, una pull request per punto, test e build verdi prima di unire.
- Gli indirizzi delle pagine non cambiano.
- Niente dati nuovi da caricare: si riusa quello che c'è (regola "il sito è collegato").
- Dove un calcolo non è certo dal codice, si dice che non è verificato: non si inventa.
- Le regole di riservatezza restano quelle di `CLAUDE.md`: buste, anagrafica HR e controlli solo per il titolare; niente nomi, codici fiscali o importi nel repository.
- Alla fine di ogni punto si riferisce al titolare cosa è cambiato, cosa è stato misurato e cosa resta fuori.
