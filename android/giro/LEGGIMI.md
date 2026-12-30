# FleetDSP Giro (app Android)

Titolare 20/12/2026: «fai l'app Android». Il giro del portale Amazon dal telefono con un tocco: si apre l'app e il giro parte.

## Com'è fatta

Una schermata sola (`src/it/fleetdsp/giro/MainActivity.java`; dalla versione 3 una libreria sola, il pezzo di Google che chiede «Consenti» su un SMS):

- sotto, la pagina di `logistics.amazon.it`: si entra come sempre, password e codici si scrivono nella pagina di Amazon e restano nel telefono;
- quando si è dentro, l'app esegue su quella pagina **lo stesso codice del preferito** (`codiceSegnalibro(sito, "app")` di `src/lib/portale-sync/giro.ts`), che apre la finestra del sito `/giro-portale?app=1`;
- l'app mette quella finestra sopra la pagina di Amazon, nella stessa schermata. Le due pagine restano tutte e due in primo piano: il telefono non ne mette in pausa nessuna (nel browser del telefono due schede non lavorano insieme). Per il sito è un giro come dal computer: accesso normale, niente riquadro né biglietto.

Regole che non vanno cambiate senza dirlo al titolare:

- **Il codice del giro sta dentro l'app** (`assets/giro.js`, scritto quando si costruisce): l'app non scarica codice dal sito. Così il sito, anche se qualcuno lo manomettesse, non può far fare all'app niente di diverso dalle letture permesse (solo GET, solo i percorsi di `PERCORSI_PERMESSI`). Se il codice del giro cambia serve un'app nuova, come il preferito va rifatto.
- L'app non legge password, cookie o contenuti delle pagine, non ha ponti tra le pagine e il telefono (`addJavascriptInterface`), non accede ai file né alla posizione. Unico permesso: Internet.
- La finestra del sito resta sul sito (un collegamento verso altri indirizzi non si apre); la pagina di Amazon apre solo indirizzi `https`.
- Il giro di Amazon parte da solo una volta per apertura (e di nuovo se cambia il giorno); poi c'è il pulsante «▶ Giro».
- **Il percorso è guidato e non si va avanti se il passo prima non è fatto** (titolare 20/12/2026): la riga in alto dice il passo (accesso 1 di 2 Amazon, accesso 2 di 2 Q8, poi giro di Q8, giro di Amazon, «Fatto» o «Il giro si è fermato»; l'accesso al sito, se serve, lo chiede il primo giro); il pulsante del giro è spento finché non si è dentro il portale; chiudere a giro in corso chiede conferma. L'app capisce il passo solo dall'indirizzo della finestra del sito (`/login`, `/giro-portale`, ancora `#fine` o `#fermato` messa dal sito a giro chiuso): non legge le pagine.
- Se Android chiude il motore delle pagine (poca memoria, errore) l'app non si chiude: riapre la pagina di Amazon e lo dice; al terzo guasto in un minuto smette di riprovare.
- Non lavora in secondo piano e non manda notifiche.

## Il giro di Q8 (dalla versione 3)

Prompt in `docs/portale/PROMPT_app_giro_completo.md`. Il pulsante «Q8 ›» / «‹ Amazon» cambia a mano.

**L'ordine** (titolare 30/12/2026, dopo la prima prova: «fare subito i 2 login in modo da non tenermi impegnato, facendo prima il giro Q8
per evitare timeout e solo dopo Amazon, dandomi la possibilità di saltare il giro Q8»):

1. Accesso ad Amazon (di solito è già fatto), poi subito accesso a Q8. Q8 è l'ultimo accesso perché scade prima.
2. Da lì da solo: giro di Q8, poi giro di Amazon (la pagina di Amazon si riapre: se l'accesso è scaduto si vede).
3. **«Salta Q8 oggi»** c'è finché Q8 non è fatto, anche quando il sito non risponde (errore di rete o 5xx). «Rimetti anche Q8» lo riprende.
4. Se il giro di Q8 si ferma, si chiude o dura più di dieci minuti, parte Amazon lo stesso e alla fine l'app dice che Q8 non è finito.
5. Se Q8 è già finito oggi, riaprendo l'app non lo chiede più. Sul telefono resta scritta solo quella data.

- Apre `clienti-cartissimaq8.q8.it`: se risponde 403 non si è dentro e si apre `www.q8.it`, dove entra la persona. Dentro il portale parte `assets/giroQ8.js`, lo stesso codice del preferito Q8, che apre `/giro-q8?app=1`.
- **Codice via SMS**: SMS User Consent. Android mostra quel solo messaggio e chiede «Consenti»; l'app prende le sei cifre e le scrive in `#otp-code`, solo su `www.q8.it` e solo se la casella è in vista. Non preme «Accedi», non salva il codice, non lo manda al sito. Nessun permesso sugli SMS: non aggiungerlo. Se il mittente è in rubrica, o mancano i servizi di Google, Android non avvisa l'app e il codice si scrive a mano.
- Se Q8 cambia nome alla casella, l'app mostra il codice in alto e chiede di scriverlo.

## Il giro di Bettermile (dalla versione 5)

I giri di GLS (titolare 30/12/2026: «sempre saltabile»). L'accesso si chiede dopo quello di Amazon, prima di Q8; di solito resta valido e
non si vede niente. **Il giro è l'ultimo**: l'ordine è Q8, Amazon, Bettermile. «Salta Bettermile oggi» c'è finché il giro non è fatto.

- Bettermile è una pagina sola: l'app capisce di essere dentro quando la pagina chiede i dati dei giri a `bobby.gls-ecl.com` e nessuno risponde 401 o 403. Guarda solo a chi va la richiesta.
- Dentro parte `assets/giroBm.js`, lo stesso codice del preferito, che apre `/giro-bettermile?app=1`: i numeri di oggi e tre giorni passati. I giorni arretrati si recuperano dal computer.
- L'esito non resta sul telefono: durante il giorno si può rifare per aggiornare i numeri di oggi («Cambia» → Bettermile).
- «Cambia» in alto porta a uno dei tre portali.

## Costruirla

Serve l'SDK Android (strumenti da riga di comando, `build-tools;35.0.0` e `platforms;android-34`; con `build-tools;34.0.0` e Java 21 lo strumento `d8` si rompe) e Java 17 o più recente e Gradle (8.9 o più recente).

```bash
# la chiave della firma sta nel database, mai nel repo
NEON_URL=… node scripts/app-android-neon.mjs chiave /cartella/fuori/dal/repo
android/giro/build.sh <cartella SDK> <origine del sito> /cartella/firma.p12 /cartella/firma.pass <versione> /cartella/FleetDSP-Giro-<versione>.apk
NEON_URL=… node scripts/app-android-neon.mjs carica /cartella/FleetDSP-Giro-<versione>.apk <versione> "<nome>"
```

- **App di prova**: aggiungendo `prova` in fondo a `build.sh` esce «Giro PROVA», che si installa accanto all'app vera senza toccarla. Non si carica nel database.
- **Copia di riserva**: la versione 2 è nella riga `apk-backup-2` di `AppAndroid`. Per tornarci si rimette nella riga `apk`; chi ha già la nuova deve prima disinstallarla.

- `<versione>` è un numero intero che **cresce sempre** (il telefono rifiuta un'app con un numero più basso di quella installata).
- **La chiave è sempre la stessa**: un'app firmata con un'altra chiave non aggiorna quella installata (andrebbe disinstallata, perdendo l'accesso ad Amazon salvato). `salva-chiave` non sostituisce mai una chiave che c'è già.
- L'origine del sito finisce dentro l'app: se il sito cambia indirizzo l'app va rifatta.

## Dove si scarica

Nel sito: Amazon → Rotte fatte → «Il giro dal telefono» (`/portale-amazon/telefono`), pulsante «Scarica l'app per Android» (`/portale-amazon/telefono/app`, chi può fare il giro). Il file sta nella tabella `AppAndroid` (riga `apk`); la riga `chiave` non la legge nessuna pagina.

## Provarla

Da una sessione non c'è un telefono vero. Si può provare in un emulatore senza accelerazione (`ANDROID_I_WANT_MY_TCG=yes`, immagine `android-28;default;x86`, lenta ma parte), con un finto portale e il sito locale dietro i nomi veri (file `hosts` e un certificato di prova nel sistema dell'emulatore, avviato con `-writable-system`). Con Android 9 (motore delle pagine del 2018) il sito vero non gira: per i passi dell'app basta un finto sito con le stesse pagine e gli stessi indirizzi. Con Android 14 l'emulatore senza accelerazione non riesce a disegnare le pagine (il motore cade): serve solo a vedere che l'app parte e regge. Quello che un emulatore non dice: se Amazon accetta l'accesso dentro l'app e come si comporta il portale vero.

Dal 30/12/2026 non servono più il file `hosts` e il certificato: basta scrivere in `/data/local/tmp/webview-command-line` dell'emulatore
`_ --ignore-certificate-errors --host-resolver-rules="MAP * 10.0.2.2:8443"` e tenere un finto server https su quella porta. Provati così i
due giri in fila, il 403 di Q8, l'accesso con un modulo in una finestra nuova e l'app senza i servizi di Google. **Il «Consenti» sull'SMS
no**: l'immagine con i servizi di Google (Android 11) senza accelerazione si riavvia di continuo. Si prova sul telefono.

## Il diario (dalla versione 7)

Titolare 30/12/2026: «mettici un qualcosa di debug, che ti fa un md che ti posso caricare dal telefonino». Il pulsante **«Problema?»** in alto, sempre acceso, salva `diario-giro-<data>.md` nei Download e lo fa condividere. `Diario.java` scrive ogni passo su un file dell'app nel momento in cui succede: se l'app si pianta, alla riapertura c'è ancora.

- **Come si legge**: in testa telefono, motore delle pagine e chiusure ricordate da Android; poi le righe con l'ora. Da cercare per prime: `SCHERMATA BLOCCATA` (con il punto del codice), `PAGINA BLOCCATA`, `MOTORE DELLE PAGINE CADUTO`, `ERRORE DELL'APP`. Le righe «sito: [giro] …» sono i passi scritti dalla finestra del giro.
- Dentro mai password, codici, token né contenuti delle pagine; degli indirizzi solo sito e percorso.
- Una pagina che non risponde per mezzo minuto si chiude da sola e si riapre (da Android 10).

## Versioni

- **7** (30/12/2026, in prova): il diario; Bettermile si apre sull'elenco del giorno e non sulla mappa in diretta, perché 5 e 6 si sono piantate tutte e due appena partito quel giro. Quella per il sito sarà la 8.
- **6** (30/12/2026, in prova): Bettermile letto dalle API (tre giorni passati per volta) e **un portale aperto per volta**: quello da cui si esce si chiude davvero, l'accesso resta. La 5 si era chiusa da sola all'inizio di Bettermile, con quattro pagine aperte. Riaprendosi, l'app dice quando e perché si era chiusa (lo sa Android, dalla versione 11): il messaggio resta sul telefono. 
- **5** (30/12/2026, in prova): terzo giro, Bettermile. Si è chiusa da sola una volta.
- **4** (30/12/2026, in prova): prima i due accessi, poi Q8 e poi Amazon; «Salta Q8».
- **3** (30/12/2026, solo di prova): i giri diventano due, Amazon e poi Q8, con il codice dell'SMS scritto dall'app. Provata dal titolare sul telefono: tutti e due finiti senza errori, e l'elenco delle carte letto per la prima volta.

- **1** (20/12/2026): la prima. Non dice al sito che versione è; conosce gli esiti «fine» e «fermato».
- **2** (21/12/2026, titolare: «rifai l'app con la striscia giusta»): quando un giro finisce senza niente di nuovo la striscia
  in alto dice «✓ Niente di nuovo dall'ultimo giro» (esito «niente»). Il codice dentro l'app dice la versione nel saluto al
  sito (`app` nel messaggio «ciao»; la scrive `scripts/android-genera.mts`, che ora vuole la versione come terzo argomento:
  `build.sh` gliela passa). Il sito manda «niente» solo a un'app dalla 2 in su: alla 1 arriva «fine», così non resta ferma su
  «Giro in corso» (`src/domain/appAndroid.ts`).

Come il sito sa che c'è un aggiornamento: confronta la versione detta dall'app con quella del file nel database. Se l'app è più
vecchia lo dice a fine giro, e la pagina «Il giro dal telefono» riapre i passi (scarica, installa, apri, giro) con l'avviso
«C'è una versione nuova». L'app nuova si installa **sopra** la vecchia: stessa firma, l'accesso ad Amazon e al sito resta.

Provato e scartato: far dire la versione al nome del browser della finestra del sito (`setUserAgentString`). Una finestra
aperta dalla pagina di Amazon parte con il nome del browser di quella pagina e al sito il segno non arrivava (visto
nell'emulatore con Android 9). Non riprovarci: il saluto c'è sempre.
