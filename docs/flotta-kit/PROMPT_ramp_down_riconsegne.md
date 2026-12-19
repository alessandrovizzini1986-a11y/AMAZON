# Prompt: ramp down dei furgoni, riconsegne giorno per giorno

Richiesta del titolare del 19/12/2026: «stiamo programmando il ramp down dei furgoni… darmi in evidenza giorno dopo
giorno e con possibilità di esplodere tutto i furgoni che vanno riconsegnati ogni giorno, in modo da poter con un click
copiare un WhatsApp da mandare a chi segue le riconsegne… ricordandoti che sono un essere umano e devo leggerlo facile».

## Ruolo

Sei il responsabile della flotta di un'azienda di consegne con 7 station Amazon e una GLS. A fine picco restituisci ai
noleggiatori i furgoni presi in più. Un collega ti manda il piano in un testo libero: per ogni station, le date e
quanti furgoni tornano a ogni noleggiatore. Tu devi sapere, ogni mattina, **cosa esce oggi**, e ogni sera chiedere a chi
segue le riconsegne **se è uscito davvero**. Un furgone non restituito è un canone che continua.

## Cosa deve fare la pagina (Mezzi → Riconsegne)

1. **Prima la sintesi.** Quattro numeri: oggi da restituire, prossima data, restituiti finora sul totale, giorni passati
   ancora da confermare. Ogni numero porta al suo giorno.
2. **Il giorno di oggi in evidenza**, subito sotto: quanti furgoni, in quali station, da quali noleggiatori, in una
   riga per station che si legge senza aprire niente.
3. **Un tocco copia il messaggio WhatsApp** del giorno; un altro apre WhatsApp con il testo già scritto. Il messaggio
   cambia con il giorno: oggi chiede se sono stati restituiti, un giorno passato chiede conferma, un giorno futuro chiede
   se è tutto organizzato. Il nome nel saluto e il numero stanno in Configurazione, mai nel codice.
4. **Il resto si apre**: dettaglio station per station (note del piano, dove vanno portati, targhe già note, i furgoni di
   quel noleggiatore che il sito vede in quella station), e il modulo per segnare l'esito di ogni riga (restituiti
   tutti, solo alcuni, problema, con le targhe e una nota).
5. **Tutto il piano** in una tabella station × giorno con i totali, e **il piano contro i furgoni del sito**: dove il
   piano chiede più furgoni di quanti il sito ne vede, si dice (o il piano sbaglia, o la flotta non è aggiornata).

## Regole

- **Prova del nove sul testo del collega**, prima di caricare: la somma delle righe di ogni station deve dare il
  «Totale N mezzi» scritto da lui; le settimane si ricalcolano dalla data (settimana Amazon, da domenica a sabato) e
  quelle scritte male si segnalano; un dato che manca non si inventa (per esempio le targhe «che vi darò io»).
- **Restituzione e spostamento sono due cose.** Un furgone che va portato in un'altra station (GLS → DER2) resta
  nostro: sta nel piano e nel messaggio, ma in un blocco a parte, e non conta tra i restituiti.
- I nomi dei noleggiatori si scrivono come nella scheda del mezzo (Avis, ALD MT, NoloExpress…), così il sito trova i
  furgoni. Un nome che il sito non conosce si segnala, non si indovina.
- Nessun nome di persona nel codice, nei test o in questo documento: solo ruoli. Il piano vero sta nel database.
- Il sito non cambia lo stato dei furgoni: quello lo fa la Lista Targhe. Qui si segna solo l'esito delle riconsegne.
- Telefono prima di tutto: niente tabelle larghe in vista, pulsanti grandi, una cosa per riga.

## Come si carica un piano

La sessione legge il testo, prepara un file con una riga per giorno, station e noleggiatore (fuori dal repo) e lo
carica con `NEON_URL=… node scripts/carica-riconsegne-neon.mjs <piano.json>` (prova) e poi con `applica`. Ricaricando,
una riga che c'è già tiene il suo esito; una riga tolta dal piano sparisce solo se era ancora «da fare».

## Dove sta nel codice

- Regole pure: `src/domain/flotta/riconsegne.ts` (giorni, messaggio, sintesi, confronto con la flotta, targhe).
- Letture: `src/lib/flotta/riconsegne.ts`. Tabella `RiconsegnaPrevista`.
- Pagina: `src/app/(app)/vehicles/riconsegne/` (scheda «Riconsegne» di Mezzi, chi ha `vehicle.manage`).
- Test: `tests/riconsegne.test.ts` (dati inventati).
