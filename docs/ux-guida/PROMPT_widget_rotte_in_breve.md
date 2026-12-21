# Prompt: il widget delle rotte in «In breve»

Titolare, 21/12/2026 (con le schermate del widget del telefono e del riquadro «Stanno tagliando le rotte?»):
«Iniziamo a modificare la pagina oggi. Tu lì mi metti il primo riquadro "stanno tagliando rotte": io lì voglio una sorta
di widget come quello che ho nel telefono, che legge anche le rotte live dal giro del portale (ovviamente adattalo e
adatta la grafica), e poi sotto un grafico di andamento, e lì sì che selezioni tutte le DS o le singole station.»

## Cosa deve fare chi lo costruisce

Sei una persona operativa che apre il sito la mattina dal telefono. Vuoi sapere in cinque secondi, station per station,
se Amazon ci sta dando le rotte che aveva promesso: oggi (numeri provvisori, dal giro del portale) e nella settimana
(giorni chiusi). Poi vuoi vedere se è un caso o una tendenza.

1. **Il primo riquadro di `/inizio` è il widget**, non più una frase con un numero solo.
   - Interruttore **Oggi / Settimana**. Parte da «Oggi» se il giro di oggi c'è, altrimenti da «Settimana».
   - In testa, come sul telefono: le rotte **Next** (numero grande) e il giorno; quante in più o in meno delle previste
     da Amazon, in numero e in percentuale, con il semaforo; sotto Same day, SWA, altre e totale; sotto ancora da dove
     viene il dato (ora del giro e «numeri provvisori», oppure quanti giorni chiusi e le rotte annullate la mattina).
   - Una riga per station: semaforo, barra dello scostamento, Next, differenza, percentuale, Same day, SWA e, nella
     settimana, le annullate. In fondo la riga del totale.
   - Sul telefono resta una griglia compatta come il widget: non deve diventare un elenco di schede.
2. **Stessi numeri del connettore**: `rotteWidgetAdesso` (rotte, forecast delle sole Next, tipi, annullate, soglie).
   Nessun conto nuovo: se un numero cambia nel widget del telefono, cambia anche qui.
3. **Il semaforo è quello del telefono**: le soglie delle sole Next calcolate sullo storico (`coloreDi`). Mai solo colore:
   un segno e una parola. Senza soglia o senza numero non c'è colore, mai verde al posto di un dato che manca.
4. **Sotto, il grafico di andamento**: le ultime dodici settimane complete, rotte fatte contro rotte previste da Amazon e
   contro un anno fa. **Qui** si sceglie «Tutte le station» o una station; la scelta vale anche per furgoni e persone.
   Mele con mele: una linea si disegna solo se copre gli stessi giorni delle rotte. «Vedi i numeri» con lo scarico.
5. **Parole**: frasi da persona operativa. Le sigle del widget (Next, Same day, SWA) restano perché il titolare le usa
   sul telefono, ma sotto la tabella c'è la riga che le spiega. Niente date in cui un dato «arriverà».
6. **Regole di sempre**: mancante non è zero («—»); chi ha una station vede solo la sua; il riquadro lo vede chi vedeva
   quello di prima (titolare e chi ha `forecast.view`); niente scorrimento di lato sul telefono; riga dei totali.

## Cosa non cambia

Le altre due domande (furgoni, persone), «Station per station», le porte in fondo, i confronti con la settimana prima e
con un anno fa (ora stanno sotto il grafico). Il connettore e il widget del telefono non si toccano.
