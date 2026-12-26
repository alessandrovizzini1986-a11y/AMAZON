/**
 * Corso "Il Compliance Tool": i documenti che Amazon chiede ogni mese sul portale esterno, dalla richiesta al caricamento.
 * Qui ci sono solo i ruoli (referente Adecco, referente Professional Solutions…): i nomi veri stanno nel registro del sito.
 */
import type { Corso, Esercizio, Gruppo } from "@/domain/corsi/corsi";

const scelta = (domanda: string, opzioni: string[], giusta: number, perche: string): Esercizio => ({ tipo: "scelta", domanda, opzioni, giusta, perche });
/** Domanda a scelta con un fac-simile del portale da guardare prima di rispondere. */
const conFac = (file: string, domanda: string, opzioni: string[], giusta: number, perche: string): Esercizio => ({ tipo: "scelta", domanda, opzioni, giusta, perche, facSimile: file });
const g = (id: string, ...alternative: Esercizio[]): Gruppo => ({ id, alternative });
const REGISTRO = { href: "/compliance", label: "Apri il registro: Documenti da mandare" };

export const CORSO_COMPLIANCE: Corso = {
  id: "compliance-tool",
  titolo: "Il Compliance Tool",
  descrizione: "I documenti che Amazon chiede ogni mese sul portale Compliance: quali sono, entro quando, chi li manda, come si caricano e cosa fare se vengono respinti.",
  perChi: "Chi segue i caricamenti sul portale Compliance al posto del titolare o insieme a lui.",
  lezioni: [
    {
      slug: "cosa-e", titolo: "Cos'è il Compliance Tool", minuti: 6,
      obiettivo: "Sapere cosa vuole Amazon, per quali due aziende, e cosa fa (e non fa) il sito.",
      testo: `Amazon vuole la prova che chi lavora per lei è **pagato e in regola**: contributi versati, buste paga fatte, assicurazione attiva. Per questo ogni mese chiede una serie di documenti su un sito esterno, il **Compliance Tool**.

**Due aziende, due elenchi**

Gli autisti sono di due tipi, gli stessi dei tracking. Sul portale ognuno ha la sua pagina.

| Sigla | Chi sono | Azienda che prepara i documenti |
|---|---|---|
| **SIC** | I dipendenti | Professional Solutions |
| **STD** | I somministrati | Adecco |

I documenti di Adecco li chiediamo ad Adecco, quelli di Professional Solutions al nostro ufficio paghe. Sul portale però li carichiamo sempre noi.

**Il portale e il sito sono due cose diverse**

| | Portale Compliance Tool | FleetDSP (questo sito) |
|---|---|---|
| A cosa serve | Si caricano i documenti, Amazon li controlla | È il **registro**: chi ha caricato cosa, cosa manca, entro quando |
| Documenti | Stanno lì | **Non ci sono**: nessun PDF viene salvato |
| Collegamento | — | **Nessuno**: il sito non entra mai nel portale |

Quindi ogni cosa si fa **due volte**: carichi il file sul portale, poi lo segni nel registro. Se salti la seconda, il registro dice che manca ancora.

**Dove sta il registro.** Menu **Amazon → Documenti da mandare**. Si apre sulla vista **Situazione**: le urgenze in alto, un anello per ogni mese e tre colonne (manca, in validazione, a posto).

**Le password.** Utente e password del portale non si scrivono nel sito, non si mandano in chat e non si mettono nelle mail. Ognuno entra con le sue.

**Regola da ricordare:** il portale è dove si carica, il sito è dove si tiene il conto.`,
      esercizi: [
        g("a", scelta("Perché Amazon chiede questi documenti?", ["Per sapere quanti pacchi consegniamo", "Per avere la prova che i lavoratori sono pagati e in regola", "Per calcolare le fatture"], 1, "I documenti dimostrano contributi versati, buste paga fatte e assicurazione attiva.")),
        g("b", scelta("Serve un documento dei somministrati (STD). A chi lo chiedi?", ["Ad Adecco", "All'ufficio paghe di Professional Solutions", "Ad Amazon"], 0, "Gli STD sono lavoratori di Adecco: i loro documenti li prepara Adecco."),
          scelta("Serve un documento dei dipendenti (SIC). A chi lo chiedi?", ["Ad Adecco", "Al referente di Professional Solutions", "Al portale"], 1, "I SIC sono dipendenti di Professional Solutions: i documenti li prepara il nostro ufficio paghe.")),
        g("c", scelta("Hai caricato un PDF sul portale. Il registro del sito si aggiorna da solo?", ["Sì, subito", "No: il sito non è collegato al portale, lo devi segnare tu", "Sì, il giorno dopo"], 1, "Il sito non entra mai nel portale: dopo ogni caricamento va messa la spunta nel registro.")),
        g("d", scelta("Dove restano salvati i PDF dei documenti?", ["Sul portale Compliance Tool", "Nel sito FleetDSP", "In tutti e due"], 0, "Il sito è solo un registro e non conserva nessun documento."),
          scelta("Un collega ti chiede in chat la password del portale. Cosa fai?", ["Gliela scrivo in chat", "La scrivo in una nota del registro", "Non la mando: ognuno entra con le proprie credenziali"], 2, "Le credenziali del portale non si scrivono nel sito, in chat o nelle mail.")),
      ],
      approfondisci: [REGISTRO],
    },
    {
      slug: "folder-e-scadenze", titolo: "Folder, mese di competenza e scadenze", minuti: 9,
      obiettivo: "Leggere un folder: di che mese è, ogni quanto si carica ed entro quando.",
      testo: `Sul portale ogni documento ha la sua cartellina, il **folder**: «DM10 virtuale», «UNIEMENS», «LUL»… I folder sono raggruppati per **mese**.

**Il mese è quello di competenza**, cioè il mese a cui il documento si riferisce, non quello in cui lo carichi. I contributi di ottobre si pagano a novembre: la quietanza va comunque nel folder di **ottobre**.

**Le tre scadenze**

| Regola | Folder | Esempio: competenza ottobre |
|---|---|---|
| **Fine del mese dopo** | F24 INPS IRPEF, INAIL, F24 Premio INAIL, Cassetto Previdenziale, Visura, LUL | 30 novembre |
| **15 del secondo mese dopo** | DM10 virtuale, UNIEMENS | 15 dicembre |
| **20 del mese dopo** | Varie – WHC | 20 novembre |

**Folder senza scadenza sul portale.** TRC payroll file, Elenco del Personale e Attestazioni di pagamento delle retribuzioni sul portale non hanno una data. Nel registro abbiamo messo noi un obiettivo: il **15 del secondo mese dopo**, come il DM10.

**Non tutti i folder sono mensili**

| Ogni quanto | Esempi |
|---|---|
| Ogni mese | DM10, UNIEMENS, F24, LUL, TRC |
| Ogni tre mesi | Cassetto Previdenziale, Visura camerale, EBILOG |
| Ogni sei mesi | SANILOG |
| Una volta l'anno | Autorizzazione Ministeriale, INAIL di Professional Solutions |
| Quando scade | D.U.R.C., DURF: si ricarica quello nuovo prima che scada il vecchio |
| Solo se c'è | Dilazioni e F24 Dilazioni |

**Le Dilazioni non le carichiamo:** non ne abbiamo. Nel registro sono segnate «Non applicabile» anche se il portale le elenca nei promemoria.

**L'INAIL di Adecco è trimestrale** anche se il folder c'è ogni mese: dentro va la denuncia dell'ultimo trimestre pagato.

**I promemoria.** Il primo del mese il portale manda in chat l'elenco di quello che manca, con le date. Confrontalo sempre con il registro: se non coincidono, uno dei due è rimasto indietro.`,
      esercizi: [
        g("a", scelta("La quietanza F24 dei contributi di ottobre viene pagata a novembre. In che folder va?", ["Ottobre", "Novembre", "Dicembre"], 0, "Conta il mese di competenza: i contributi sono di ottobre, anche se pagati dopo."),
          scelta("I cedolini di novembre arrivano a metà dicembre. In che mese li carichi?", ["Dicembre, perché li ho ricevuti a dicembre", "Novembre, il mese a cui si riferiscono", "Gennaio"], 1, "Il folder è quello del mese di competenza: novembre.")),
        g("b", scelta("Competenza novembre: entro quando va caricato il DM10 virtuale?", ["31 dicembre", "15 gennaio", "20 dicembre"], 1, "DM10 e UNIEMENS scadono il 15 del secondo mese dopo: novembre → 15 gennaio."),
          scelta("Competenza ottobre: entro quando va caricato l'UNIEMENS?", ["30 novembre", "20 novembre", "15 dicembre"], 2, "DM10 e UNIEMENS scadono il 15 del secondo mese dopo: ottobre → 15 dicembre.")),
        g("c", scelta("Competenza novembre: entro quando va caricato l'F24 INPS IRPEF?", ["31 dicembre", "15 gennaio", "30 novembre"], 0, "Gli F24 scadono a fine del mese dopo: novembre → 31 dicembre."),
          scelta("Competenza novembre: entro quando va caricato il WHC (folder Varie)?", ["31 dicembre", "20 dicembre", "15 gennaio"], 1, "Il WHC scade il 20 del mese dopo: novembre → 20 dicembre.")),
        g("d", scelta("Il promemoria del portale elenca «Dilazioni» tra i folder da caricare. Cosa fai?", ["Chiedo il documento ad Adecco", "Niente: non abbiamo dilazioni, nel registro è «Non applicabile»", "Carico un PDF vuoto"], 1, "Le Dilazioni si caricano solo se esistono: noi non ne abbiamo.")),
        g("e", scelta("Il TRC payroll file sul portale non ha scadenza. Che data usiamo noi?", ["Nessuna, si carica quando capita", "Il 15 del secondo mese dopo", "La fine del mese dopo"], 1, "Per i folder senza scadenza il registro usa un obiettivo interno: il 15 del secondo mese dopo.")),
      ],
      approfondisci: [REGISTRO],
    },
    {
      slug: "colori-e-stati", titolo: "Colori del portale e stati del registro", minuti: 7,
      obiettivo: "Capire a colpo d'occhio a che punto è un folder, sul portale e nel sito.",
      testo: `Sul portale ogni folder ha un **colore**. Nel sito ogni riga ha uno **stato**. Dicono la stessa cosa, il sito con più dettaglio.

**I colori del portale**

| Colore | Cosa vuol dire |
|---|---|
| **Rosso** | Non c'è niente, oppure quello che c'era è stato respinto |
| **Giallo** | Caricato: Amazon lo sta controllando |
| **Verde chiaro** | Validato: Amazon l'ha accettato |
| **Verde pieno** | Caricato in un folder **senza controllo** |

**Folder con e senza controllo.** Quasi tutti i folder passano da un controllo di Amazon (giallo, poi verde o rosso). Alcuni no: sul portale hanno scritto **«No workflow»** accanto al nome (TRC, Elenco del Personale, LUL di Adecco, Attestazioni, WHC). Per questi caricare basta: diventano subito verde pieno.

**Gli stati del registro**

| Stato | Quando | Colore sul portale |
|---|---|---|
| **Da richiedere** | Nessuno ha ancora chiesto il documento | Rosso |
| **Richiesto** | L'hai chiesto, aspetti che arrivi | Rosso |
| **Ricevuto** | Ce l'hai, non l'hai ancora caricato | Rosso |
| **Caricato** | È sul portale | Giallo (verde pieno se No workflow) |
| **Validato** | Amazon l'ha accettato | Verde |
| **Respinto** | Amazon l'ha rifiutato: va corretto | Rosso |
| **Non applicabile** | Quel folder non ci riguarda | — |

Sul portale i primi tre sono tutti rossi: è il registro che ti dice **se il documento è già in viaggio** o se nessuno l'ha ancora chiesto.

**Quando un folder è chiuso.** Con controllo: quando è **Validato**. Senza controllo: già da **Caricato**. Finché non è chiuso resta tra le cose da seguire.

**Giallo non vuol dire finito.** Un folder caricato può ancora essere respinto: finché non diventa verde va tenuto d'occhio.

**Scaduto.** Se la data è passata e il folder non è chiuso, nel sito compare tra le urgenze. Lo stato resta quello che era.`,
      esercizi: [
        g("a", scelta("Sul portale il folder UNIEMENS è giallo. Cosa vuol dire?", ["Manca il documento", "È caricato e Amazon lo sta controllando", "È stato accettato"], 1, "Giallo = caricato, in attesa del controllo di Amazon."),
          scelta("Sul portale il folder F24 è verde chiaro. Cosa vuol dire?", ["Amazon l'ha accettato", "È stato respinto", "È ancora da caricare"], 0, "Verde chiaro = validato.")),
        g("b", scelta("Hai caricato il TRC, che è un folder «No workflow». Devi aspettare la validazione?", ["Sì, come tutti gli altri", "No: nessuno lo controlla, è chiuso appena caricato", "Sì, ma solo il primo mese"], 1, "I folder No workflow non hanno controllo: diventano verde pieno appena caricati.")),
        g("c", scelta("Hai mandato la richiesta ad Adecco ma il file non è ancora arrivato. Che stato metti?", ["Da richiedere", "Richiesto", "Ricevuto"], 1, "Richiesto = l'hai chiesto e aspetti."),
          scelta("Il PDF è arrivato per mail ma non l'hai ancora messo sul portale. Che stato è?", ["Ricevuto", "Caricato", "Richiesto"], 0, "Ricevuto = ce l'hai in mano, ma sul portale non c'è ancora.")),
        g("d", scelta("Un folder con controllo è «Caricato» da tre giorni. È chiuso?", ["Sì, non devo più guardarlo", "No: è chiuso solo quando diventa Validato", "Sì, se è passata la scadenza"], 1, "Un folder con controllo può ancora essere respinto: si chiude solo da Validato.")),
        g("e", scelta("Sul portale due folder sono rossi. Come capisci quale è già stato chiesto?", ["Dal colore del portale", "Dal registro: uno è «Da richiedere», l'altro «Richiesto»", "Non si può sapere"], 1, "Il portale mostra solo rosso: il dettaglio su richieste e arrivi è nel registro.")),
      ],
      approfondisci: [REGISTRO],
    },
    {
      slug: "chi-manda-cosa", titolo: "Chi manda cosa e come si chiede", minuti: 8,
      obiettivo: "Sapere a chi chiedere ogni documento e usare i messaggi già pronti.",
      testo: `Quasi nessun documento nasce da noi. Il lavoro è **chiedere in tempo** alla persona giusta.

**Chi prepara cosa**

| Documento | Chi lo prepara |
|---|---|
| Documenti di Adecco (DM10, UNIEMENS, F24, INAIL, Visura, Attestazioni, cedolini) | Il referente di Adecco |
| **TRC payroll file di Adecco** | L'ufficio payroll di Adecco: è una persona diversa dal referente |
| Documenti di Professional Solutions (DM10, UNIEMENS, F24, Cassetto, cedolone, SANILOG, EBILOG, TRC, Attestazioni) | Il referente di Professional Solutions |
| **Elenco del Personale** (di tutte e due) | La stessa persona che manda il TRC di Adecco |
| **WHC** | Il titolare |

I nomi veri sono nel registro: ogni riga ha scritto di chi è.

**I cedolini non si caricano così come arrivano.** Le buste paga contengono dati che Amazon non deve vedere. Prima vanno **ripulite**: via codici fiscali, IBAN, trattenute sindacali, pignoramenti e addizionali. Netto e IRPEF restano. Lo si fa ogni mese con la procedura apposita: sul portale va **solo** il file che nel nome finisce con **_redacted**.

**Come si chiede**

Nel registro c'è la vista **Messaggi**: un messaggio già scritto per ogni referente, con l'elenco di quello che manca e le date. Lo copi e lo mandi su Teams o per mail. Non serve riscriverlo ogni volta.

Dopo averlo mandato, porta le righe a **Richiesto**: così chi apre il registro sa che il documento è già in viaggio.

**Quando chiedere**

| Momento | Cosa fai |
|---|---|
| Primo del mese | Arriva il promemoria del portale: lo confronti con il registro e mandi le richieste |
| Una settimana prima della scadenza | Sollecito per quello che non è arrivato |
| Quando arriva un rifiuto | Subito: i folder respinti hanno pochi giorni |

**Un mese alla volta, ma senza dimenticare gli arretrati.** A inizio dicembre si chiede novembre, ma DM10 e UNIEMENS di **ottobre** scadono il 15 dicembre: vanno nella stessa richiesta.

**Regola da ricordare:** chiedi presto, e chiedi tutto in un messaggio solo.`,
      esercizi: [
        g("a", scelta("Manca il TRC payroll file di Adecco. A chi lo chiedi?", ["Al referente di Adecco che manda gli altri documenti", "All'ufficio payroll di Adecco", "Al referente di Professional Solutions"], 1, "Il TRC di Adecco lo prepara il payroll, non il referente degli altri documenti."),
          scelta("Manca il WHC di Professional Solutions. Chi lo prepara?", ["Adecco", "Il titolare", "Amazon"], 1, "Il WHC lo prepara il titolare.")),
        g("b", scelta("Sono arrivati i cedolini di Adecco. Puoi caricarli subito nel folder LUL?", ["Sì, così come sono", "No: prima vanno ripuliti, sul portale va solo il file _redacted", "Sì, basta rinominarli"], 1, "I cedolini hanno dati personali che vanno tolti prima: si carica solo la versione ripulita.")),
        g("c", scelta("Nel cedolino ripulito, quale di questi dati resta visibile?", ["Il codice fiscale", "L'IBAN", "Il netto in busta"], 2, "Si tolgono codici fiscali, IBAN, sindacato, pignoramenti e addizionali. Netto e IRPEF restano."),
          scelta("Quale di questi dati va tolto dal cedolino prima di caricarlo?", ["Il netto in busta", "La trattenuta sindacale", "L'IRPEF"], 1, "La trattenuta sindacale è un dato riservato e va tolta. Netto e IRPEF restano.")),
        g("d", scelta("Hai appena mandato la richiesta al referente. Cosa fai nel registro?", ["Niente, aspetto il file", "Porto le righe a «Richiesto»", "Le segno «Caricato»"], 1, "Richiesto dice a chi apre il registro che il documento è già stato chiesto.")),
        g("e", scelta("È il 1° dicembre. Oltre ai documenti di novembre, cosa metti nella richiesta?", ["Niente altro", "DM10 e UNIEMENS di ottobre, che scadono il 15 dicembre", "I documenti di dicembre"], 1, "DM10 e UNIEMENS scadono il 15 del secondo mese dopo: a dicembre quelli di ottobre sono ancora aperti.")),
      ],
      approfondisci: [REGISTRO],
    },
    {
      slug: "caricare", titolo: "Arriva un file: dove va e come si carica", minuti: 9,
      obiettivo: "Mettere ogni file nel folder giusto, con il nome giusto, e segnarlo nel registro.",
      testo: `Arriva una mail con cinque allegati dai nomi strani. Dove vanno?

**«Dove va questo file?»**

Nel registro c'è una vista con questo nome. Trascini lì il file e il sito ti dice:

- in che **azienda**, **mese** e **folder** va;
- che **nome** deve avere;
- se c'è qualcosa che non torna (per esempio un cedolino non ripulito).

Il file **non viene salvato**: il sito lo legge, ti risponde e te lo ridà rinominato.

**Sul portale**

| Passo | Cosa fai |
|---|---|
| 1 | Scegli l'azienda giusta (Adecco o Professional Solutions) |
| 2 | Clicchi l'anello del **mese di competenza** |
| 3 | Apri il folder |
| 4 | **Seleziona i file** e scegli il PDF |
| 5 | Premi **Invia**: senza Invia il file resta in bozza e Amazon non lo vede |

Accanto a ogni folder c'è il **fac-simile**: un esempio di come deve essere il documento. Se hai un dubbio, aprilo. Sotto il pulsante il portale scrive i formati accettati e il peso massimo del file.

**Nel sito, subito dopo**

Sulla riga del folder premi **«L'ho caricato sul portale»**. La riga diventa Caricato, con il tuo nome e l'ora.

**Documenti che ingannano**

| Documento | A cosa stare attenti |
|---|---|
| **DM10 virtuale** | Serve la versione con il **protocollo INPS definitivo**: quella provvisoria viene respinta |
| **INAIL** | Un solo PDF: la **denuncia** e, come seconda pagina, l'**Anagrafica Aziende** del portale INAIL |
| **Anagrafica INAIL** | Deve essere **dell'azienda del folder**: nel folder di Adecco va quella di Adecco |
| **F24** | Serve la **quietanza** (pagato), non la delega da pagare |
| **LUL** | Solo cedolini ripuliti, un PDF per station |
| **Cedolone di Professional Solutions** | Insieme va l'elenco degli iscritti EBILOG degli stessi dipendenti |

**Azienda sbagliata, errore più comune.** I documenti di Adecco e di Professional Solutions hanno spesso lo stesso nome. Guarda sempre l'intestazione e il codice fiscale prima di caricare.

**Regola da ricordare:** folder giusto, mese giusto, azienda giusta. Poi Invia, poi la spunta.`,
      esercizi: [
        g("a", scelta("Hai selezionato il PDF sul portale ma non hai premuto «Invia». Cosa succede?", ["Amazon lo controlla lo stesso", "Resta in bozza: Amazon non lo vede", "Viene cancellato subito"], 1, "Senza Invia il folder resta in bozza e il documento non parte.")),
        g("b", scelta("Ti arriva un PDF e non sai in che folder va. Cosa usi?", ["Lo carico nel folder Varie", "La vista «Dove va questo file?» del registro", "Chiedo ad Amazon"], 1, "Il sito legge il file e ti dice azienda, mese, folder e nome corretto."),
          scelta("Trascini un PDF in «Dove va questo file?». Il sito lo conserva?", ["Sì, nell'archivio", "No: lo legge, ti risponde e te lo ridà rinominato", "Sì, per 30 giorni"], 1, "Il sito non salva nessun documento della compliance.")),
        g("c", scelta("Per il folder INAIL di Adecco ti arriva l'Anagrafica Aziende intestata a Professional Solutions. Va bene?", ["Sì, è lo stesso gruppo", "No: serve quella intestata ad Adecco", "Sì, se la data è recente"], 1, "L'anagrafica deve essere dell'azienda del folder: Amazon respinge quella sbagliata."),
          scelta("Cosa va nel PDF del folder INAIL?", ["Solo la quietanza F24", "La denuncia e, come seconda pagina, l'Anagrafica Aziende", "Solo l'Anagrafica Aziende"], 1, "È un unico PDF: denuncia più anagrafica. La quietanza va nel folder F24 Premio INAIL.")),
        g("d", scelta("Ti mandano il DM10 virtuale senza protocollo INPS definitivo. Cosa fai?", ["Lo carico: è comunque il DM10", "Chiedo la versione con il protocollo definitivo", "Lo carico nel folder UNIEMENS"], 1, "Amazon vuole il protocollo definitivo: la versione provvisoria viene respinta.")),
        g("e", scelta("Hai premuto Invia sul portale. Cosa manca?", ["Niente", "La spunta «L'ho caricato sul portale» nel registro", "Una mail ad Amazon"], 1, "Il sito non è collegato al portale: il caricamento va segnato a mano nel registro."),
          scelta("Per il folder F24 ti arriva la delega ancora da pagare. Va bene?", ["Sì", "No: serve la quietanza, cioè la prova del pagamento", "Sì, se l'importo è giusto"], 1, "Il folder chiede la quietanza: la delega non dimostra che è stato pagato.")),
      ],
      approfondisci: [REGISTRO],
    },
    {
      slug: "i-fac-simile", titolo: "I fac-simile: riconoscere i documenti", minuti: 10,
      obiettivo: "Riconoscere a colpo d'occhio i documenti più importanti e sapere quale dato controllare su ognuno.",
      testo: `Accanto a ogni folder il portale mette un **fac-simile**: un esempio del documento che Amazon si aspetta. Li trovi tutti anche nel registro, vista **Fac-simile**, e qui sotto ci sono i più importanti.

Servono a una cosa sola: quando arriva un file, lo metti accanto al fac-simile e ti chiedi **«è lo stesso tipo di documento?»**.

**Cosa controllare, documento per documento**

| Documento | Come lo riconosci | Il dato che conta |
|---|---|---|
| **DM10 virtuale** | Titolo «Attestazione della denuncia contributiva relativa al periodo» | Il **Numero di Pratica** in alto: se manca, non è definitivo |
| **UNIEMENS** | Ricevuta INPS con «Trasmissione n.» | **Codice fiscale e ragione sociale** dell'azienda, e il periodo |
| **F24** | Quietanza scaricata dal Cassetto Fiscale | Deve risultare **pagato**, con i contributi del mese giusto |
| **D.U.R.C.** | Una pagina con scritto «risulta regolare» | La **scadenza di validità**: vale 120 giorni |
| **Cassetto Previdenziale** | Un unico PDF di molte pagine | Le **sei estrazioni**, tutte |
| **LUL e Riepilogo LUL** | Cedolino e, dopo, una tabella di voci con i totali | Il **riepilogo** con il numero di dipendenti |
| **Attestazioni di pagamento** | Distinta dei bonifici degli stipendi | Lo **stato** del bonifico: eseguito |

**Le sei estrazioni del Cassetto Previdenziale**

1. Dati sintetici
2. DM10 trasmessi
3. Pagamenti F24, con il dettaglio mensile
4. Crediti e inadempienze
5. E-mens trasmessi
6. Dilazioni amministrative

Se ne manca una, Amazon respinge e chiede di integrare.

**Due folder hanno un modello Excel, non un PDF.** Per **TRC payroll file** ed **Elenco del Personale** il portale dà un file .xlsx da compilare. L'Elenco del Personale ha regole rigide: un solo file con tutti i dipendenti, **nessuna colonna aggiunta, spostata o rinominata**, il periodo scritto come 2026-11, le date come gg/mm/aaaa. Se cambi il modello, il portale non lo accetta.

**I dati nei fac-simile sono di esempio.** Periodi, importi e nomi sono vecchi e inventati: guarda la **forma** del documento, non i numeri.

**Regola da ricordare:** prima di caricare, confronta con il fac-simile e controlla azienda e periodo.`,
      facSimile: [
        { file: "01_DM10 virtuale_fac-simile.pdf", titolo: "DM10 virtuale", guarda: "il titolo «Attestazione della denuncia contributiva», il periodo, e in alto la riga con Data di Presentazione e Numero di Pratica.", nostro: [
          { file: "nostro_DM10_definitivo.pdf", nota: "DM10 di Adecco di settembre 2026: accanto alla data di presentazione c'è il Numero di Pratica. Questo è quello buono." },
          { file: "nostro_DM10_provvisorio.pdf", nota: "DM10 di Adecco di ottobre 2026, come è arrivato la prima volta: al posto del numero c'è scritto «Da Generare». Così Amazon lo respinge: va chiesta la versione definitiva." },
        ] },
        { file: "02_UNIEMENS_fac-simile.pdf", titolo: "UNIEMENS", guarda: "codice fiscale e ragione sociale dell'azienda, «Trasmissione n.», il periodo e il numero di denunce individuali.", nostro: [{ file: "nostro_UNIEMENS.pdf", nota: "Ricevuta di Adecco, periodo 2026-09. La forma è diversa dal fac-simile (è più recente), ma i dati da controllare sono gli stessi: ragione sociale, codice fiscale, periodo. La riga coperta in nero è il codice fiscale di chi ha trasmesso: l'abbiamo tolto solo qui nel corso." }] },
        { file: "05_Cassetto Previdenziale INPS_fac-simile.pdf", titolo: "Cassetto Previdenziale INPS", guarda: "la prima pagina elenca le sei estrazioni richieste; le pagine dopo mostrano da dove si scarica ognuna.", nostro: [{ file: "nostro_Cassetto_Previdenziale.pdf", nota: "Cassetto di Adecco di ottobre 2026: 22 pagine. Scorrilo e cerca i titoli delle estrazioni (Dati Sintetici, Lista DM10, Lista F24…): devono esserci tutte." }] },
        { file: "11_LUL_Riepilogo LUL_fac-simile.pdf", titolo: "LUL e Riepilogo LUL", guarda: "la prima pagina è un cedolino, la seconda è il riepilogo: una tabella di voci con, a destra, il numero di dipendenti.", nostro: [{ file: "nostro_Riepilogo_LUL.pdf", nota: "Il «cedolone» di Professional Solutions di ottobre 2026: è il riepilogo generale, con i totali di tutti i dipendenti e nessun nome. I cedolini dei singoli lavoratori qui non li mostriamo." }] },
        { file: "04_DURC_fac-simile.pdf", titolo: "D.U.R.C. online", guarda: "la frase «risulta regolare» e la data di scadenza della validità." },
        { file: "15_Elenco del Personale_istruzioni.pdf", titolo: "Elenco del Personale: le istruzioni", guarda: "le regole numerate: un solo file .xlsx, modello non modificabile, campi obbligatori e formato delle date." },
      ],
      esercizi: [
        g("a", conFac("01_DM10 virtuale_fac-simile.pdf", "Guarda il fac-simile del DM10 virtuale. Quale dato dice che la denuncia è stata presentata in modo definitivo?", ["Il numero di dipendenti", "Il Numero di Pratica, accanto alla Data di Presentazione", "La somma a debito"], 1, "Il DM10 definitivo ha il Numero di Pratica: senza, Amazon lo respinge.")),
        g("b", conFac("02_UNIEMENS_fac-simile.pdf", "Guarda il fac-simile UNIEMENS. Quali dati controlli per essere sicura che la ricevuta sia dell'azienda del folder?", ["Codice fiscale e ragione sociale", "Il totale a credito", "Il numero di denunce eliminate"], 0, "Adecco e Professional Solutions hanno ricevute uguali nella forma: le distingui da codice fiscale e ragione sociale."),
          conFac("02_UNIEMENS_fac-simile.pdf", "Guarda il fac-simile UNIEMENS. Oltre all'azienda, cosa controlli prima di caricarlo nel folder di ottobre?", ["Che il periodo sia ottobre", "Che il totale a debito sia zero", "Che ci sia la firma"], 0, "La ricevuta riporta il periodo: deve essere il mese di competenza del folder.")),
        g("c", conFac("05_Cassetto Previdenziale INPS_fac-simile.pdf", "Guarda la prima pagina del fac-simile del Cassetto Previdenziale. Quante estrazioni chiede?", ["Due", "Quattro", "Sei"], 2, "Sono sei: dati sintetici, DM10 trasmessi, pagamenti F24, crediti e inadempienze, e-mens, dilazioni."),
          conFac("05_Cassetto Previdenziale INPS_fac-simile.pdf", "Ti arriva un Cassetto Previdenziale con i soli dati sintetici. Guarda il fac-simile: va bene?", ["Sì, basta la prima estrazione", "No: mancano le altre cinque estrazioni", "Sì, se è dell'anno giusto"], 1, "Il fac-simile chiede sei estrazioni in un unico PDF: con una sola Amazon respinge.")),
        g("d", conFac("11_LUL_Riepilogo LUL_fac-simile.pdf", "Guarda il fac-simile del LUL di Professional Solutions. Cosa c'è nella seconda pagina?", ["Un altro cedolino", "Il riepilogo: le voci del mese con il numero di dipendenti", "L'F24"], 1, "Il folder vuole i cedolini e anche il riepilogo (il «cedolone»): la tabella delle voci con i totali.")),
        g("e", conFac("15_Elenco del Personale_istruzioni.pdf", "Leggi le istruzioni dell'Elenco del Personale. Puoi aggiungere una colonna al modello?", ["Sì, in fondo", "No: ogni modifica al modello blocca l'invio", "Sì, se la colori"], 1, "Le istruzioni lo dicono al punto 3: nessuna colonna aggiunta, spostata o rinominata."),
          conFac("15_Elenco del Personale_istruzioni.pdf", "Leggi le istruzioni dell'Elenco del Personale. Come si scrive il periodo di riferimento di novembre 2026?", ["11/2026", "2026-11", "novembre 2026"], 1, "Il formato è aaaa-mm: 2026-11.")),
        g("g", conFac("nostro_DM10_provvisorio.pdf", "Questo è un DM10 nostro, arrivato da Adecco. Guarda la riga in alto con il Numero di Pratica: lo carichi?", ["Sì, è il DM10 del mese", "No: c'è scritto «Da Generare», serve la versione definitiva", "Sì, ma nel folder UNIEMENS"], 1, "«Da Generare» vuol dire che la pratica non ha ancora il numero: Amazon lo respinge."),
          conFac("nostro_DM10_definitivo.pdf", "Questo è un DM10 nostro, arrivato da Adecco. Guarda la riga in alto con il Numero di Pratica: lo carichi?", ["Sì: il Numero di Pratica c'è", "No, manca il numero", "No, è un UNIEMENS"], 0, "Accanto alla data di presentazione c'è il Numero di Pratica: è la versione definitiva.")),
        g("h", conFac("nostro_UNIEMENS.pdf", "Questa è una ricevuta UNIEMENS nostra. In quale folder va?", ["Professional Solutions, settembre", "Adecco, settembre", "Adecco, ottobre"], 1, "Ragione sociale Adecco Italia e periodo 2026-09: folder UNIEMENS di Adecco, settembre."),
          conFac("nostro_UNIEMENS.pdf", "Questa è una ricevuta UNIEMENS nostra. Di quale azienda è?", ["Professional Solutions", "Adecco Italia", "Amazon"], 1, "Lo dicono la ragione sociale e il codice fiscale scritti in alto.")),
        g("f", conFac("04_DURC_fac-simile.pdf", "Guarda il fac-simile del D.U.R.C. Quale data ti dice quando serve quello nuovo?", ["La data della richiesta", "La scadenza di validità", "La data di stampa"], 1, "Il DURC vale 120 giorni: prima della scadenza va caricato quello nuovo.")),
      ],
      approfondisci: [REGISTRO],
    },
    {
      slug: "trc-elenco-attestazioni", titolo: "TRC, Elenco del Personale e Attestazioni", minuti: 10,
      obiettivo: "Controllare i tre file dei lavoratori prima di caricarli: nessuno li verifica dopo di te.",
      testo: `Tre folder parlano dei **singoli lavoratori**: chi sono, quante ore hanno fatto, se sono stati pagati. Sono tutti **«No workflow»**: appena caricati diventano verdi e **nessuno li controlla subito**. Se sono sbagliati, lo scopri mesi dopo. Il controllo lo fai tu, prima.

**Cosa sono**

| Folder | Cos'è | Formato |
|---|---|---|
| **TRC payroll file** | Una riga per lavoratore: station, contratto, ore giorno per giorno, netto e lordo | Excel |
| **Elenco del Personale** | L'anagrafica: chi era in forza nel mese, livello, part-time, tipo di contratto | Excel, modello del portale |
| **Attestazioni di pagamento** | Le lettere della banca che certificano i bonifici degli stipendi | PDF |

Ne arrivano **due di ognuno**: uno per i dipendenti (SIC, Professional Solutions) e uno per i somministrati (STD, Adecco). Vanno ciascuno nella pagina della sua azienda.

**I cinque controlli prima di caricare**

**1. Il file è pieno?** Aprilo. È già successo che arrivasse il modello **vuoto**: solo le intestazioni, nessun lavoratore. Il portale lo accetta lo stesso e diventa verde.

**2. Il periodo è giusto?** Nell'Elenco la prima colonna deve dire il mese di competenza, scritto **2026-10**. Nel TRC le colonne dei giorni devono essere quelle del mese.

**3. Il part-time è tra 1 e 100?** Un tempo pieno si scrive **100**, non 0. Le istruzioni del portale lo dicono chiaro, ed è l'errore che abbiamo trovato più spesso.

**4. Le persone sono le stesse?** TRC ed Elenco della stessa azienda devono avere **lo stesso numero di persone**, station per station. Se il TRC ne ha 542 e l'Elenco 538, qualcuno manca o è scritto due volte: chiedi a chi li ha preparati.

**5. Le station ci sono tutte?** Sette station: DER1, DER2, DLO2, DLO4, DLO5, DLZ2, DVN1.

**Le Attestazioni di pagamento**

Sono lettere della banca, più di una per station. Ogni riga è un bonifico: data, importo, nome del lavoratore e la **motivazione**, che deve dire lo stipendio del mese giusto (per esempio «STIPENDIO 10-2026»). Lo stipendio di ottobre viene pagato a **novembre**: il folder resta ottobre.
L'importo di ogni bonifico deve essere uguale al **netto** scritto nel TRC per quella persona.

**I dati personali.** Questi file hanno nomi, codici fiscali e stipendi. Non si girano in chat, non si lasciano sul desktop e nel sito non si caricano: vanno solo sul portale.

**Regola da ricordare:** verde non vuol dire giusto. Su questi tre folder il controllo sei tu.`,
      facSimile: [
        { file: "14_TRC payroll file_template.xlsx", titolo: "TRC payroll file: il modello", guarda: "le colonne: station, date del contratto, percentuale part-time, livello, una colonna per ogni giorno del mese, poi i totali di ore, netto e lordo." },
        { file: "15_Elenco del Personale_template.xlsx", titolo: "Elenco del Personale: il modello", guarda: "le 17 colonne, che non si possono spostare o rinominare, e i due fogli con l'elenco dei contratti." },
        { file: "15_Elenco del Personale_istruzioni.pdf", titolo: "Elenco del Personale: le istruzioni", guarda: "la nota sul campo percentuale part-time: un numero tra 1 e 100, tempo pieno = 100." },
        { file: "16_Attestazioni pagamento retribuzioni_fac-simile.pdf", titolo: "Attestazioni di pagamento delle retribuzioni", guarda: "una riga per ogni bonifico, con importo, stato e data di esecuzione." },
      ],
      esercizi: [
        g("a", scelta("Hai caricato il TRC ed è diventato subito verde. Vuol dire che è corretto?", ["Sì, Amazon l'ha controllato", "No: è un folder senza controllo, diventa verde qualunque file carichi", "Sì, se pesa più di 1 MB"], 1, "I folder «No workflow» diventano verdi al caricamento: nessuno ha guardato il contenuto."),
          scelta("Ti arriva un TRC di 15 KB con le sole intestazioni. Cosa fai?", ["Lo carico: il portale lo accetta", "Non lo carico: è il modello vuoto, chiedo quello compilato", "Lo carico nel folder Elenco del Personale"], 1, "È già successo: il portale accetta anche un file vuoto, ma dentro non c'è nessun lavoratore.")),
        g("b", conFac("15_Elenco del Personale_istruzioni.pdf", "Leggi le istruzioni. Un lavoratore a tempo pieno: cosa va scritto in «percentuale part-time»?", ["0", "100", "Niente, si lascia vuoto"], 1, "Il campo vuole un numero tra 1 e 100: il tempo pieno è 100."),
          conFac("15_Elenco del Personale_istruzioni.pdf", "Nell'Elenco 227 persone hanno 0 nella percentuale part-time. Leggi le istruzioni: va bene?", ["Sì, 0 vuol dire tempo pieno", "No: il numero deve essere tra 1 e 100, il tempo pieno è 100", "Sì, se sono a tempo indeterminato"], 1, "Le istruzioni chiedono un numero tra 1 e 100: lo 0 non è ammesso.")),
        g("c", scelta("Il TRC dei somministrati ha 542 persone, l'Elenco del Personale 538. Cosa fai?", ["Carico tutti e due: è normale", "Chiedo a chi li ha preparati chi manca o chi è doppio, prima di caricare", "Cancello quattro righe dal TRC"], 1, "I due file descrivono le stesse persone: se i numeri non tornano c'è un errore da capire, non da correggere a mano."),
          scelta("Come confronti in fretta TRC ed Elenco della stessa azienda?", ["Conto le persone, station per station", "Guardo solo il nome del file", "Controllo il colore sul portale"], 0, "Il conteggio per station fa saltare fuori subito chi manca e dove.")),
        g("d", scelta("Le attestazioni della banca dicono «STIPENDIO 10-2026», pagato il 12 novembre. In che folder vanno?", ["Novembre", "Ottobre", "Dicembre"], 1, "Conta il mese dello stipendio, non il giorno del bonifico: ottobre."),
          scelta("Su un'attestazione, a cosa deve essere uguale l'importo del bonifico?", ["Al lordo del TRC", "Al netto scritto nel TRC per quella persona", "Al costo aziendale"], 1, "Il bonifico è il netto in busta: lo stesso numero che c'è nel TRC.")),
        g("e", scelta("Un collega ti chiede di mandargli il TRC su Teams per dargli un'occhiata. Cosa fai?", ["Glielo mando", "Non lo giro: ha nomi, codici fiscali e stipendi", "Lo carico nel sito così lo vede"], 1, "Questi file hanno dati personali: vanno solo sul portale.")),
      ],
      approfondisci: [REGISTRO],
    },
    {
      slug: "rifiuti", titolo: "Quando Amazon respinge un documento", minuti: 8,
      obiettivo: "Leggere il motivo di un rifiuto, correggere e ricaricare senza perdere giorni.",
      testo: `Un rifiuto non è un guaio: è un documento da sistemare. Diventa un guaio se **nessuno se ne accorge**.

**Come te ne accorgi**

- il folder sul portale torna **rosso**, con un contatore dei giorni rimasti;
- dentro, il file è **barrato** e nella colonna «Note controller» c'è scritto il motivo (spesso solo «FileNonConforme»);
- nella **Chat** del portale chi controlla spiega cosa non va.

La spiegazione vera è quasi sempre in chat: **leggila prima di fare qualsiasi cosa**.

**Cosa fai, in ordine**

| Passo | Cosa fai | Dove |
|---|---|---|
| 1 | Leggi il motivo in chat | Portale |
| 2 | Porti la riga a **Respinto** e scrivi il motivo | Registro |
| 3 | Chiedi il documento corretto al referente, citando le parole di Amazon | Teams o mail |
| 4 | Ricarichi il file corretto e premi **Invia** | Portale |
| 5 | Rispondi in chat spiegando cosa hai cambiato | Portale |
| 6 | Metti di nuovo la spunta **Caricato** | Registro |

**I motivi più frequenti**

| Motivo | Cosa serve |
|---|---|
| Documento dell'azienda sbagliata | Lo stesso documento, intestato all'azienda giusta |
| Manca un pezzo (es. l'elenco iscritti insieme al cedolone) | Il pezzo mancante, riferito agli stessi dipendenti |
| Gli importi di due documenti non coincidono | Una spiegazione scritta e, se la chiedono, un prospetto |
| Versione provvisoria | Quella definitiva, con il protocollo |

**Quando i numeri non tornano.** A volte la differenza è giusta: per esempio un F24 più alto della denuncia perché comprende anche arretrati di altri periodi. In quel caso non c'è niente da correggere: va **spiegato in chat**, con gli importi. La spiegazione però deve darla chi ha fatto il conto, cioè il referente: non si inventa.

**Il tempo.** Un folder respinto resta aperto pochi giorni. Chiedi la correzione **lo stesso giorno**.

**Tenere il registro allineato.** Se hai un dubbio che registro e portale dicano cose diverse, c'è l'**import dal portale**: legge i colori di tutti i folder e mostra le differenze prima di applicarle. Non cancella niente. Lo può fare solo l'amministratore del registro: se non sei tu, chiedilo a lui.

**Regola da ricordare:** prima leggi la chat, poi segna Respinto, poi chiedi.`,
      esercizi: [
        g("a", scelta("Un folder è tornato rosso con scritto «FileNonConforme». Qual è la prima cosa da fare?", ["Ricaricare lo stesso file", "Leggere in chat il motivo del rifiuto", "Aspettare il promemoria del mese dopo"], 1, "«FileNonConforme» non dice cosa non va: la spiegazione è nella chat del portale.")),
        g("b", scelta("Hai letto il motivo del rifiuto. Cosa fai nel registro?", ["Lascio «Caricato»", "Porto la riga a «Respinto» e scrivo il motivo", "Cancello la riga"], 1, "Respinto con il motivo: così chiunque apra il registro sa cosa serve."),
          scelta("Hai ricaricato il documento corretto e premuto Invia. Che stato metti?", ["Respinto", "Validato", "Caricato"], 2, "È di nuovo sul portale in attesa di controllo: Caricato. Validato lo diventa solo quando Amazon lo accetta.")),
        g("c", scelta("Amazon dice che l'F24 è più alto del premio della denuncia. Il referente spiega che l'F24 comprende arretrati. Cosa fai?", ["Chiedo un F24 con l'importo più basso", "Scrivo la spiegazione in chat, con gli importi", "Non rispondo: è giusto così"], 1, "Se la differenza è corretta non si cambia il documento: si spiega in chat.")),
        g("d", scelta("Non sai perché due importi sono diversi. Cosa scrivi ad Amazon?", ["Una spiegazione plausibile", "Niente finché il referente non mi dà la spiegazione vera", "Che è un errore del portale"], 1, "La spiegazione la dà chi ha fatto il conto: non si inventa."),
          scelta("Un folder è stato respinto oggi. Quando chiedi la correzione?", ["Oggi stesso", "Con le richieste del mese prossimo", "Quando arriva il promemoria"], 0, "I folder respinti restano aperti pochi giorni: la richiesta parte subito.")),
        g("e", scelta("Temi che il registro non sia allineato al portale. Cosa usi?", ["Riscrivo tutte le righe a mano", "L'import dal portale: mostra le differenze e poi decido se applicarle", "Cancello il mese e ricomincio"], 1, "L'import legge i colori del portale e mostra le differenze prima di applicarle, senza cancellare niente.")),
      ],
      approfondisci: [REGISTRO],
    },
    {
      slug: "richieste-particolari", titolo: "Le richieste particolari di Amazon", minuti: 9,
      obiettivo: "Conoscere le richieste meno ovvie che Amazon ha già fatto, per non farsele ripetere.",
      testo: `Queste richieste non sono scritte accanto ai folder: le abbiamo imparate **dai rifiuti**. Ognuna è costata qualche giorno. Sono qui perché non succeda due volte.

**1. Il documento è dell'altra azienda**

È il rifiuto più frequente. Adecco e Professional Solutions mandano documenti con lo stesso nome e la stessa forma. È già successo con la **ricevuta UNIEMENS** e con l'**Anagrafica INAIL**: caricata quella di un'azienda nel folder dell'altra.
*Cosa fare:* prima di caricare, leggi ragione sociale e codice fiscale.

**2. INAIL di Adecco: quale trimestre**

L'INAIL di Adecco si paga ogni tre mesi. Nel folder di un mese Amazon vuole il **trimestre pagato in quel periodo**, non l'ultimo uscito. Per settembre ha voluto il **secondo** trimestre (pagato ad agosto), non il terzo.
*Cosa fare:* nella richiesta ad Adecco scrivi quale trimestre serve. Denuncia e quietanza F24 devono essere dello stesso trimestre.

**3. Premio INAIL e F24 devono coincidere**

Amazon confronta il premio della denuncia con l'importo pagato. Se sono diversi chiede di **correggere o spiegare**. Da noi l'F24 era più alto perché comprendeva arretrati.
*Cosa fare:* chiedi la spiegazione al referente e scrivila in chat, con gli importi.

**4. Cassetto Previdenziale incompleto**

Respinto con: «da integrare con storico inquadramento, lista DM10, lista F24 estesa per mese».
*Cosa fare:* controlla che ci siano tutte e sei le estrazioni del fac-simile, con gli F24 **mese per mese**.

**5. LUL di Professional Solutions: non bastano i cedolini**

Amazon ha chiesto di integrare con il **riepilogo paga** (il cedolone) e con l'**elenco degli iscritti EBILOG degli stessi dipendenti**, del mese o del trimestre.
*Cosa fare:* chiedi i tre pezzi insieme: cedolini, cedolone, elenco EBILOG.

**6. F24 INPS: deve contenere i contributi di quel mese**

Respinto perché la quietanza caricata non mostrava i contributi DM10 del mese del folder. Quella giusta è pagata il **16 del mese dopo**.
*Cosa fare:* sulla quietanza cerca il periodo di riferimento, non la data di pagamento.

**7. DM10: serve il Numero di Pratica**

La versione senza numero è provvisoria e viene respinta.

**Come nascono queste regole.** Ogni volta che Amazon chiede qualcosa di nuovo, scrivi il motivo nel registro, sulla riga respinta. Dopo qualche mese quella nota vale più del fac-simile.

**Regola da ricordare:** azienda giusta, periodo giusto, tutti i pezzi. Tre controlli prima di ogni caricamento.`,
      facSimile: [
        { file: "03_F24 INPS IRPEF_fac-simile.pdf", titolo: "F24 INPS IRPEF", guarda: "il fac-simile spiega come scaricare la quietanza dal Cassetto Fiscale; nella quietanza conta il periodo di riferimento dei contributi.", nostro: [{ file: "nostro_F24_INPS.pdf", nota: "Quietanza di Professional Solutions: versata il 16/11/2026, ma le righe INPS DM10 dicono 10 2026. Va nel folder di ottobre." }] },
        { file: "06_INAIL autoliquidazione_fac-simile.pdf", titolo: "INAIL", guarda: "l'intestazione: ragione sociale e codice fiscale devono essere dell'azienda del folder. È il controllo che ha fatto respingere il nostro.", nostro: [{ file: "nostro_INAIL.pdf", nota: "Quello di Adecco del secondo trimestre 2026, come l'abbiamo ricaricato dopo il rifiuto: prima pagina la denuncia con il premio, seconda pagina l'Anagrafica Aziende intestata ad Adecco." }] },
        { file: "16_Attestazioni pagamento retribuzioni_fac-simile.pdf", titolo: "Attestazioni di pagamento delle retribuzioni", guarda: "la distinta dei bonifici con, per ogni riga, lo stato e la data di esecuzione." },
      ],
      esercizi: [
        g("a", scelta("Nel folder UNIEMENS di Adecco è stata caricata la ricevuta di Professional Solutions. Cosa succede?", ["Va bene, sono dello stesso gruppo", "Amazon respinge: è un documento di un'altra società", "Amazon la sposta nel folder giusto"], 1, "È già successo: la ricevuta deve essere dell'azienda del folder, con il suo numero di trasmissione."),
          scelta("Prima di caricare un documento, cosa controlli per non sbagliare azienda?", ["Il nome del file", "Ragione sociale e codice fiscale scritti nel documento", "La data della mail"], 1, "I nomi dei file si assomigliano: l'azienda si legge dentro il documento.")),
        g("b", scelta("Folder INAIL di Adecco di settembre. Quale trimestre ha voluto Amazon?", ["Il terzo, appena chiuso", "Il secondo, pagato ad agosto", "Il primo"], 1, "Vale il trimestre pagato in quel periodo: per settembre il secondo, versato ad agosto.")),
        g("c", scelta("Amazon respinge il Cassetto Previdenziale: «integrare con lista DM10 e lista F24 estesa per mese». Cosa chiedi al referente?", ["Lo stesso PDF, rinominato", "Il Cassetto completo: tutte le estrazioni, con gli F24 mese per mese", "Solo il DM10 del mese"], 1, "Il fac-simile chiede sei estrazioni: mancavano quelle su DM10 e F24 mensili."),
          scelta("Per il folder LUL di Professional Solutions sono arrivati solo i cedolini. Cosa manca?", ["Niente", "Il riepilogo paga e l'elenco iscritti EBILOG degli stessi dipendenti", "L'F24"], 1, "Amazon ha chiesto tutti e tre: cedolini, cedolone ed elenco EBILOG.")),
        g("d", scelta("La quietanza F24 dei contributi di settembre: quando risulta pagata?", ["Il 16 settembre", "Il 16 ottobre", "Il 30 novembre"], 1, "I contributi di un mese si versano il 16 del mese dopo: va nel folder di settembre anche se pagata a ottobre."),
          scelta("Su una quietanza F24, cosa ti dice in che folder va?", ["La data di pagamento", "Il periodo di riferimento dei contributi", "L'importo"], 1, "Conta il mese a cui i contributi si riferiscono, non il giorno in cui sono stati pagati.")),
        g("e", scelta("Amazon fa una richiesta che non avevi mai visto. Dove la scrivi perché non si ripeta?", ["Da nessuna parte", "Nel registro, sulla riga respinta, con il motivo", "In un foglio sul mio PC"], 1, "Il motivo scritto sulla riga resta per chi caricherà quel folder il mese dopo.")),
        g("g", conFac("nostro_F24_INPS.pdf", "Questa è una quietanza F24 nostra. Guarda le righe INPS con scritto DM10: di che mese sono i contributi?", ["Novembre 2026, la data del versamento", "Ottobre 2026, il periodo di riferimento", "Settembre 2026"], 1, "Le righe INPS DM10 riportano 10 2026: è la quietanza di ottobre, anche se pagata il 16 novembre.")),
        g("f", conFac("16_Attestazioni pagamento retribuzioni_fac-simile.pdf", "Guarda il fac-simile delle Attestazioni di pagamento. Cosa deve risultare per ogni stipendio?", ["Solo l'importo", "Lo stato del bonifico e la data di esecuzione", "Il codice fiscale del lavoratore"], 1, "È la prova che gli stipendi sono stati pagati davvero: serve lo stato e la data di esecuzione.")),
      ],
      approfondisci: [REGISTRO],
    },
  ],
};
