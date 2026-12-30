# Prompt: l'app Android fa il giro completo, Amazon e Q8

Titolare 30/12/2026: «visto che ormai è quasi rodato, inizia a pensare a come aggiornare l'app per far fare il giro completo su
entrambi i siti; siccome al login Q8 mi chiede un OTP via SMS devi leggerlo in automatico dal mio telefono Samsung S24 Android…
lavora per step, controlla tutto per bene e fai un backup della vecchia app, dato che funziona».

## Risultato voluto

Si apre l'app, si fanno subito i due accessi e poi i due giri vanno da soli: prima Q8, poi Amazon. Q8 si può saltare (titolare 30/12/2026, dopo la prima prova). Il codice via SMS di Q8 si scrive da solo nella casella giusta.
L'app di prima resta sul telefono e continua a funzionare finché la nuova non è provata.

## Vincoli (non cambiarli senza dirlo al titolare)

- Password e codici restano nel telefono: l'app non li salva, non li manda al sito e non li scrive in nessun registro.
- **Niente permesso di leggere gli SMS.** Si usa «SMS User Consent» di Google: Android mostra quel solo messaggio e chiede «Consenti».
  Un tocco c'è sempre: senza, servirebbe dare all'app tutti gli SMS, e Android lo blocca alle app installate fuori dal Play Store.
- Il codice si scrive solo su `https://www.q8.it`, solo nella casella `#otp-code` e solo se è in vista. «Accedi» lo preme la persona.
- Se il codice non arriva all'app si scrive a mano: niente si ferma.
- Il codice dei due giri sta dentro l'app, mai scaricato. Solo letture (GET) sugli indirizzi già permessi.
- Unico permesso: Internet. Nessun ponte tra le pagine e il telefono.
- Ogni finestra del sito resta sul sito. Un blocco di un portale ferma solo quel giro.
- La firma è sempre la stessa.

## Fatti verificati il 30/12/2026

- Senza accesso `clienti-cartissimaq8.q8.it` risponde 403: l'app capisce così se si è dentro, senza leggere la pagina.
- Si entra da `https://www.q8.it`, «Accedi»; la casella del codice è `#otp-code`, sei cifre, nella stessa pagina.
- Le regole del portale permettono riquadri dello stesso indirizzo: la pagina «Le tue carte» si può aprire nascosta.

## Step, con il controllo che chiude ognuno

1. **Backup**: copia dell'app 2 nel database (`AppAndroid`, riga `apk-backup-2`). Controllo: stessa impronta del file in uso.
2. **Sito**: `/giro-q8?app=1`, ritorno dopo l'accesso, esito nell'indirizzo (`#fine`, `#fermato`). Controllo: prove e finto portale.
3. **App di prova** con un altro nome («Giro PROVA»), che si installa accanto a quella vecchia. Controllo: si costruisce, firma giusta,
   un solo permesso, si apre in un emulatore e fa i passi su portali finti.
4. **Prova sul telefono vero** (la fa il titolare): accesso Q8, SMS, i due giri. Da una sessione non si può fare.
5. **Solo dopo il suo sì**: la nuova diventa la versione 6 (la 3, la 4 e la 5 sono di prova) da scaricare dal sito, sopra la 2. Per tornare indietro si ricarica
   `apk-backup-2`, ma va disinstallata la 6: Android non accetta una versione più bassa.

## Da non fare

Niente avvio di notte o in secondo piano, niente accesso automatico, niente password salvate dall'app.
