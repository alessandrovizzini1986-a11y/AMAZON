# Prompt: «Come sta andando?», tipo per tipo

Titolare, 22/12/2026, guardando il grafico «Come sta andando?» di «In breve»:

> Occorre anche qua una modifica. Dobbiamo comparare next con next, same con same e SWA con SWA, e tra l'altro su DLO4
> c'è la micro cargo… perché ogni categoria di rotta ha una tariffa, e non vorrei che vedessimo una crescita di DVN1
> quando in realtà le next sono pompate dal same.

## Il problema

Il grafico sommava tutte le rotte di una station. Ma una rotta Next, una Same day, un ritiro SWA, un blocco di cargo bike
e un Micro Oversize hanno tariffe diverse: una linea che sale può voler dire più Next (bene) o solo più Same day al posto
delle Next (un'altra storia). Sommate, non si distingue.

## Due precisazioni del titolare, lo stesso giorno

> Cargo e micro su DLO4 sono la stessa cosa.

> Questo tipo di separazione vale per tutto, anche per il widget. […] Se ci sono altre sezioni che fanno questo tipo di
> comparazioni, tutte devono tenere separate queste categorie.

Quindi i tipi sono **quattro**, e la regola non è del grafico: è del sito.

## Cosa fare

1. **Quattro tipi, ognuno confrontato con sé stesso.** Sommati danno il totale di prima.
   - **Next**: le rotte next day a blocco pieno (7h48, 8h24, 9h; ORDT compreso). **Senza** la micro cargo.
   - **Same day**: come lo paga Amazon e come lo conta il forecast (mattino + il maggiore dei due giri del pomeriggio).
   - **SWA**: i ritiri (MFN pickup).
   - **Micro cargo**: cargo bike (2 blocchi da 3h54 = 1 rotta, regola del titolare del 10/12/2026) più Micro Oversize
     Parcels (un blocco = una rotta, come il sito lo ha sempre contato). Oggi solo DLO4.
2. **Le tre linee di sempre, per il tipo scelto**: rotte fatte, previste da Amazon negli stessi giorni, un anno fa nella
   stessa settimana. Stesse regole di prima (settimane complete, mele con mele, una linea c'è solo dove copre tutto).
3. **Si apre sulle Next**: è la domanda vera («stiamo crescendo?»). «Tutte insieme» resta, in fondo alla riga, e sotto
   la linea mostra di cosa è fatto il totale, settimana per settimana: così una crescita fatta di Same day si vede.
4. **Un tipo che lì non esiste non si mostra** (micro cargo fuori da DLO4, Same day dove non si fa).
5. **Le frasi sotto il grafico** (settimana prima, un anno fa) parlano del tipo scelto. Le rotte annullate la mattina
   restano di tutti i tipi insieme, e la frase lo dice.
6. **I numeri si scaricano** come sempre («Vedi i numeri», Excel). In «Tutte insieme» ci sono anche le colonne dei tipi.
7. **Widget del telefono e riquadro delle rotte di «In breve»**: stessa separazione. Nel connettore `tipi.next` non
   comprende più la micro cargo, che ha il suo `tipi.cargo` (rotte, previste, differenza); le soglie del semaforo delle
   Next si rifanno sulle Next a blocco pieno. Il totale delle rotte non cambia.
8. **Le altre sezioni che confrontano rotte** (Dati Amazon «Rotte contro forecast», previsione delle rotte, panoramiche):
   stessa separazione, in un secondo passo.

## Regole sui dati

- **Nessun conto nuovo.** Le rotte sono quelle di sempre (fattura > Harmony > giro); cargo bike e Micro erano già dentro le
  Next: si tirano fuori con la classe della fattura (`ND_CARGOBIKE`, `ND_MICRO`), la stessa di Harmony, e con il tipo di
  servizio del portale nei giorni del giro. Prova del nove: Next + Same + SWA + micro cargo = totale, ogni giorno.
- **Previste da Amazon**: il forecast ha il cargo bike (in rotte: 7 previste = 14 blocchi in fattura, controllato sui
  dati veri) e non ha il Micro Oversize. Le previste della micro cargo sono quelle del cargo bike, e il grafico lo dice:
  per questo le fatte stanno di solito un po' sopra (circa una rotta al giorno, il Micro).
- **Mancante non è zero.** Un giorno di cui non so dividere le Next (micro cargo non letta) resta fuori, non conta zero.
- Sul telefono: le pillole dei tipi su una riga che scorre, niente scorrimento laterale della pagina.

## Prove da fare prima di pubblicare

- Somma dei quattro tipi = totale, per ogni station e settimana, sui dati veri.
- DLO4: la micro cargo ha i suoi numeri e un anno fa vale zero (non c'era); le altre station non la mostrano.
- Il totale «Tutte insieme» è identico a quello di prima.
- Telefono a 390 punti e computer; nessun errore in pagina.
