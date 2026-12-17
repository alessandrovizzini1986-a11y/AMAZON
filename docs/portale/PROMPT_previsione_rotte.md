# Rotte: forecast, rotte vere e previsione

Richiesta del titolare, 17/12/2026: «Una delle prime cose nella home page è vedere un grafico con forecast e rotte
effettive delle ultime 3 week compresa quella attuale, con pulsante per selezionare YTD e le singole DS, e visto
l'andamento mi deve fare anche una previsione della settimana dopo, quindi chiudere la week attuale e dirmi secondo lo
storico in realtà quanto andrò a fare. Puoi creare questo algoritmo predittivo per me?»

## Prompt da analista

Amazon manda ogni settimana un forecast delle rotte, station per station e giorno per giorno. Il titolare organizza
persone e furgoni su quel numero, ma quello che conta è quante rotte farà davvero. Devi dirgli, con i soli dati che il
sito ha già:

1. Come sta andando: forecast contro rotte vere, nelle ultime 3 settimane giorno per giorno e da inizio anno settimana
   per settimana, per tutte le station o una sola.
2. Come chiude la settimana in corso: le rotte già fatte più quelle che farà nei giorni che mancano.
3. Quanto farà la settimana prossima.

Regole di metodo:

- La previsione non si sceglie a gusto. Proponi più metodi semplici e spiegabili, rifalli su ogni settimana passata **con
  il forecast che avevi allora** (non quello corretto dopo: sarebbe barare), e tieni quello che ha sbagliato meno.
- Di ogni previsione di' quanto ha sbagliato nel passato e dentro quale fascia è caduto il vero.
- Se lo storico non migliora il forecast di Amazon, dillo: il forecast puro è un metodo come gli altri e può vincere.
- Un giorno senza dato non è zero. Un festivo senza rotte nel forecast è zero vero.
- Nessun avviso automatico e nessun altro numero del sito cambia per colpa della previsione.

## La ragionata

**Rotte vere.** Una sola fonte per giorno e station, nell'ordine del sito: fattura (rotte fatturate, `contaRotte`), poi
Harmony (rotte pagate, contate come la fattura), poi il giro (rotte eseguite). Oggi sono le rotte già assegnate:
provvisorie, non entrano nelle «fatte». Nessun conteggio nuovo.

**Forecast «com'era».** Ogni file di forecast ha una versione: la domenica della settimana in cui Amazon lo ha emesso.
Per ogni giorno il sito ricostruisce tre forecast: quello in uso oggi (ultima versione), quello che c'era nella settimana
del giorno (serve per «chiudere la settimana») e quello della settimana prima (serve per «la settimana dopo»). È la
stessa regola di `statoAlla`. Rotte del giorno = next day + same day del mattino + il maggiore dei due cicli del
pomeriggio, come nel resto del sito.

**I metodi.** Tutti partono dal forecast e lo moltiplicano per un fattore = rotte vere ÷ forecast in una finestra di
settimane già note: forecast puro (fattore 1); per station sulle ultime 4, 8 o 26 settimane; per station e giorno della
settimana su 8 o 26; media tra la station e tutte le station su 4; correzione a metà su 8. Il fattore resta tra 0,6 e
1,4: fuori da lì è quasi sempre un dato sbagliato.

**La prova (17/12/2026, 26–27 settimane provate, errore medio sul totale della settimana di tutte le station):**

| Metodo | Chiusura della settimana | Settimana dopo |
|---|---|---|
| forecast puro | 3,30% | **4,10%** |
| station, 4 settimane | 3,45% | 4,89% |
| station, 8 settimane | 3,52% | 4,96% |
| station e giorno, 8 settimane | 3,50% | 4,95% |
| station + tutte, 4 settimane | 3,45% | 4,90% |
| station, 26 settimane | **2,89%** | 4,05% |
| station e giorno, 26 settimane | 2,90% | 4,04% |
| correzione a metà, 8 settimane | 3,29% | 4,43% |

Cosa dice: le finestre corte inseguono il rumore e fanno peggio del forecast di Amazon. La finestra lunga coglie un
piccolo scarto stabile (Amazon dà un po' meno di quanto scrive) e migliora la chiusura della settimana; per la settimana
dopo il guadagno è di mezzo decimo, quindi vince il forecast puro (a meno di un decimo di distanza vince il più semplice).
La scelta si rifà da sola a ogni caricamento: se un giorno un altro metodo farà meglio, il sito lo userà.

**La fascia.** Dagli scarti delle prove (vero ÷ previsto − 1) si prendono il 10° e il 90° percentile: 8 settimane su 10
il vero è caduto lì dentro. Per la settimana in corso la fascia si applica solo ai giorni che mancano.

**Limiti.** Il forecast di Amazon è già buono: il valore aggiunto è soprattutto la chiusura della settimana e la fascia.
La previsione non sa niente di scioperi, meteo o tagli decisi da Amazon all'ultimo. A Natale e a fine anno lo storico ha
poche settimane simili. Per una station sola l'errore è più alto che sul totale (circa 4–6%).

## Aggiornamenti del 17/12/2026

**Errore station per station** (titolare: «guarda l'errore anche DS per DS»). Per una station sola l'errore è più alto
che sul totale, perché sommando le station gli scarti in parte si compensano. Con il metodo scelto e lo storico lungo
(43–44 settimane provate), chiusura della settimana / settimana dopo: DER1 5,0% / 5,0%, DER2 4,1% / 4,4%, DLO2 5,5% / 6,4%,
DLO4 3,8% / 5,3%, DLO5 4,4% / 6,1%, DLZ2 3,2% / 4,7%, DVN1 4,4% / 5,2%; totale 3,2% / 4,0%. Scegliendo una station la
pagina mostra il suo errore e la sua fascia. Il metodo resta uno solo per tutte, scelto sul totale: così la somma delle
station dà sempre il totale. Un metodo diverso per station migliorerebbe di pochi decimi (il più grande: DER1 sulla
chiusura, da 5,0% a 4,8%): non vale la complicazione, e scegliere il metodo station per station sulle stesse settimane
su cui lo si misura dà un errore troppo ottimista.

**Guardare avanti** (titolare: «quanto ho di forecast? quanto ho fatto l'anno scorso? e quanto avevo di forecast l'anno
scorso?… anche dove non ho forecast ma ho storico»). Vista «Guarda avanti»: per la settimana in corso e le dieci dopo,
una riga con forecast di Amazon, rotte fatte nella stessa settimana di un anno fa (52 settimane prima, così i giorni
coincidono), forecast di un anno fa (com'era la settimana prima; nel sito i forecast partono da gennaio 2026) e «quanto
mi aspetto». Dove il forecast copre la settimana comanda il forecast; dove non c'è ancora: rotte di un anno fa ×
andamento di quest'anno (ultime 8 settimane contro le stesse di un anno fa, a parità di station: una station che un anno
fa non c'era resta fuori da tutti e due i lati). Provata sulle ultime 26 settimane con un mese di anticipo, questa stima
sbaglia in media del 5,4%.

**Storico più lungo.** Per avere «un anno fa» lo storico ora parte da quasi due anni prima. Le settimane provate
diventano 43–44 e per la settimana dopo vince anche lì la finestra di 26 settimane per station (errore 4,0%); la
chiusura resta sulla finestra di 26 settimane (3,2%). La tabella qui sopra è quella della prima misura, con 26–27 settimane.

**Mele con mele: next day, MFN pickup, same day** (titolare: «considera le next (quelle da 7.48, 9 o 8.24), MFN pickup e
same… tu come faresti? dobbiamo valutare mele con mele»). Ragionata:

- I tre tipi sono quelli che il sito usa già in «Rotte contro forecast», verificati sulle fatture: **next day** = le voci
  next day della fattura tranne l'MFN (Standard Parcel da 7h48, 8h24 e 9 ore; il cargo bike vale mezza rotta), **MFN
  pickup** = la voce «MFN Pickup», **same day** = giro del mattino + il maggiore dei due del pomeriggio. Dal lato del
  forecast: next = next day del file meno l'MFN, MFN = le righe MFN, same = A + max(B, C). Sommati danno il totale di
  prima, sia per le rotte sia per il forecast: niente conteggi nuovi.
- Perché dividerli: il forecast di Amazon non sbaglia allo stesso modo. Nelle ultime 26 settimane le rotte vere sono
  state il 98,7% del forecast sul next day, il 107–115% sull'MFN, il 95–97% sul same day. Un rapporto solo li mischia.
- Ogni tipo ha la sua previsione (suo forecast, sue rotte vere, suo metodo scelto con la stessa prova); **il totale è la
  somma dei tre**. Errore medio con lo storico lungo, chiusura della settimana / settimana dopo: next day 3,0% / 3,7%,
  MFN pickup 16% / 17%, same day 8,4% / 11,5%; totale 3,2% / 3,9% (prima, tutto insieme, 3,2% / 4,0%). MFN e same sono
  poche rotte: sbagliano di più in percentuale ma pesano poco.
- Un giorno in cui Amazon prevedeva zero rotte di un tipo e se ne sono fatte conta come errore del forecast (prima quei
  giorni restavano fuori dalla prova); un giorno a zero senza rotte è un festivo e non rende la settimana incompleta.
- Amazon dà l'MFN pickup solo per un paio di settimane: dopo, il suo forecast **manca, non è zero**. In «Guarda avanti»
  l'MFN di quelle settimane viene dallo storico (un anno fa × andamento del tipo) e la riga lo dice (†).
- Un anno fa e andamento si confrontano tipo per tipo e a parità di station. La stima dallo storico, provata con un mese
  di anticipo: next day 5,2%, MFN pickup 25%, same day 19%, totale 5,3%.
- Numeri del 2025 dalle fatture (prova del 9: i tre tipi sommati danno le rotte fatturate): fino al 5 dicembre next day
  76.305, MFN pickup 1.777, same day 9.506; nel 2026 alla stessa data 96.135, 1.721 e 10.983.

**La rotta massima: quanti furgoni servono** (titolare: «il numero totale delle rotte mi serve per capire il personale, ma
per capire il numero di furgoni comandano le massime rotte next, same e swa. Sempre per DS»). La rotta massima di una
settimana è il giorno con più rotte che occupano un furgone nello stesso momento: next day senza cargo bike + MFN pickup
+ il giro same day più grande (i giri same day sono in orari diversi). È la regola che il Cruscotto usa già
(`piccoStessoGiorno`): verificato, i numeri coincidono. Per più station si sommano le massime di ognuna, perché ogni
station ha i suoi furgoni. La massima effettiva viene dalle fatture con la stessa regola (solo settimane tutte in fattura:
Harmony e giro non distinguono i giri same day). Lo storico delle massime ha una riga per station e settimana e la
stessa forma dello storico dei giorni: prova sulle settimane passate, previsione, «guarda avanti» e stima da un anno fa
sono le stesse funzioni. Misurato: per la rotta massima il forecast di Amazon così com'è è già il metodo migliore
(errore medio 3,0% nella settimana, 3,5% la settimana prima); la stima da un anno fa, con un mese di anticipo, 5,1%.

**In più o in meno?** (titolare: «sbagliando del 3% in più o in meno? me lo indichi week per week?»). L'errore medio non
ha segno. Aggiunto lo scarto con il segno, (previsto − effettive) ÷ effettive: in sintesi (media, quante settimane troppo
alta e troppo bassa) e settimana per settimana con il totale. Sui dati veri gli errori sono quasi a metà: chiusura della
settimana +0,3% in media (troppo alta 22 settimane su 44, in media +3,5%; troppo bassa 22, −2,9%); settimana prossima
+1,2% (25 alte, +4,3%; 18 basse, −3,3%); rotta massima −0,2% e 0,0%.

**Parole** (titolare: «dal forecast lo capisco, dallo storico cosa vuol dire? scrivi rotte effettive se le abbiamo fatte
realmente»). «Rotte effettive» = fatte davvero (non «rotte vere»); al posto di «dallo storico» c'è «stima da un anno fa»,
spiegata per esteso: le effettive della stessa settimana di un anno fa, corrette con l'andamento di quest'anno.

**Totali** (titolare: «nelle tabelle, in generale, voglio i totali»): ogni tabella del riquadro ha la riga del totale
(della rotta massima «la più alta»), compresi «Vedi i numeri» e la tabellina dei tipi nelle schede.

## Cosa è stato fatto

- Regole pure: `src/domain/forecast/previsioneRotte.ts` (`forecastPerGiorno`, `fattori`, `backtest`, `scegliMetodo`,
  `fascia`, `prevedi`, `serieGiorni`, `serieSettimane`), test in `tests/previsioneRotte.test.ts` su dati inventati.
- Lettura: `src/lib/portale-sync/previsioneRotte.ts` (`storicoRotte`: somme del forecast fatte dal database per file,
  station e giorno; rotte fatturate da `datiTagli`; settimane non ancora fatturate da `rotteForecastSettimana`; in cache
  con `versioneDati`).
- Pagina: primo riquadro di `/panoramica` (`src/components/panoramica/RottePrevisione.tsx`): pulsanti «Ultime 3
  settimane» / «Da inizio anno» e le station (`?rv=3s|ytd&rds=DER1`), due schede (chiusura e settimana prossima),
  grafico, «Vedi i numeri», «Vedi i metodi provati».
