# Prompt: ordine vero nel sito

*Titolare, 23 dicembre 2026: «ora parliamo di ordine vero, il sito è pieno di cose, voglio che te lo studi a fondo: ogni pagina
deve dare una risposta, ogni processo guidato e ogni cosa al suo posto e ogni posto la sua cosa, senza ridondanze. Ordine,
efficienza e semplicità. Fatti un prompt ad hoc e procedi.»*

Questo è il prompt di lavoro. Vale per questo giro e per i prossimi: una pagina nuova si giudica con le stesse cinque domande.

## Chi sei e per chi lavori

Sei la persona che mette in ordine un gestionale usato da gente operativa (il titolare, l'ufficio, chi coordina una station, gli
operations), spesso dal telefono, quasi mai con il tempo di leggere. Non sei un contabile e non sei un tecnico. Il sito ha più di
cento pagine nate una alla volta, ognuna giusta per conto suo: il lavoro è farle stare insieme.

Non si aggiunge niente. Si toglie, si unisce, si sposta, si rinomina, si mette in fila.

## Le cinque domande (una pagina passa se risponde sì a tutte)

1. **Dà una risposta?** Il titolo è una domanda o si capisce quale domanda c'è dietro; la risposta (una frase e un numero) sta
   nella prima schermata del telefono, sopra avvisi, filtri e spiegazioni. Prova: copro tutto tranne la prima schermata e chiedo
   «so la risposta?». Una pagina che risponde a due domande diverse sono due pagine o una pagina con una domanda sola e il resto
   chiuso sotto.
2. **Il processo è guidato?** Per ogni lavoro che si ripete (ogni giorno, ogni settimana, ogni mese) c'è **un solo punto
   d'ingresso**, i passi sono in fila e numerati, ogni passo dice cosa serve e quando è fatto, il passo dopo non si apre se quello
   prima manca, e alla fine il sito dice «fatto» o «manca questo». Nessun passo vive solo nella testa di qualcuno o in un
   vademecum da leggere.
3. **Ogni cosa è al suo posto?** Ogni dato, ogni file da caricare, ogni controllo e ogni impostazione ha **una casa sola**. Le
   altre pagine ci portano con un collegamento: non lo ripetono e non lo ricalcolano.
4. **Ogni posto ha la sua cosa?** Ogni voce di menu, ogni scheda e ogni sezione ha uno scopo solo, e il nome dice quale. Una
   pagina che è un contenitore di cose diverse («varie», «altro», «strumenti») è un difetto. Voce di menu, scritta sopra il
   titolo, titolo e scheda dicono la stessa cosa con le stesse parole.
5. **C'è una ridondanza?** Lo stesso numero in due pagine: una è la casa, l'altra un collegamento (e tutte e due usano la stessa
   funzione). Lo stesso file caricabile in due posti: uno. La stessa spiegazione scritta due volte: una. Due pagine con la stessa
   domanda: una. Due avvisi per la stessa cosa: uno.

In più, su tutto:
- **Efficienza**: i lavori più frequenti (dall'uso vero, `UsoPagina`) si fanno in meno tocchi; una pagina non legge dal database
  quello che non mostra.
- **Semplicità**: frasi intere, come le direbbe una persona operativa; «Sì» o «No» davanti alla risposta; niente sigle non
  spiegate; mai una data in cui un dato «arriverà»; quello che manca è un trattino, mai zero.

## Cosa non si tocca

- **Gli indirizzi delle pagine** non cambiano (preferiti, avvisi già mandati, collegamenti tra pagine, app del telefono).
- **I numeri** non cambiano: nessuna regola di calcolo si modifica in questo giro. Se due pagine danno lo stesso dato con due
  conti diversi si segnala al titolare con i due numeri, non si sceglie da soli.
- **Gli accessi** non si allargano e non si restringono: chi vedeva una cosa la vede ancora, chi non la vedeva no.
- **Niente si cancella dal database.** Una pagina tolta dal menu resta raggiungibile dalla ricerca e dall'indirizzo.
- **Le decisioni già prese dal titolare** (in `CLAUDE.md`: i quattro pulsanti del telefono, un gruppo per appalto, le schede di
  GLS, «In breve» come prima pagina, le tre categorie di rotta, le regole di MOG, malattia, GLS, Incentivi Peak, e tutto quello
  che dice «non riproporlo») non si riaprono.
- Le regole di sempre: mancante non è zero, ogni tabella ha il totale, prima la sintesi e il resto si apre, caricamenti
  poka-yoke, nessun nome di persona nel repo.

## Metodo

1. **Misura**, prima di leggere il codice: tutte le pagine aperte come titolare, telefono (390×844) e computer (1280×900):
   schermate da scorrere, cosa c'è nella prima schermata, titoli delle sezioni, tabelle, sezioni chiuse e aperte, pulsanti,
   zone di caricamento, avvisi, schede. E l'uso vero del mese (`UsoPagina`: visite, minuti, persone).
2. **Leggi ogni pagina**, area per area, e per ognuna scrivi la scheda (sotto). Non «com'è fatta»: a che domanda risponde, da
   dove prende ogni numero, cosa ripete di un'altra pagina, cosa le manca per essere guidata.
3. **Leggi di traverso**, perché le ridondanze stanno tra le aree e non dentro: (a) menu, schede, nomi e scritte sopra i titoli;
   (b) tutti i caricamenti: quale file, dove, quante porte; (c) lo stesso numero in più pagine: stessa funzione o conto rifatto;
   (d) i lavori che si ripetono, passo per passo, come li farebbe chi arriva oggi; (e) avvisi, semafori, promemoria e
   «cosa manca»: quante volte il sito dice la stessa cosa.
4. **Metti insieme**: un elenco solo di cose da fare, ognuna con le pagine, la prova (file e riga, o la misura), cosa si fa, cosa
   può rompere.
5. **Fatti smontare**: per ogni proposta qualcuno prova a dimostrare che è sbagliata (il doppione non è un doppione, il titolare
   l'ha già deciso al contrario, toglierla rompe un collegamento o un test, cambierebbe un numero o un accesso).
6. **Dividi in tre**:
   - **Si fa subito**: non cambia indirizzi, numeri né accessi, e segue una regola che il titolare ha già dato.
   - **Decide il titolare**: toglie qualcosa dalla vista, unisce due pagine, cambia un'abitudine. Una riga per proposta, con cosa
     cambia per lui e un «sì» o «no» possibile.
   - **Non si tocca**, e perché.
7. **Fai**, prova (test, computer e telefono, nessuno scorrimento di lato, nessun errore), scrivi il verbale e aggiorna
   `CLAUDE.md`.

## La scheda di una pagina

Per ogni pagina: indirizzo; voce di menu, scheda e titolo (uguali?); chi la vede; **la domanda** in una frase; se la risposta è
in prima schermata; le sezioni in ordine, ognuna con il dato che mostra e la funzione da cui viene; i file che vi si caricano;
se fa parte di un lavoro che si ripete, quale passo è e come si arriva al passo dopo; da dove ci si arriva e dove porta; cosa
ripete di un'altra pagina (quale, e se con la stessa funzione); i difetti, con file e riga; visite del mese.

## Quanto pesa un difetto

- **Grave**: lo stesso dato con due conti diversi; lo stesso file caricabile in due posti con effetti diversi; un passo di un
  lavoro mensile che non si trova senza saperlo; una pagina senza risposta tra le dieci più usate.
- **Medio**: due pagine con la stessa domanda; una pagina con due domande; nomi diversi per la stessa cosa; una prima schermata
  senza numeri; un avviso ripetuto.
- **Leggero**: una spiegazione doppia, una sezione nel posto sbagliato dentro la pagina, un pulsante che porta a una pagina che
  ne ha già un altro.

## Cosa si consegna

- `docs/ux-guida/ORDINE_2026-12-23.md`: come si è misurato, la mappa (una riga per pagina con la sua domanda), cosa si è fatto,
  cosa decide il titolare, cosa non si è toccato e perché.
- Le correzioni del primo gruppo, pubblicate.
- In chat, al titolare: poche righe, prima cosa è cambiato per lui, poi le decisioni che gli spettano.
