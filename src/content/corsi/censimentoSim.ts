/**
 * Corso "Censimento delle SIM": il compito dato a Sara dal titolare il 10/12/2026 (dal 14/12/2026 al 15/01/2027).
 * Nel testo solo i ruoli (operations, dispatcher): i nomi veri sono nella notifica a Sara, nel database.
 * Regole in src/domain/telefoni/censimentoSim.ts.
 */
import type { Corso, Esercizio, Gruppo } from "@/domain/corsi/corsi";

const scelta = (domanda: string, opzioni: string[], giusta: number, perche: string): Esercizio => ({ tipo: "scelta", domanda, opzioni, giusta, perche });
const g = (id: string, ...alternative: Esercizio[]): Gruppo => ({ id, alternative });
const PAGINA = { href: "/telefoni/censimento", label: "Apri il Censimento SIM" };

export const CORSO_CENSIMENTO_SIM: Corso = {
  id: "censimento-sim",
  titolo: "Censimento delle SIM",
  descrizione: "Come chiedere a tutte le station, con un solo file su SharePoint, a chi è ogni SIM che paghiamo; come seguire il lavoro e perché nessun numero si chiude per sbaglio.",
  perChi: "Sara, che segue il censimento dal 14 dicembre al 15 gennaio, e chi la aiuta.",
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
      esercizi: [
        g("a", scelta("Un dispatcher dice: «Non so l'ICCID delle SIM». Cosa gli rispondi?", ["Deve smontare i telefoni e leggerlo", "Non serve: basta il numero di telefono", "Allora quella SIM non si censisce"], 1, "La chiave è il numero: l'ICCID il sito lo ritrova da solo.")),
        g("b", scelta("Entro quando va finito il primo giro del censimento?", ["Entro il 31 dicembre 2026", "Entro il 15 gennaio 2027", "Non c'è una scadenza"], 1, "Si parte lunedì 14 dicembre e la scadenza è il 15 gennaio 2027."),
          scelta("Ogni quanto si rifà il censimento?", ["Una volta sola", "Ogni 6 mesi: 14 giugno e 14 dicembre", "Ogni mese"], 1, "Si rifà ogni 6 mesi, per sempre: il giorno di inizio arriva la notifica."),
          scelta("Da quando parte il lavoro?", ["Da lunedì 14 dicembre 2026", "Dal 1° gennaio 2027", "Da oggi"], 0, "Il titolare ha fissato l'inizio a lunedì 14 dicembre.")),
        g("c", scelta("Una SIM funziona ma è dentro un telefono rotto. Va dichiarata?", ["No, tanto non si usa", "Sì, con l'uso «Ferma»", "Solo se il telefono si ripara"], 1, "Vanno dichiarate tutte le SIM che funzionano: quali chiudere lo decide il titolare.")),
        g("d", scelta("GLS scrive «Non è nostra» su un numero. Cosa succede a quel numero?", ["Si chiude subito", "Resta in sospeso: magari ce l'ha un'altra station", "Si cancella dal file"], 1, "Una risposta sola non fa mai chiudere un numero."),
          scelta("DER1 scrive «Non trovata» su un numero. Lo chiediamo a Wind di chiuderlo?", ["Sì, oggi stesso", "No: resta in sospeso e si fanno i controlli", "Sì, se il titolare è in ferie"], 1, "«Non trovata» serve a capire, non a chiudere.")),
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
3. Che la persona scelta raccolga **tutti** i numeri della station, non solo quelli dei driver.

**Di chi sono i numeri da dichiarare**

| Ruolo | Esempio |
|---|---|
| Driver | il telefono del giro, personale o a rotazione |
| Dispatcher | il telefono dell'ufficio della station |
| Resp. mezzi | il telefono di chi segue i furgoni |
| Operation | il telefono dell'operations |
| Supervisor | il telefono del supervisor |

Vale per le station Amazon **e per GLS**.

**Quando**

Scrivi agli operations **il primo giorno del giro** (lunedì 14 dicembre per il primo), così entro metà settimana hai i nomi e puoi condividere il file. Se un operations non risponde entro due giorni, ricordaglielo: senza la persona giusta la station resta vuota.

**Regola da ricordare:** prima i nomi di chi compila, poi il file.`,
      esercizi: [
        g("a", scelta("Qual è la prima cosa da fare il 14 dicembre?", ["Mandare il file a tutti i driver", "Chiedere agli operations chi compila per ogni station", "Chiamare Wind"], 1, "Senza sapere chi compila, il file non arriva alla persona giusta.")),
        g("b", scelta("Il telefono dell'ufficio del dispatcher va dichiarato?", ["No, solo i telefoni dei driver", "Sì: vanno dichiarati tutti i numeri della station", "Solo se è nel file Wind"], 1, "Dispatcher, resp. mezzi, operation, supervisor: tutti i numeri della station."),
          scelta("Il numero del supervisor va nel censimento?", ["Sì, con il ruolo Supervisor", "No, i supervisor non si censiscono", "Solo per GLS"], 0, "Tutti i numeri della station, compresi quelli dei capi.")),
        g("c", scelta("GLS fa parte del censimento?", ["No, solo le station Amazon", "Sì: ha la sua scheda nel file", "Solo i driver GLS"], 1, "Le station Amazon e GLS: ognuna ha la sua scheda.")),
        g("d", scelta("Un operations non ti ha risposto dopo due giorni. Cosa fai?", ["Compili tu al posto della station", "Glielo ricordi: serve il nome di chi compila", "Lasci perdere quella station"], 1, "Senza la persona giusta la scheda della station resta vuota."),
          scelta("Cosa chiedi agli operations oltre al nome di chi compila?", ["La sua email aziendale, per condividere il file", "Il PIN delle SIM", "La password del portale Wind"], 0, "L'email serve a condividere il file su SharePoint; PIN e password non servono.")),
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
      esercizi: [
        g("a", scelta("DER1 trova nella scheda GLS un numero che ha in mano. Cosa deve fare?", ["Cambiare l'uso nella scheda GLS", "Scriverlo in «Numeri in più» con la station DER1", "Cancellare la riga da GLS"], 1, "Ognuno compila la sua scheda: i numeri degli altri si segnalano in «Numeri in più».")),
        g("b", scelta("Quante volte scarichi il file dal sito?", ["Una volta sola, all'inizio", "Ogni giorno", "Ogni volta che una station finisce"], 0, "Il file vive su SharePoint: scaricarlo di nuovo dal sito creerebbe due versioni."),
          scelta("Dove trovi il pulsante per scaricare il file?", ["Mezzi → Telefoni e SIM → Censimento SIM", "Soldi → Fatture", "Archivio → Caricamenti"], 0, "È nella pagina Censimento SIM, dentro Telefoni e SIM.")),
        g("c", scelta("Un dispatcher non sa cosa scrivere in «Ruolo». Dove trova la spiegazione?", ["Nella nota del titolo della colonna", "Deve chiamare il titolare", "Nel file Wind"], 0, "Ogni titolo di colonna ha una nota che spiega cosa scrivere.")),
        g("d", scelta("Nel file ci sono i PIN delle SIM?", ["Sì, nella scheda di ogni station", "No: niente PIN, PUK e IMEI", "Solo per le SIM ferme"], 1, "Il file serve a dire a chi è ogni SIM: i codici restano nel sito."),
          scelta("In quali celle si può scrivere?", ["In tutte", "Solo nelle celle gialle", "Solo nella colonna Numero"], 1, "Numero e ICCID sono protetti: si compilano solo le celle gialle.")),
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
      esercizi: [
        g("a", scelta("Con chi condividi il file su SharePoint?", ["Chiunque abbia il collegamento", "Solo le persone specifiche indicate dagli operations", "Tutta l'azienda"], 1, "Nel file ci sono numeri e nomi: solo persone specifiche.")),
        g("b", scelta("Un dispatcher ha cancellato per sbaglio mezza scheda. Cosa fai?", ["Si rifà tutto da capo", "Torni alla versione di prima con la cronologia delle versioni", "Riscarichi il file dal sito e lo sostituisci"], 1, "SharePoint tiene la cronologia: si recupera la versione giusta."),
          scelta("Che permesso dai a chi compila?", ["Può visualizzare", "Può modificare", "Proprietario"], 1, "Devono scrivere nel file, quindi «Può modificare».")),
        g("c", scelta("Quando controlli chi è indietro?", ["Ogni lunedì", "Solo il 15 gennaio", "Mai, lo fanno da soli"], 0, "Un controllo a settimana basta per arrivare puntuali alla scadenza.")),
        g("d", scelta("Nel messaggio ai dispatcher cosa NON chiedi?", ["L'ICCID delle SIM", "L'uso di ogni numero", "A chi è assegnato"], 0, "L'ICCID non serve: lo ritrova il sito."),
          scelta("A una settimana dalla scadenza una station è a metà. Cosa fai?", ["Sollecito con l'operations in copia", "Aspetto il 15 gennaio", "Compilo io con i dati vecchi"], 0, "Con l'operations in copia il sollecito arriva a chi può far finire il lavoro.")),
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
| Compilati | numeri con l'uso scelto | solleciti chi è indietro |
| Candidate alla chiusura | SIM che paghiamo e che nessuno rivendica | le cerchi (prossima lezione) |
| Cambiano station | numeri rivendicati da un'altra station | niente: il sito li sposta |
| Più SIM alla stessa persona | stesso nome su più numeri | chiedi se servono davvero |

**Gli elenchi sotto**

- **Ferme: da decidere**: SIM che funzionano ma non si usano. Le guarda il titolare.
- **Conflitti**: lo stesso numero rivendicato da due station. Chiedi alle due station chi ce l'ha davvero.
- **Trovate ma non nel sito**: numeri scritti in «Numeri in più» che il sito non conosce: forse sono di un altro contratto. Segnalali al titolare.

**Regola da ricordare:** il file si ricarica quante volte vuoi; il sito sposta, ma non chiude niente da solo.`,
      esercizi: [
        g("a", scelta("Puoi caricare il file a metà lavoro?", ["No, solo alla fine", "Sì, quante volte vuoi: vale l'ultima risposta", "Solo una volta a settimana"], 1, "Caricare a metà serve a vedere chi è indietro e i primi risultati.")),
        g("b", scelta("Lo stesso numero è rivendicato da DLO2 e DLO5. In quale elenco lo trovi?", ["Conflitti", "Candidate alla chiusura", "Ferme"], 0, "Due station rivendicano lo stesso numero: si chiede chi ce l'ha davvero."),
          scelta("Un numero del sito risulta a GLS ma lo rivendica DER1. Cosa fai?", ["Niente: il sito lo sposta a DER1", "Lo chiudo", "Lo cancello dal file"], 0, "È il caso del numero nella station sbagliata: si corregge, non si chiude.")),
        g("c", scelta("Il sito dice «uso Boh non riconosciuto» su una riga. Cosa fai?", ["Lo fai correggere su SharePoint con una voce del menu", "Ignori la riga", "Chiudi il numero"], 0, "Gli usi validi sono quelli del menu: la riga va corretta.")),
        g("d", scelta("Una persona ha tre SIM assegnate. Cosa fai?", ["Chiedi se servono davvero tutte", "Le chiudi tutte", "Niente"], 0, "Una SIM di troppo è un costo: si chiede prima di decidere."),
          scelta("Un numero è in «Numeri in più» ma il sito non lo conosce. Cosa fai?", ["Lo segnali al titolare: forse è di un altro contratto", "Lo chiudi", "Lo togli dal file"], 0, "Potrebbe essere una SIM di un altro contratto: lo valuta il titolare.")),
      ],
      approfondisci: [PAGINA],
    },
    {
      slug: "prima-di-chiudere", titolo: "Prima di chiudere un numero", minuti: 7,
      obiettivo: "Sapere i passi prima della chiusura, chi li fa e perché non si sbaglia.",
      testo: `Una SIM **candidata alla chiusura** è una SIM che paghiamo e che nessuna station rivendica. Non si chiude subito: passa per questi passi, uno dopo l'altro. Il sito mostra solo il pulsante del passo che si può fare adesso.

| Passo | Chi | Cosa vuol dire |
|---|---|---|
| 1. Elenco mandato a tutti | Sara | mandi a **tutti** i dispatcher, insieme, l'elenco dei numeri senza padrone: «qualcuno ha questi numeri?» |
| 2. Prova | Sara | chiami o mandi un SMS al numero. Se qualcuno risponde: «qualcuno ce l'ha» e scrivi chi. Se no: «nessuno risponde» |
| 3. Sospensione | **il titolare** | si chiede a Wind di **sospendere**, non di cessare. Solo quando **tutte le schede sono compilate** |
| 4. Cessazione | **il titolare** | solo dopo **30 giorni** di sospensione senza reclami |

**Perché così non si sbaglia**

- Un numero finito nella station sbagliata lo rivendica la sua station («Numeri in più») oppure risponde alla prova.
- Se nessuno se ne accorge, la sospensione si annulla in giornata: chi resta senza linea chiama e il numero torna attivo («Riattivata»).
- Ogni passo resta scritto con chi l'ha fatto, quando e la nota.

**Le SIM ferme**

Le SIM «Ferma» (telefono rotto, cassetto) sono già trovate: non serve cercarle. Stanno nell'elenco **Ferme: da decidere** e decide il titolare se sospenderle.

**Regola da ricordare:** tu cerchi e provi; sospendere e cessare li decide il titolare.`,
      esercizi: [
        g("a", scelta("Una SIM candidata non ha ancora nessun passo. Qual è il primo?", ["Mandare l'elenco a tutti i dispatcher", "Chiedere a Wind di cessarla", "Sospenderla"], 0, "Prima si chiede a tutti se qualcuno ce l'ha.")),
        g("b", scelta("Chiami il numero e risponde un driver di DLO4. Che passo segni?", ["Prova fatta: qualcuno ce l'ha, con il nome nella nota", "Sospesa", "Prova fatta: nessuno risponde"], 0, "Il numero ha un padrone: esce dalle candidate."),
          scelta("Chiami e mandi un SMS: nessuno risponde. Che passo segni?", ["Prova fatta: nessuno risponde", "Cessata", "Niente"], 0, "Il passo dopo, la sospensione, lo decide il titolare.")),
        g("c", scelta("Chi può segnare «Sospesa»?", ["Solo il titolare", "Chiunque abbia il file", "Wind da sola"], 0, "Sospendere e cessare li decide il titolare."),
          scelta("Si può sospendere una SIM se una station non ha ancora finito la sua scheda?", ["No: servono tutte le schede compilate", "Sì, se la prova non ha risposto", "Sì, se è passata una settimana"], 0, "Finché una scheda è incompleta, quel numero potrebbe essere suo.")),
        g("d", scelta("Una SIM è sospesa da 10 giorni. Si può cessare?", ["No: servono 30 giorni di sospensione senza reclami", "Sì, subito", "Sì, se lo chiede un dispatcher"], 0, "La sospensione dura almeno 30 giorni: se qualcuno la usava, se ne accorge prima."),
          scelta("Dopo la sospensione un driver chiama: il suo telefono non va più. Cosa si segna?", ["Riattivata: qualcuno la usava", "Cessata", "Niente"], 0, "La sospensione si annulla e il numero ha di nuovo un padrone.")),
      ],
      approfondisci: [PAGINA],
    },
  ],
};
