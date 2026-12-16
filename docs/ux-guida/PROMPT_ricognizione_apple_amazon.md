# Prompt: ricognizione del sito «visto da un essere umano». Apple fuori, Amazon dentro

Titolare, notte tra il 16 e il 17/12/2026:

> «Il sito è sempre più ampio e rischia di essere dispersivo. Ci sono aree che possono essere accorpate? Abbiamo tanti dati:
> possiamo creare delle dashboard stile Power BI, ma meglio? Parti con un prompt di ricognizione, cerca di capire come un essere
> umano vede il sito. Per noi il top è la Apple: poche cose e chiare. Ma se necessitiamo di fare dive deep allora la pensiamo
> come Amazon. Quindi chiarezza d'impatto, possibilità di approfondimento in un secondo momento, per ogni area tematica.
> Ti chiedo di ripensarlo come se tu fossi un umano che guarda il sito, in maniera semplice ed efficace e graficamente
> accattivante (sempre rimanendo nella professionalità) e attenzione a non rompere nulla di ciò che c'è ora.
> Vai, procedi in autonomia, hai tempo fino alle 8 di domani mattina.»

## L'idea in una riga
**Primo sguardo da Apple** (per ogni area: poche cose, grandi, chiare, belle) e **secondo sguardo da Amazon** (da ogni numero si
scende al dettaglio, fino alla riga). Il sito di oggi è quasi tutto «secondo sguardo»: tante pagine di dettaglio, buone, ma
manca il primo.

## Regole del lavoro
1. **Non si rompe niente.** Nessun indirizzo cambia, nessuna pagina sparisce, nessun conto si rifà in un altro modo. Tutto
   quello che si aggiunge legge le stesse funzioni delle pagine che esistono (regola «il sito è collegato»). Prima e dopo:
   prova di tutte le pagine (si aprono, nessun errore), test e compilazione.
2. **Guardare come un essere umano, non come chi l'ha costruito.** Per ogni area, tre domande: cosa capisco in 5 secondi?
   Qual è la cosa più importante della pagina, e la vedo per prima? Se voglio saperne di più, dove clicco?
3. **Misurare, non solo guardare**: quante voci ha ogni menu, quanto è lunga ogni pagina (in schermate), quanti numeri e
   quante tabelle mostra, quali pagine si usano davvero (Impostazioni → Uso del sito) e quali no.
4. **Accorpare = mettere insieme l'ingresso, non cancellare.** Dove più pagine rispondono alla stessa domanda si dà loro una
   porta sola (la panoramica dell'area), e le pagine restano come approfondimenti. Spostare o togliere voci dal menu si propone
   al titolare con il prima e il dopo; non si fa di notte.
5. **Dashboard «stile Power BI, ma meglio»**: meglio vuol dire che (a) ogni grafico risponde a una domanda scritta in chiaro,
   (b) ogni numero dice periodo, fonte e stato e si apre sul suo dettaglio, (c) i dati che mancano si vedono come mancanti,
   (d) si leggono sul telefono, (e) non serve costruirle: sono già lì, collegate ai dati veri. Pochi grafici scelti, non una
   parete di grafici.
6. **Grafica**: sobria e professionale, quella del sito (stessi colori e caratteri). L'effetto viene da gerarchia, spazio e
   numeri grandi, non da decorazioni. Colori dei dati scelti con metodo (leggibili anche per chi non distingue i colori),
   testo sempre nei colori del testo.
7. **Regole del titolare che restano**: ogni riquadro ha la «i» con cosa, da dove, come, perché; ogni numero si apre sul
   dettaglio; ogni importo ha il suo peso in percentuale; mancante non è zero; solo ruoli nel codice; dati individuali solo
   al super admin; conti pesanti nel database e in cache (niente traffico in più su Neon).

## Passi
1. **Ricognizione**: mappa del menu e delle pagine; uso vero; schermate e misure di ogni pagina su PC e telefono; lettura
   «da essere umano» delle pagine d'ingresso di ogni area. Risultato: `RICOGNIZIONE_2026-12-17.md` con i fatti, le aree che
   si sovrappongono e cosa si può accorpare.
2. **Progetto**: per ogni area tematica la domanda a cui risponde, i 3-5 numeri del primo sguardo, il grafico, gli
   approfondimenti. Un solo modello di pagina, uguale per tutte le aree.
3. **Costruzione**, a passi pubblicabili: i pezzi comuni (numeri grandi, grafici, griglia degli approfondimenti), poi una
   panoramica per area, partendo da quelle con più dati e più uso.
4. **Prove**: tutte le pagine prima e dopo, PC e telefono, test, compilazione; traffico verso il database misurato.
5. **Consegna**: cosa è stato fatto, cosa si propone e aspetta una decisione (accorpamenti del menu), cosa non è stato toccato.

## Cosa NON fare
- Non riscrivere le pagine che esistono, non cambiare i loro numeri, non spostare i loro indirizzi.
- Non inventare indicatori: solo dati che il sito ha già e conti che una pagina fa già.
- Non togliere voci dal menu senza il sì del titolare.
- Non fare grafici per riempire: se una domanda non ha un grafico che la aiuta, resta un numero.
