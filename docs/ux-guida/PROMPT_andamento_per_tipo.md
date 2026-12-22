# Prompt: «Come sta andando?», tipo per tipo

Titolare, 22/12/2026, guardando il grafico «Come sta andando?» di «In breve»:

> Occorre anche qua una modifica. Dobbiamo comparare next con next, same con same e SWA con SWA, e tra l'altro su DLO4
> c'è la micro cargo… perché ogni categoria di rotta ha una tariffa, e non vorrei che vedessimo una crescita di DVN1
> quando in realtà le next sono pompate dal same.

## Il problema

Il grafico sommava tutte le rotte di una station. Ma una rotta Next, una Same day, un ritiro SWA, un blocco di cargo bike
e un Micro Oversize hanno tariffe diverse: una linea che sale può voler dire più Next (bene) o solo più Same day al posto
delle Next (un'altra storia). Sommate, non si distingue.

## Tre precisazioni del titolare, lo stesso giorno

> Cargo e micro su DLO4 sono la stessa cosa.

> Questo tipo di separazione vale per tutto, anche per il widget. […] Se ci sono altre sezioni che fanno questo tipo di
> comparazioni, tutte devono tenere separate queste categorie.

> Visto che tanto le SWA ce le abbiamo soltanto in DER1 e le micro solo in DLO4, fai SWA/micro, così io lo capisco: non
> c'è bisogno che facciamo un'altra colonna. Le micro, che abbiamo iniziato quest'anno, non si comparano [con un anno
> fa]: fa niente per ora.

Quindi i tipi sono **tre**, e la regola non è del grafico: è del sito.

## Cosa fare

1. **Tre categorie, le stesse in tutto il sito, ognuna confrontata con sé stessa.** Sommate danno il totale di prima.
   - **Next**: le rotte next day a blocco pieno (7h48, 8h24, 9h; ORDT compreso).
   - **Same day**: come lo paga Amazon e come lo conta il forecast (mattino + il maggiore dei due giri del pomeriggio).
   - **SWA/Micro**: i ritiri SWA (MFN pickup, oggi solo DER1) e la micro cargo (oggi solo DLO4): cargo bike, 2 blocchi da
     3h54 = 1 rotta (regola del titolare del 10/12/2026), e Micro Oversize Parcels, un blocco = una rotta, come il sito
     lo ha sempre contato. Fino al 22/12/2026 la micro cargo stava tra le Next.
2. **Alla fonte, non pagina per pagina.** La micro cargo passa dalla categoria delle next a quella dei ritiri dove le rotte
   si contano (fattura, Harmony, giro) e nel forecast: così grafico, riquadro delle rotte, Dati Amazon con il suo Excel,
   previsione delle rotte, panoramiche, Cruscotto, Totali a confronto, connettore e widget danno tutti lo stesso numero.
3. **Il grafico «Come sta andando?»** si apre sulle Next e ha la scelta del tipo; le tre linee (fatte, previste da Amazon,
   un anno fa) sono di quel tipo soltanto. «Tutte insieme» resta, in fondo alla riga, e sotto la linea mostra di cosa è
   fatto il totale, settimana per settimana: così una crescita fatta di Same day si vede.
4. **Un tipo che lì non esiste non si mostra** (SWA/Micro fuori da DER1 e DLO4, Same day dove non si fa).
5. **Le frasi sotto il grafico** (settimana prima, un anno fa) parlano del tipo scelto. Le rotte annullate la mattina
   restano di tutti i tipi insieme, e la frase lo dice.
6. **I numeri si scaricano** come sempre («Vedi i numeri», Excel). In «Tutte insieme» ci sono anche le colonne dei tipi.
7. **Riquadro delle rotte e widget del telefono**: la colonna «SWA» diventa «SWA/Micro», senza colonne in più. Nel
   connettore i campi sono quelli di prima (`tipi.next`, `tipi.same`, `tipi.swa`, `tipi.altro`): cambia cosa c'è dentro
   `next` (senza micro cargo) e `swa` (con). Le soglie del semaforo delle Next si rifanno sulle Next a blocco pieno.

## Regole sui dati

- **Nessun conto nuovo.** Le rotte sono quelle di sempre (fattura > Harmony > giro) e si contano come prima; cambia solo
  la categoria: la micro cargo si riconosce dalla classe della fattura (`ND_CARGOBIKE`, `ND_MICRO`), la stessa di Harmony,
  e dal tipo di servizio del portale nei giorni del giro. Prova del nove: Next + Same + SWA/Micro = totale, ogni giorno,
  e il totale è identico a prima.
- **Previste da Amazon**: il forecast ha il cargo bike (in rotte: 7 previste = 14 blocchi in fattura, controllato sui
  dati veri) e non ha il Micro Oversize. Le previste di SWA/Micro sono i ritiri più il cargo bike, e il grafico lo dice:
  a DLO4 le fatte stanno di solito un po' sopra (circa una rotta al giorno, il Micro). I ritiri Amazon li scrive solo per
  un paio di settimane, il cargo bike fin dove arriva il file: l'orizzonte delle previste di SWA/Micro è di ogni station.
- **Mancante non è zero.** Un giorno di cui non ho la divisione per tipo resta fuori, non conta zero.
- Sul telefono: le pillole dei tipi su una riga che scorre, niente scorrimento laterale della pagina.

## Prove da fare prima di pubblicare

- Somma dei tre tipi = totale, per ogni station e settimana, sui dati veri; totali e previste identici a prima.
- DLO4: SWA/Micro ha i suoi numeri e un anno fa vale zero (non c'era); DER1 ha i ritiri; le altre station non la mostrano.
- Il totale «Tutte insieme» è identico a quello di prima.
- Telefono a 390 punti e computer; nessun errore in pagina.
