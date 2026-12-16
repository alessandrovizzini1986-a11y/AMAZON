# Prompt: il giro prende anche Harmony, le fatture si spiegano da sole, il CSV del mese si scarica sempre

Titolare, 16/12/2026, dopo la prova con il preferito «spia» su Harmony (3 ZIP letti: DER1, DER2, DLO2, km uguali al controllo di Amazon):

> «sì procedi con la fase 2, poi ci rispieghi bene nel tutorial. PS non è ancora capitato ma domani capiterà, prima volta delle
> fatture: una volta che se le mangia da solo come funziona? si autocarica i pdf? mentre per i csv che utilizziamo per il controllo
> dei tracking? se non passano da me ho bisogno che in qualsiasi momento per qualsiasi mese posso scaricare o l'intero mese o il
> parziale a cui siamo arrivati. È importante che il processo sia semplice e poka-yoke.»

## Principio: poka-yoke
Chi fa il giro (titolare, Sara) deve fare **un gesto solo**: premere il preferito sul portale. Tutto il resto lo decide il sito.
Ogni errore possibile deve essere o impossibile o fermato dal sito con una frase che dice cosa fare:
- un preferito solo, con lo stesso nome di sempre; se è vecchio il giro si fa lo stesso e il sito dice come rifarlo (un minuto);
- un dato che Amazon dà sbagliato (altra station, altra settimana, file che non è uno ZIP) **non si salva** e si dice;
- un dato che manca è «manca», mai zero; un file parziale dice fino a che giorno arriva, nel nome e nella pagina;
- niente scelte durante il giro; le scelte (accendere Harmony, esportare le fatture) hanno un pulsante solo, nel posto dove si
  vedono i numeri;
- il passo nuovo (Harmony) sta **in fondo** al giro: se Amazon lo blocca, pacchi, rotte e fatture sono già salvati.

## 1. Harmony fase 2: lo ZIP dell'«Esportazione settimanale» lo scarica il giro
Cosa si è visto con la prova (solo indirizzi e nomi dei campi, nessun cookie):
- `GET /harmony/api/v2/work-summaries?serviceAreaId=…&sunday=AAAA-MM-GG` → per ogni giorno della settimana, sotto il codice
  dell'azienda (`amzn1.flex.provider…`), quanti fogli sono da verificare, completati, inviati, contestati. Da qui si prende il
  codice dell'azienda: resta nel browser, non si salva e non va nel repo.
- `GET /harmony/api/v2/worksheets/dspWeeklyReport.zip?localDate=…&providerId=…&serviceAreaId=…&demoInProd=false&demoInProdOverride=&end=1`
  → lo ZIP, lo stesso del pulsante. `/harmony/api/` è già tra i percorsi permessi del preferito.
- `serviceAreaId` è lo stesso che il giro ha già da `listStations`.

Cosa fare:
- **Preferito versione 3**: sa passare uno ZIP (controlla che inizi con `PK`, massimo 20 MB), come già fa con i PDF. Solo GET.
  Il preferito versione 2 continua a fare il giro di sempre: il sito salta Harmony e mostra come rifare il preferito.
- **Cosa leggere** (regola pura, con i test): per ogni station del giro la settimana in corso (da lunedì: la domenica non ha
  ancora giorni chiusi) e le settimane prima, fino a 4, che non sono **chiuse**. Chiusa = nel sito c'è un file estratto da
  martedì in poi della settimana dopo e nessun giorno ha rotte provvisorie. Così chi salta dei giorni recupera da solo.
  In modalità prova: settimana in corso, più quella prima fino a martedì.
- **Si assume** che `localDate` scelga la settimana (per la settimana in corso è verificato; per quelle prima si chiede il
  sabato). Se Amazon risponde con un'altra settimana il sito non salva e lo dice: così l'assunzione si verifica da sola.
- **Controlli prima di salvare**: station del file = station chiesta; settimana del file = settimana chiesta; c'è il «Service
  Details Report». Poi le regole della fase 1, identiche (`src/domain/harmony.ts`, `salvaHarmony`): un giorno si sostituisce solo
  con un file estratto dopo; al sito arrivano solo rotte, km e pacchi, mai nomi o ID dei driver; lo ZIP non si conserva.
- **Modalità** (AppConfig `portale.harmony`): `prova` (all'inizio) = il giro legge, mostra i numeri e li tiene da parte per la
  pagina, senza toccare le tabelle di Harmony; `attivo` = salva; `spento`. In Dati Amazon → Rotte e km pagati la prova si vede
  accanto a quello che c'è nel sito, con un pulsante solo per il super admin: «I numeri tornano: accendi il salvataggio».
- Un blocco di Amazon su Harmony (login, captcha, 403) ferma solo Harmony, e il giro risulta comunque fatto.
- Il caricamento a mano dello ZIP resta, come riserva.

## 2. Fatture: cosa succede quando le prende il giro
Risposta per il titolare (e per il tutorial): il giro guarda l'elenco delle fatture sul portale, scarica **solo i PDF che il
sito non ha** (mai quelle «in revisione»), li legge con lo stesso lettore di Fatture → Importa e registra le righe. Le fatture
arrivate così stanno in Fatture → Importa, riquadro «Arrivate dal giro del portale»: lì «Scarica Excel» o «Copia righe» danno
le righe da incollare in fatt_2026 e le segnano esportate. Rotte pagate meno, tariffe cambiate, incentivi Peak e fatturato si
aggiornano da soli.
Da fare: finora il PDF si leggeva e si buttava; chi trascinava i PDF a mano li ritrovava invece nell'archivio. Il giro deve
**mettere i PDF nell'archivio condiviso**, nella stessa sezione di quelli trascinati, così si ritrovano e si riscaricano.

## 3. CSV «Addetti alla consegna» del mese, sempre scaricabile
I CSV che servivano al controllo dei tracking non passano più dal titolare: i pacchi per driver e giorno li salva il giro
(`VolumeDriverGiorno`, nomi in `TransporterAmazon`) e le Presenze li usano già nei giorni senza CSV.
Serve, per qualsiasi mese, lo scarico del CSV **nello stesso formato di Amazon** (stesse colonne del vecchio preferito:
Data, Nome dell'addetto, ID addetto, Pacchi consegnati, Pacchi spediti, DCR, RTS, DNR, DPMO DNR, RTS %, DPMO RTS), con davanti
la colonna Station come il vecchio file «TUTTI»; DVN5 e DVN6 dentro DVN1 e DLZ3 dentro DLZ2, stesso driver sommato, come faceva
il vecchio preferito. Mese intero o parziale: il nome del file e la pagina dicono fino a che giorno arriva ogni station e
quali giorni mancano. Tutte le station o una sola. Sta in Presenze → Archivio file (dove si guardano i CSV) e si raggiunge da
Dati Amazon. La griglia «Cosa c'è e cosa manca» deve mostrare i giorni coperti dal portale: non sono CSV mancanti.

## 4. Tutorial
Giro delle novità nuovo per chi fa il giro (titolare e Sara): rifare il preferito (una volta), cosa prende ora il giro, cosa
fare delle fatture arrivate, dove si scarica il CSV del mese. Stesse cose nella «i» delle pagine toccate.

## Prove
- Test delle regole pure: settimane da leggere, controlli sullo ZIP, CSV del mese (colonne, figlie nella madre, parziale).
- Giro vero su un portale finto (stessa pagina, stesse risposte): preferito 3 con ZIP di esempio inventato, preferito 2 senza
  Harmony, ZIP della station sbagliata non salvato, blocco su Harmony che non rovina il giro.
- Gli ZIP veri del titolare letti solo fuori dal repo.
