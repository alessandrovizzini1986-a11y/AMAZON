# Ricognizione del sito, notte tra il 16 e il 17 dicembre 2026

Fatta con il prompt `PROMPT_ricognizione_apple_amazon.md`. Qui ci sono solo fatti misurati; le proposte sono in fondo e
aspettano il titolare.

## Come si è misurato

- Tutte le 82 pagine del menu aperte da super admin, su PC (1440×900) e su telefono (390×844), con i dati di prova.
- Per ogni pagina: quante schermate è lunga, quante tabelle, quanti numeri si vedono senza scorrere, quante parole, quanti grafici.
- L'uso vero dal registro del sito (`UsoPagina`), dal 25/11 al 16/12/2026: 1.411 visite, due persone che lo usano davvero.

## Cosa vede una persona

| Misura | Valore |
|---|---|
| Pagine nel menu | 82 |
| Schermate da scorrere, su PC | 272 |
| Schermate da scorrere, su telefono | 848 |
| Tabelle | 178 |
| Pagine con almeno un grafico | 2 (Costo per pacco, Storico forecast) |
| Parole in tutto | circa 70.000 |

1. **Il sito parla a tabelle.** 178 tabelle contro 2 pagine con un grafico. Un andamento (il fatturato sale o scende?) oggi
   si legge solo confrontando a mente due righe.
2. **La prima schermata è fatta di avvisi, non di numeri.** Nel Cruscotto, su telefono, la prima schermata non ha nessun
   numero: titolo, legenda e due riquadri di avviso. Il primo numero (rotte contro forecast) arriva alla seconda schermata.
   Su PC se ne vedono 3 su 42.
3. **Le pagine lunghe sono le più ricche.** Consuntivo dei costi 44 schermate su telefono, Costo per pacco 39,
   Incentivi Peak 37, Telematica del mese 35, Forecast 28, Caricamenti 27. Sono pagine di approfondimento: vanno bene così,
   ma non possono essere la porta d'ingresso.
4. **Si entra sempre dagli stessi posti.** Da fare 216 visite, Presenze 162, Cruscotto 154, Corsi 146, Fatture 68,
   Telefoni 57, Mezzi 51. Circa 45 pagine hanno meno di 10 visite in tre settimane (Controlli 3, Caricamenti 3,
   Conto economico 13): non perché inutili, ma perché ci si arriva solo sapendo già che esistono.
5. **Persone, Mezzi e Soldi non hanno una pagina che risponde a «come va?».** Oggi ha il Cruscotto, Controlli ha i semafori,
   Archivio ha i Caricamenti. Persone si apre sulle Presenze (un lavoro da fare), Mezzi sull'elenco delle targhe, Soldi sul
   Conto economico di un mese.
6. **Il gruppo Soldi è il più affollato:** 20 pagine, 5 voci di menu, e dentro «Amazon» ci sono 12 schede.

## Dove le aree si sovrappongono

| Argomento | Dove si trova oggi | Nota |
|---|---|---|
| Costo del personale | Costi del personale (stima), Buste paga (costo vero), Costo per rotta, Costo della malattia, Conto economico | Cinque porte per la stessa domanda: «quanto mi costano le persone?» |
| Carburante | Carburante e km (Amazon), Carburante Q8 del mese, Carburante: Q8 e telematica, Rimborsi | Tre punti di vista: quanto spendo, quanto mi rimborsano, se i rifornimenti sono veri |
| Rotte | Fatturato, Forecast, Dati Amazon, Cruscotto, Incentivi Peak, Totali a confronto | Dal 16/12 contano allo stesso modo; restano sei posti dove guardarle |
| Cosa manca | Caricamenti, Registro di completezza, Stato del mese (Telepass e Q8), avvisi in testa alle pagine | Stessa regola, quattro posti |
| Cose da fare | Da fare (decisioni), Controlli (semafori), Controlli sulle buste, Compliance | La coda delle decisioni li riunisce già |
| Furgoni | Mezzi, Situazione per stazione, Cruscotto (capacità), Telematica | «Quanti furgoni ho e bastano?» sta in tre pagine |

## Cosa si è fatto stanotte (senza togliere niente)

Una **panoramica per area**: una schermata che risponde alla domanda dell'area con pochi numeri grandi e qualche grafico, e
sotto le porte verso le pagine che ci sono già, raggruppate per domanda. Nessuna pagina è stata tolta o spostata, nessun
indirizzo è cambiato, nessun conto è stato rifatto: le panoramiche leggono gli stessi dati del Cruscotto, del Conto
economico, dei Controlli, di Da fare e del Registro di completezza.

| Pagina | Domanda | Indirizzo |
|---|---|---|
| Tutta l'azienda | Come sta andando? | `/panoramica` |
| Soldi | Guadagno? Dove vanno i soldi? | `/panoramica/soldi` |
| Persone | Ho le persone che servono? | `/panoramica/persone` |
| Mezzi | Ho i furgoni che servono? | `/panoramica/mezzi` |
| Amazon: rotte e qualità | Faccio le rotte attese, e come mi giudica Amazon? | `/panoramica/amazon` |
| Controlli e dati | C'è qualcosa che non va? | `/panoramica/controlli` |

Come ci si arriva: menu Oggi → «Panoramica per area» (una voce sola, con sei schede); nei menu Persone, Mezzi, Soldi,
Controlli e Archivio la prima riga «In una schermata»; dal Cruscotto il pulsante «In una schermata». Le vede solo il
super admin.

Cosa c'è di nuovo rispetto a una tabella:

- **Numeri grandi** con periodo, stato (definitivo, parziale, stima, manca) e confronto alla pari; ognuno apre il suo dettaglio.
- **Grafici** (prima ce n'erano in 2 pagine): andamento mese per mese, classifica delle DS, costi divisi per voce, furgoni
  contro rotta massima, persone in forza contro quelle che servono, persone in busta per mese, scadenze per settimana,
  controlli per area, griglia dei dati per mese, rotte contro forecast per station, griglia dei punteggi di Amazon per station e settimana. Sotto ogni grafico «Vedi i numeri» apre la stessa cosa in tabella.
- **Filtri che seguono tutta la pagina** (Soldi): si sceglie una station, o si tocca un mese nel grafico, e numeri e grafici
  cambiano insieme.
- **Regole di onestà**: un mese non pieno ha il pallino vuoto e i suoi costi non si disegnano; un dato che manca resta vuoto,
  mai zero; una stima è scritta come stima, con le voci stimate; i colori sono provati per chi non li distingue e non
  portano mai da soli il significato.

Prove fatte:

- Tutte le 82 pagine di prima riaperte su PC e telefono dopo le modifiche: rispondono tutte, stesse tabelle, stesse righe,
  stessi numeri (cambia solo «Uso del sito», che elenca le voci nuove).
- Le panoramiche provate sui dati veri, in sola lettura: i margini per mese sono quelli del Conto economico, persone e
  furgoni quelli del Cruscotto, i semafori quelli dei Controlli.
- Traffico del database: i conti stanno in una copia che si rifà solo quando cambiano i dati (al massimo una volta l'ora).
  Quando si rifà, le panoramiche leggono circa 7 MB in più rispetto a quello che Cruscotto, Controlli e Da fare leggono già:
  quanto una visita al Conto economico.
- Su telefono: nessuna pagina esce di lato; la panoramica dell'azienda sta in meno di 4 schermate, e il primo numero è
  nella prima.

## Proposte che aspettano il titolare

Sono spostamenti di menu o scelte di abitudine: non si fanno di notte.

1. **Sul telefono, il gruppo apre la panoramica.** Oggi nella barra in basso «Persone» apre le Presenze, «Mezzi» l'elenco
   dei mezzi, «Soldi» il Conto economico (scelta del 15/12/2026). Proposta: aprono la loro panoramica. Su PC c'è già la
   riga «In una schermata» in cima a ogni menu.
2. **Pagina d'ingresso del titolare.** Oggi è il Cruscotto. Proposta: la panoramica dell'azienda, con il Cruscotto a un tocco.
3. **Cruscotto: prima i numeri, poi gli avvisi.** Gli avvisi sui dati mancanti in una riga sola, che si apre.
4. **Una porta sola per il costo del personale.** Le cinque pagine restano; «Costo per rotta» e «Costo della malattia»
   diventano schede di «Costo del personale» (stesso indirizzo di oggi).
5. **Una porta sola per il carburante.** «Carburante e km», «Carburante Q8 del mese» e «Q8 e telematica» come schede della
   stessa sezione.
6. **«Situazione per stazione» dentro la panoramica dei Mezzi.** Dice le stesse cose (furgoni e canoni per station).
7. **Pagine poco aperte.** «File elaborati Q8 e Telepass», «Import iniziale», «Listini noleggiatori», «Collegamento Targa
   e FlottaWeb»: da tenere, ma fuori dalla vista (in fondo alla sezione).
8. **Panoramiche anche per chi non è il titolare.** Oggi le vede solo il super admin (hanno costi e persone). La panoramica
   dei Mezzi, senza i costi, può servire a tutti.
9. **Una schermata per station.** «Come va DER2?»: soldi, persone, furgoni, rotte e qualità di una sola station. Nei Soldi
   il filtro per station c'è già; qui sarebbe una scheda in più.
10. **Tour delle novità.** La tappa sulle panoramiche è già nel giro (Aiuto → Novità del sito), ma il giro non riparte da
    solo: per riproporlo a tutti basta cambiare la versione.

## Decisioni del titolare, 17 dicembre 2026

«Sì» a tutte e sette le proposte che aveva sul tavolo. Fatte lo stesso giorno, senza cambiare nessun indirizzo.

| Proposta | Cosa è cambiato |
|---|---|
| 1. Sul telefono il gruppo apre la panoramica | I pulsanti in basso (Oggi, Persone, Mezzi, Soldi) aprono la panoramica del gruppo. Chi non la vede apre la prima voce, come prima. |
| 2. Pagina d'ingresso | Il titolare atterra su «Come sta andando?». Cruscotto e Da fare sono due pulsanti in testa. |
| 3. Cruscotto: prima i numeri | Quattro numeri in testa che portano alle sezioni; gli avvisi sui dati in una riga sola, che si apre. |
| 4. Una porta per il costo del personale | «Costo per rotta» e «Costo della malattia» sono schede di Soldi → Costo del personale. |
| 5. Una porta per il carburante | Sezione Soldi → Carburante con tre schede: Rimborso e km, Spesa Q8 del mese, Q8 e telematica. La vecchia sezione si chiama «Telepass, fuel card e Area C». |
| 6. Panoramica dei Mezzi agli altri | La vede chi vede la Situazione per stazione (non i driver), senza i costi; la rotta massima solo a chi apre il Forecast. |
| 7. Giro delle novità | Riproposto a tutti, con le tappe di oggi davanti. |

In più: il giro del portale non scarica più i due dati settimanali che nessuna pagina usava (pacchi per driver e per station
per settimana). Le righe già salvate restano.

Resta da decidere: le pagine poco aperte da mettere in fondo, e la schermata per station.

## Una station in una schermata (17/12/2026, pomeriggio)

Il titolare: «fai la schermata per station». Fatta come settima scheda della Panoramica per area: `/panoramica/station`.
Senza una station scelta si vedono le sette a confronto, un riquadro per una; scelta una station, la domanda è «Come va DER2?»:
quattro numeri (margine, rotte contro forecast, persone, furgoni), dove sta tra le altre station su otto misure, ricavi e
costi per mese, costi per voce, persone e furgoni contro quello che serve, la scorecard di Amazon metrica per metrica,
cosa manca o scade, e le porte verso le pagine di sempre già filtrate sulla station. Nessun conto nuovo: sono i numeri delle
altre panoramiche. Insieme è arrivata la legenda di Amazon delle metriche: DSC = Delivery Success Conditions (prima il sito
diceva «significato non confermato»).
