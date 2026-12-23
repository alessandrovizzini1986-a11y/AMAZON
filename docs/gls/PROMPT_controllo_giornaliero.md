# Prompt da incollare in Claude Code

Copia tutto quello che c'è sotto la riga, dopo aver messo la cartella `pacchetto_gls_fleetdsp` dentro il progetto del sito.

---

Nel progetto c'è la cartella `pacchetto_gls_fleetdsp`. Contiene tutto quello che serve per aggiungere al sito FleetDSP il controllo giornaliero dell'appalto GLS, sede E3 Castel Maggiore. Leggi per primo `SPECIFICA.md`, poi `MANDATI_E3_formato.md`, poi i file in `riferimento/`.

**Che cosa devi costruire**

1. Il caricamento guidato dei file GLS, con archivio degli originali (specifica, punti 2, 3 e 4).
2. La pagina "Controllo giornaliero GLS" (punti 5 e 6).
3. La pagina "Giornata tipo dell'autista" (punto 7).
4. Il confronto con l'anno precedente, pronto per il 2027 (punto 8).

**La pagina la sai già fare.** Il controllo giornaliero GLS deve avere la stessa impaginazione, gli stessi componenti e lo stesso semaforo della pagina di controllo giornaliero delle rotte Amazon che c'è già nel sito. Guarda quella e riusala: cambiano le colonne, non lo stile. Amazon e GLS restano separati e non si sommano mai.

**Come usare il pacchetto**

- `riferimento/` è un'implementazione in Python che funziona sui file veri: lettori di ogni tipo di file e calcolo di tutti i numeri della pagina. Non è codice da incollare nel sito così com'è: è la descrizione esatta di che cosa leggere e come calcolare. Riscrivila nel linguaggio e nella struttura del sito, oppure usala direttamente se il sito ha già una parte in Python. Lancia `python3 riferimento/prova.py` per vederla girare: deve finire con `TUTTO OK`.
- `esempi/` sono file veri per le tue prove automatiche; `esempi/casi_difficili/` sono i casi che hanno rotto la prima versione dei lettori.
- `dati_2026/` sono i risultati giusti per tutto il 2026. `riferimento/valori_controllo.json` raccoglie i numeri attesi. Il tuo codice deve dare gli stessi numeri: le prove di accettazione sono al punto 10 della specifica.
- `dati_2026/forecast_e3.csv` è il forecast 2026 da caricare subito nella tabella forecast.

**Regole che non si toccano**

- I file si riconoscono dal contenuto, mai dal nome. La data è quella dentro il file.
- Nei txt le colonne si tagliano sui byte, non sui caratteri.
- Una cella vuota è "dato mancante", non zero. In pagina un trattino, non 0.
- Le medie sono sempre rapporto di somme.
- Una rotta senza mezzo abbinato va in "Non abbinato" e si vede. Non si indovina il tipo.
- Non si cancella nessun originale. Dei file consegne e ritiri non si salvano nomi e indirizzi dei destinatari.
- Il file Stato parco contiene i PIN delle carte carburante: non lo salvare in chiaro e non mostrarlo.

**Tipo di mezzo.** Usa l'anagrafica mezzi del sito, che ha anche i mezzi resi. `dati_2026/parco_tipi.csv` (102 mezzi di oggi) è solo un ripiego. Confronta le targhe di `dati_2026/targhe_da_classificare.csv` con l'anagrafica del sito e dimmi quante restano senza tipo.

**Prima di scrivere codice** fammi vedere:

1. dove metti le pagine nuove nel menù e quali componenti della pagina Amazon riusi;
2. le tabelle che aggiungi;
3. l'ordine dei lavori. Proposta: prima caricamento e archivio con i mandati, poi la pagina giornaliera solo con il totale, poi log, report e divisione per mezzo, poi consegne, ritiri e giornata tipo, infine il confronto con l'anno prima.

Alla fine di ogni passo lancia le prove di accettazione che quel passo copre e dimmi quali passano.

I file di esempio contengono nomi veri di autisti e di destinatari: non vanno messi in un repository pubblico.
