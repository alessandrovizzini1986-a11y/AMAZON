# Compilare lo Zucchetti di GLS dal mese prima

Richiesta del titolare, 22/12/2026:

> «Per GLS, ma questo serve a me: io quando carico il file Zucchetti, considerato che vanno messi gli orari standard, devi
> leggerti lo Zucchetti del mese precedente e, considerando le date e i giorni, compilarmi quello nuovo. Se cambia una
> persona il sito si ferma e mi chiede: c'è Tizio in più, e mi chiede tutti i dati, giorni di lavoro e orario da mettere per
> ogni giorno. Se hai lo Zucchetti salvato fallo già tu.» Poi: «Veramente parlo di quello di dicembre.»

## Cosa c'era

- Lo Zucchetti di GLS è il file «GLS_AAAA_MM_Castelmaggiore_ Autisti.xlsm»: foglio ORARI, per ogni dipendente cinque righe
  (E1, U1, E2, U2 e TOTALE con la formula), una colonna per giorno del mese. Arriva **vuoto** ogni mese e va compilato con
  l'orario standard di ogni persona.
- Il sito lo leggeva già (`leggiZucchetti` in `src/domain/gls/verifica.ts`) per il controllo dell'orario di contratto nella
  Verifica GLS, ma non lo scriveva.
- Nell'archivio del sito il 22/12/2026 c'era solo lo Zucchetti di dicembre, vuoto (94 persone, nessun orario). Quello di
  novembre compilato non c'era: senza, dicembre non si può compilare.

## Cosa fa il sito adesso

Pagina **Compila lo Zucchetti di GLS** (`/presenze/gls/zucchetti`, chi ha `presenze.run`; pulsante nella Verifica GLS).

1. **I due file.** La pagina prende da sola gli Zucchetti già caricati tra i «File GLS del mese». Da compilare è quello del
   mese più avanti; gli orari si prendono da quello del mese prima che ha degli orari. Se manca, lo dice e lo chiede.
2. **L'orario solito.** Per ogni persona e per ogni giorno della settimana vale l'orario che nel mese prima ha avuto più
   spesso in quel giorno (a pari merito il più recente; i festivi del mese prima non contano se ci sono altri giorni uguali).
   Ogni data del mese nuovo prende l'orario del suo giorno della settimana.
3. **Dove si ferma.** Persona nuova (o senza orari nel mese prima), orario non regolare (un giorno della settimana con lo
   stesso orario meno di tre volte su quattro), part-time cambiato. Per ognuna chiede l'orario di ogni giorno della
   settimana e un «Va bene così». Finché ne resta una, il file non si scarica.
4. **Festivi.** Cosa scrivere nei festivi lo decide chi compila (vuoti, oppure l'orario normale): il sito non sceglie, e
   senza la scelta non si scarica. Un festivo in un giorno in cui nessuno lavorerebbe non fa domande.
5. **Il file.** Si scrivono solo le celle dell'orario dentro il file di partenza (`src/lib/gls/zucchettiFile.ts`): macro,
   formati, formule e protezione restano byte per byte. Prima di consegnarlo il sito lo rilegge e controlla che le ore
   scritte siano quelle del piano. Chi nel file ha già degli orari non si tocca.
6. **Dopo.** Il file compilato va anche tra i file GLS del sito: la Verifica GLS usa quello, e il mese dopo gli orari si
   prendono da lì.

## Regole da non cambiare senza dirlo al titolare

- Mai un orario inventato: senza il mese prima, o per una persona nuova, l'orario lo scrive chi compila.
- Mai scaricare un file con qualcosa di non deciso.
- Mai riscrivere il file con una libreria che lo rifà da capo: perderebbe le macro.
- Nomi e codici fiscali restano nel browser: al sito arriva solo il file, nell'archivio riservato dei file GLS.

## Prove

- Modello vero di dicembre (fuori dal repo), orari inventati: 94 persone, 8.460 orari scritti, ore rilette uguali al
  piano, dello zip cambiano solo il foglio e il libro, il file si apre e ricalcola i totali in un altro programma.
- Test: `tests/gls-compila-zucchetti.test.ts`.
