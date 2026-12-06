# Prompt: niente scorrimento a destra e sinistra su telefono, in tutto il sito

**Obiettivo.** Su telefono ogni pagina del sito, a partire dal Cruscotto, si legge tutta scorrendo solo in verticale. Nessuna tabella deve chiedere di scorrere a destra o a sinistra.

**Come.**
1. Una regola sola per tutto il sito, non pagina per pagina: sotto i 640 px ogni tabella diventa una lista di schede. Ogni riga è una scheda; ogni cella è una riga "nome della colonna → valore". La prima cella fa da titolo della scheda.
2. Il nome della colonna si prende dall'intestazione della tabella (anche con intestazioni su due righe e colonne unite), in automatico, anche per le tabelle che cambiano dopo il caricamento.
3. Su computer non cambia niente.
4. Cruscotto: la tabella "Station per station" su telefono mostra una scheda per station, divisa in Capacità, Fatturato, Rotte, Costi.
5. Controllo automatico: uno script apre le pagine principali a 390 px e segnala dove la pagina o un riquadro scorre ancora in orizzontale. Si correggono i casi trovati (anche non tabelle: file di pulsanti, griglie).

**Vincoli.** Zero librerie nuove. Accessibilità: le schede restano una tabella per i lettori di schermo dove possibile; le etichette sono testo vero. Nessun dato nuovo nel repo. Test, build, prova nel browser a 390 px, PR.
