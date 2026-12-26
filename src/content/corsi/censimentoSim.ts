/**
 * Corso "Censimento delle SIM": il compito dato dal titolare a chi lo segue il 10/12/2026 (dal 14/12/2026 al 15/01/2027).
 * Nel testo solo i ruoli (operations, dispatcher): i nomi veri sono nella notifica, nel database.
 * Regole in src/domain/telefoni/censimentoSim.ts.
 */
import type { Corso } from "@/domain/corsi/corsi";
const PAGINA = { href: "/telefoni/censimento", label: "Apri il Censimento SIM" };

export const CORSO_CENSIMENTO_SIM: Corso = {
  id: "censimento-sim",
  titolo: "Censimento delle SIM",
  descrizione: "Come chiedere a tutte le station, con un solo file su SharePoint, a chi è ogni SIM che paghiamo; come seguire il lavoro e perché nessun numero si chiude per sbaglio.",
  perChi: "Chi segue il censimento delle SIM, e chi aiuta.",
  // da leggere, senza test: al posto degli esercizi i consigli pratici (titolare 10/12/2026)
  guida: true,
  lezioni: [
    {
      slug: "a-cosa-serve", titolo: "A cosa serve il censimento", minuti: 5,
      obiettivo: "Sapere perché si fa, quanto dura e qual è la regola che non si tocca.",
      testo: `Paghiamo a Wind **circa mille SIM**. Per molte sappiamo la station, ma non sempre chi le usa davvero. Il censimento serve a dare un padrone a **ogni** numero: chi lo usa, con quale ruolo, oppure se è fermo.

**Le date**

| | |
|---|---|
| Inizio | **lunedì 14 dicembre 2026** |
| Scadenza | **venerdì 15 gennaio 2027** |

C'è un mese, feste comprese: si può essere tranquilli, ma non si lascia andare.

**Ogni 6 mesi.** Il censimento si rifà sempre: il **14 giugno** (scadenza 15 luglio) e il **14 dicembre** (scadenza 15 gennaio). Il giorno di inizio ti arriva la notifica in campanella e sul telefono; ogni volta si scarica un file nuovo, con i numeri di quel momento.

**La chiave è il numero di telefono**

I dispatcher non conoscono l'ICCID (il codice lungo stampato sulla SIM) e **non serve**: il sito lo ritrova da solo dal numero. A loro chiediamo solo, per ogni numero:

- l'**uso**: Assegnato, Rotazione, Ufficio, Ferma, Non trovata, Non è nostra;
- **a chi** è assegnato e con quale **ruolo**.

**Tutte le SIM che funzionano**

Vanno dichiarate tutte, anche quella dentro un telefono rotto o dimenticata in un cassetto: per quelle c'è l'uso **Ferma**. Quali chiudere lo decide il titolare dopo, guardando l'elenco.

**La regola d'oro**

**Una risposta sola non fa mai chiudere un numero.** Se una station scrive «Non trovata» o «Non è nostra», il numero resta in sospeso: magari ce l'ha un'altra station. Prima di chiudere ci sono tre controlli e l'ultima parola è del titolare. Lo vediamo nell'ultima lezione.`,
      esercizi: [],
      consigli: [
        "Prima di partire apri la pagina Censimento SIM e guarda quanti numeri ha ogni station: DLO2 ne ha più di 200, saprai già chi avrà più lavoro.",
        "Segnati in calendario: lunedì 14 dicembre partenza, ogni lunedì il controllo dell'avanzamento, l'8 gennaio l'ultimo sollecito, il 15 gennaio la scadenza.",
        "Le feste rallentano tutto: chiedi di compilare almeno i numeri degli autisti fissi prima del 23 dicembre.",
        "Se qualcuno ti chiede «allora questa la chiudiamo?», la risposta è sempre la stessa: prima si finisce il censimento, poi decide il titolare.",
      ],
      approfondisci: [PAGINA],
    },
    {
      slug: "chi-compila", titolo: "Primo passo: chi se ne occupa", minuti: 5,
      obiettivo: "Sapere a chi chiedere per primo e chi deve rispondere in ogni station.",
      testo: `Prima di mandare il file chiedi agli **operations** (per il primo giro i nomi sono nella notifica che hai ricevuto) **chi, in ogni loro station, si occupa del censimento**. Di solito è un dispatcher, ma lo decidono loro.

**Cosa chiedere agli operations**

1. Il nome della persona che compila per ogni station (DER1, DER2, DLO2, DLO4, DLO5, DLZ2, DVN1 e GLS).
2. La sua email aziendale, per condividerle il file.
3. Che la persona scelta raccolga **tutti** i numeri della station, non solo quelli degli autisti.

**Di chi sono i numeri da dichiarare**

| Ruolo | Esempio |
|---|---|
| Autista | il telefono del giro, personale o a rotazione |
| Dispatcher | il telefono dell'ufficio della station |
| Resp. mezzi | il telefono di chi segue i furgoni |
| Operation | il telefono dell'operations |
| Supervisor | il telefono del supervisor |

Vale per le station Amazon **e per GLS**.

**Quando**

Scrivi agli operations **il primo giorno del giro** (lunedì 14 dicembre per il primo), così entro metà settimana hai i nomi e puoi condividere il file. Se un operations non risponde entro due giorni, ricordaglielo: senza la persona giusta la station resta vuota.

**Regola da ricordare:** prima i nomi di chi compila, poi il file.`,
      esercizi: [],
      consigli: [
        "Manda agli operations un messaggio solo, con l'elenco delle loro station: «Chi compila per DER1? E per DER2?». A una domanda chiara si risponde prima.",
        "Fatti dare nome ed email aziendale di chi compila: l'email ti serve per condividere il file su SharePoint.",
        "Se l'operations indica sé stesso va benissimo: l'importante è che ogni station abbia un nome.",
        "Tieni un piccolo elenco station → chi compila → giorno in cui ha ricevuto il file: ti serve per i solleciti.",
        "GLS è una station a sé, con la sua scheda: non dimenticarla.",
      ],
      approfondisci: [PAGINA],
    },
    {
      slug: "il-file", titolo: "Il file unico", minuti: 7,
      obiettivo: "Sapere com'è fatto il file e cosa deve scrivere ogni station.",
      testo: `Il file si scarica da **Mezzi → Telefoni e SIM → Censimento SIM → Scarica il file del censimento**. Ha sempre i numeri di oggi: scaricalo **una volta sola**, all'inizio.

**Le schede**

| Scheda | Cosa c'è |
|---|---|
| Istruzioni | cosa fare, in breve, per chi compila |
| DER1 … DVN1, GLS | i numeri che il sito attribuisce a quella station, già scritti |
| Senza station | i numeri che il sito non sa di chi siano |
| Numeri in più | dove una station scrive i numeri che ha in mano e non trova nella sua scheda |
| Avanzamento | quanti numeri sono compilati, scheda per scheda (si aggiorna da solo) |

**Le colonne da compilare (celle gialle)**

- **Uso**, dal menu: Assegnato, Rotazione, Ufficio, Ferma, Non trovata, Non è nostra.
- **Assegnato a**: nome e cognome. Se c'è già un nome, va controllato.
- **Ruolo**, dal menu. **Note**. **Compilato da**: chi ha scritto.

Ogni titolo di colonna ha una **nota**: passandoci sopra con il mouse si legge cosa scrivere.

**Le protezioni**

Si scrive solo nelle celle gialle: numero e ICCID non si cambiano, le righe non si cancellano. Nel file **non ci sono PIN, PUK e IMEI**.

**Il numero nella scheda sbagliata**

Se DER1 ha in mano un numero che è nella scheda GLS, **non lo tocca lì**: lo scrive in **Numeri in più** con la station DER1. Il sito incrocia le due risposte e sposta il numero a DER1.

**Regola da ricordare:** ognuno compila la sua scheda; i numeri degli altri si segnalano in «Numeri in più».`,
      esercizi: [],
      consigli: [
        "Prima di condividerlo aprilo e prova tu: scegli un uso dal menu e poi annulla. Così sai cosa vedranno i dispatcher.",
        "Il file si scarica una volta sola: se lo riscarichi a metà lavoro e lo sostituisci su SharePoint, si perdono le risposte già date.",
        "Insegna a tutti Ctrl+F (su Mac Cmd+F): è il modo più veloce per trovare un numero in tutto il file.",
        "Se un dispatcher ti dice «non riesco a scrivere», è quasi sempre su una cella bianca: si scrive solo in quelle gialle.",
        "Chiedi a ogni station di dare un'occhiata alla scheda «Senza station»: spesso ci sono numeri loro.",
      ],
      approfondisci: [PAGINA],
    },
    {
      slug: "sharepoint", titolo: "Condividere su SharePoint", minuti: 6,
      obiettivo: "Mettere il file su SharePoint in modo sicuro e mandare il messaggio giusto.",
      testo: `**Come si condivide**

1. Carica il file su SharePoint, in una cartella aziendale.
2. Premi **Condividi** e scegli **Persone specifiche**: metti solo le persone indicate dagli operations (più gli operations stessi, se vogliono vedere).
3. Lascia il permesso **Può modificare**.
4. **Mai** «Chiunque abbia il collegamento»: nel file ci sono numeri e nomi di colleghi.

Se qualcuno sbaglia (cancella, scrive sopra), SharePoint tiene la **cronologia delle versioni**: si torna a quella di prima.

**Il messaggio da mandare**

Copialo e cambia solo il collegamento:

> Ciao, stiamo facendo il censimento di tutte le SIM aziendali. Nel file condiviso trovi una scheda per la tua station con i numeri già scritti: per ognuno scegli l'Uso (Assegnato, Rotazione, Ufficio, Ferma, Non trovata, Non è nostra), scrivi a chi è assegnato e il ruolo. Servono tutti i numeri che funzionano, anche quelli dentro telefoni rotti. Se hai un numero che non è nella tua scheda, scrivilo in «Numeri in più». Non serve l'ICCID. Scadenza: 15 gennaio. Grazie!

**I solleciti**

Ogni **lunedì** guarda la scheda «Avanzamento» (o la pagina del sito) e scrivi a chi è indietro. A una settimana dalla scadenza, sollecita chi non ha finito con l'operations in copia.

**Regola da ricordare:** condividi solo con persone specifiche, mai con un link aperto a tutti.`,
      esercizi: [],
      consigli: [
        "Condividi → Persone specifiche → Può modificare. Mai «Chiunque abbia il collegamento».",
        "Nel messaggio metti sempre il collegamento al file e la scadenza ben in vista.",
        "Il lunedì mattina apri la scheda «Avanzamento», fai una foto dello schermo e mandala agli operations: vedere la classifica fa muovere chi è indietro.",
        "Se qualcuno rovina il file: in SharePoint apri la cronologia delle versioni e ripristina quella di prima. Non si perde niente.",
        "Se ti scrivono in chat i dati di un numero, rispondi gentilmente di scriverlo nel file: così resta tutto in un posto solo.",
      ],
      approfondisci: [PAGINA],
    },
    {
      slug: "caricare-e-leggere", titolo: "Caricare il file e leggere i risultati", minuti: 7,
      obiettivo: "Caricare il file nel sito e capire cosa vuol dire ogni elenco.",
      testo: `Quando vuoi vedere a che punto sono (anche a metà lavoro), **scarica il file da SharePoint** e **trascinalo** nella pagina Censimento SIM. Si può ricaricare quante volte vuoi: vale sempre l'ultima risposta. Se nel file c'è qualcosa che il sito non capisce (un numero scritto male, un uso inventato), te lo dice riga per riga: lo fai correggere su SharePoint.

**I numeri in alto**

| Numero | Cosa vuol dire | Cosa fai |
|---|---|---|
| SIM con una risposta | numeri con l'uso scelto | solleciti chi è indietro |
| SIM senza padrone | SIM che paghiamo e che nessuno rivendica: si sa quando tutte le schede sono compilate | le cerchi (prossima lezione) |
| Cambiano station | numeri rivendicati da un'altra station | niente: il sito li sposta |
| Più SIM alla stessa persona | stesso nome su più numeri | chiedi se servono davvero |

**Gli elenchi sotto**

- **Ferme: da decidere**: SIM che funzionano ma non si usano. Le guarda il titolare.
- **Conflitti**: lo stesso numero rivendicato da due station. Chiedi alle due station chi ce l'ha davvero.
- **Trovate ma non nel sito**: numeri scritti in «Numeri in più» che il sito non conosce: forse sono di un altro contratto. Segnalali al titolare.

**Regola da ricordare:** il file si ricarica quante volte vuoi; il sito sposta, ma non chiude niente da solo.`,
      esercizi: [],
      consigli: [
        "Carica il file nel sito ogni lunedì, anche a metà: vedi subito conflitti e numeri spostati e li risolvi un po' alla volta, non tutti alla fine.",
        "Se il sito ti segnala righe da sistemare, girale al dispatcher di quella station con il numero di telefono: le corregge lui su SharePoint.",
        "Per un conflitto sentile tutte e due le station insieme: di solito in cinque minuti si capisce chi ha davvero il telefono.",
        "Più SIM alla stessa persona: chiedi prima all'operations se servono tutte, poi lo segnali al titolare.",
        "I numeri «trovati ma non nel sito» girali al titolare: possono essere SIM di un altro contratto.",
      ],
      approfondisci: [PAGINA],
    },
    {
      slug: "prima-di-chiudere", titolo: "Prima di chiudere un numero", minuti: 7,
      obiettivo: "Sapere i passi prima della chiusura, chi li fa e perché non si sbaglia.",
      testo: `Una SIM **candidata alla chiusura** è una SIM che paghiamo e che nessuna station rivendica. Non si chiude subito: passa per questi passi, uno dopo l'altro. Il sito mostra solo il pulsante del passo che si può fare adesso.

| Passo | Chi | Cosa vuol dire |
|---|---|---|
| 1. Elenco mandato a tutti | Chi segue il censimento | mandi a **tutti** i dispatcher, insieme, l'elenco dei numeri senza padrone: «qualcuno ha questi numeri?» |
| 2. Prova | Chi segue il censimento | chiami o mandi un SMS al numero. Se qualcuno risponde: «qualcuno ce l'ha» e scrivi chi. Se no: «nessuno risponde» |
| 3. Sospensione | **il titolare** | si chiede a Wind di **sospendere**, non di cessare. Solo quando **tutte le schede sono compilate** |
| 4. Cessazione | **il titolare** | solo dopo **30 giorni** di sospensione senza reclami |

**Perché così non si sbaglia**

- Un numero finito nella station sbagliata lo rivendica la sua station («Numeri in più») oppure risponde alla prova.
- Se nessuno se ne accorge, la sospensione si annulla in giornata: chi resta senza linea chiama e il numero torna attivo («Riattivata»).
- Ogni passo resta scritto con chi l'ha fatto, quando e la nota.

**Le SIM ferme**

Le SIM «Ferma» (telefono rotto, cassetto) sono già trovate: non serve cercarle. Stanno nell'elenco **Ferme: da decidere** e decide il titolare se sospenderle.

**Regola da ricordare:** tu cerchi e provi; sospendere e cessare li decide il titolare.`,
      esercizi: [],
      consigli: [
        "L'elenco dei numeri senza padrone mandalo a tutti una volta sola, tutto insieme, dopo la scadenza: un messaggio solo è più chiaro di tanti.",
        "Per la prova: prima chiama, poi manda un SMS («Chi ha questo numero? Rispondi con nome e station») e aspetta due giorni lavorativi.",
        "Quando segni un passo scrivi sempre la nota (chi ha risposto, quando hai chiamato): tra sei mesi, al giro dopo, servirà.",
        "Sospendere e cessare li fa il titolare: tu gli prepari l'elenco pulito, con la prova già fatta e la nota scritta.",
        "Le SIM «Ferma» non vanno cercate: sono già trovate. Le guarda il titolare e decide.",
      ],
      approfondisci: [PAGINA],
    },
  ],
};
