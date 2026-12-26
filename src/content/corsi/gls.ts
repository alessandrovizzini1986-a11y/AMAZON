/**
 * Corso "Il controllo di GLS": espansione del corso sui tracking, per Castel Maggiore.
 * GLS non ha i CSV di Amazon: si incrociano quattro file (Zucchetti, presenze, log giornaliero, timbrature).
 * Nomi e casi sono inventati; le regole sono quelle di src/domain/gls/verifica.ts.
 */
import type { Corso, Esercizio, Gruppo } from "@/domain/corsi/corsi";

const scelta = (domanda: string, opzioni: string[], giusta: number, perche: string): Esercizio => ({ tipo: "scelta", domanda, opzioni, giusta, perche });
const numeri = (domanda: string, campi: [string, number][], perche: string): Esercizio => ({ tipo: "numeri", domanda, campi: campi.map(([nome, valore]) => ({ nome, valore })), perche });
const g = (id: string, ...alternative: Esercizio[]): Gruppo => ({ id, alternative });
const PAGINA = { href: "/presenze/gls", label: "Apri Presenze GLS" };
const VADEMECUM = { href: "/vademecum/19-verifica-gls", label: "Istruzioni: Verifica GLS" };

export const CORSO_GLS: Corso = {
  id: "controllo-gls",
  titolo: "Il controllo di GLS",
  descrizione: "Espansione del corso sui tracking, per Castel Maggiore: lo Zucchetti con le ore standard, il file presenze, le timbrature e il log giornaliero, e come il sito li incrocia.",
  perChi: "Chi controlla le presenze di GLS. Da fare dopo il corso «Tracking, contratti e Accordo».",
  lezioni: [
    {
      slug: "gls-non-e-amazon", titolo: "GLS gira in un altro modo", minuti: 6,
      obiettivo: "Sapere quali file servono per GLS e cosa dice ognuno.",
      testo: `Per Amazon il controllo parte dai CSV del portale: Amazon dice chi ha consegnato, e noi lo confrontiamo con il tracking. **GLS quei CSV non li ha.** A Castel Maggiore la verità si ricostruisce mettendo insieme quattro file, ognuno con un pezzo.

**I quattro file**

| File | Cosa dice | Chi lo compila |
|---|---|---|
| **Zucchetti** | L'orario **standard** di ogni dipendente, giorno per giorno: quando dovrebbe lavorare da contratto | Noi, ogni mese |
| **File presenze** | Cosa è stato **scritto** per ogni persona e ogni giorno: ore lavorate e giustificativi | La sede di Castel Maggiore |
| **Log giornaliero** | Chi è **uscito in giro** con il furgone, a che ora, per quanto | La sede, giorno per giorno |
| **Badgebox (timbrature)** | Chi ha **timbrato** entrata e uscita, e a che ora | Il lettore dei badge |

Nessuno dei quattro basta da solo. Il file presenze è quello che diventa busta paga, quindi è lui che si controlla: gli altri tre servono a capire se dice il vero.

**Le tre domande**

1. Le ore scritte tornano con l'**orario di contratto**? (presenze contro Zucchetti)
2. Chi ha ore scritte è **uscito davvero**? E chi è uscito ha le ore? (presenze contro log)
3. Chi lavora **timbra**? E le ore scritte sono quelle timbrate? (presenze contro timbrature)

**Chi c'è a Castel Maggiore**

Come su Amazon, due gruppi: i **dipendenti** (SIC) e i **somministrati** (STD). Lo Zucchetti riguarda solo i dipendenti: per i somministrati l'orario di contratto non è scritto da nessuna parte, quindi per loro la prima domanda non si può fare.

**L'ordine del lavoro**

| Quando | Cosa |
|---|---|
| A inizio mese | Si compila lo Zucchetti del mese appena chiuso con le ore standard |
| Subito dopo | Si raccolgono presenze, log e timbrature dello stesso mese |
| Poi | Si trascinano tutti nella pagina **GLS → Presenze GLS** e si guardano le righe |

**Regola da ricordare:** su GLS non c'è un file che ha ragione. Ha ragione quello che tre file su quattro dicono insieme.`,
      esercizi: [
        g("a", scelta("Perché per GLS non si usa la Verifica tracking di Amazon?", ["Perché GLS non ha i CSV del portale Amazon", "Perché a GLS non ci sono somministrati", "Perché a GLS non si fanno straordinari"], 0, "La verifica Amazon parte dai CSV del portale: GLS non li ha, quindi si incrociano altri file.")),
        g("b", scelta("Quale file diventa busta paga, ed è quindi quello da controllare?", ["Il log giornaliero", "Il file presenze", "Le timbrature"], 1, "Il file presenze è quello che viene pagato: gli altri servono a verificarlo."),
          scelta("Quale file dice chi è uscito in giro con il furgone?", ["Lo Zucchetti", "Il log giornaliero", "Il file presenze"], 1, "Il log giornaliero registra ogni giro: autista, orari, durata.")),
        g("c", scelta("Per chi vale lo Zucchetti?", ["Per tutti", "Solo per i dipendenti", "Solo per i somministrati"], 1, "Lo Zucchetti ha l'orario standard dei dipendenti: i somministrati non ci sono.")),
        g("d", scelta("Il file presenze dice che una persona era in malattia; log e timbrature dicono che ha lavorato. Chi ha ragione?", ["Il file presenze, perché è quello ufficiale", "Probabilmente log e timbrature: due file dicono la stessa cosa", "Nessuno: si lascia così"], 1, "Su GLS nessun file ha ragione da solo: conta quello che più file dicono insieme. Qui va chiesto alla sede.")),
      ],
      approfondisci: [PAGINA, VADEMECUM],
    },
    {
      slug: "lo-zucchetti", titolo: "Lo Zucchetti: le ore standard", minuti: 9,
      obiettivo: "Compilare lo Zucchetti del mese, facendo attenzione ai giorni dei part-time.",
      testo: `Nello Zucchetti di GLS non si scrivono le ore lavorate: si scrive l'**orario standard**, cioè quando ogni dipendente dovrebbe lavorare da contratto. È il metro con cui poi si misura il file presenze.

**Com'è fatto**

Un solo foglio, **ORARI**. Per ogni dipendente cinque righe, una colonna per ogni giorno del mese:

| Riga | Cosa contiene |
|---|---|
| **E1** | Prima entrata |
| **U1** | Prima uscita |
| **E2** | Seconda entrata, dopo la pausa |
| **U2** | Ultima uscita |
| **TOTALE** | Una formula: le ore del giorno. Non si tocca |

**L'orario del tempo pieno**

Da lunedì a venerdì: **08:00–12:00** e **13:00–16:48**. Fanno 4 ore la mattina e 3 ore e 48 minuti il pomeriggio: **7,8 ore** al giorno, 39 a settimana. Sabato e domenica vuoti.

**I part-time: attenzione ai giorni**

Un part-time non lavora meno ore tutti i giorni: spesso lavora **solo alcuni giorni**. Due persone con la stessa percentuale possono avere giorni diversi.

| Tipo | Esempio |
|---|---|
| Part-time verticale | Tre giorni interi a settimana: uno martedì–giovedì, un altro mercoledì–venerdì |
| Part-time orizzontale | Tutti i giorni, ma solo la mattina: 08:00–12:00 |

I giorni non si indovinano e non si calcolano dalla percentuale: **si copiano dallo Zucchetti del mese prima**. Se a ottobre una persona aveva ore solo martedì, mercoledì e giovedì, a novembre avrà gli stessi giorni.

**Come si compila il mese nuovo**

1. Parti dal file vuoto del mese e da quello compilato del mese prima.
2. Per ogni persona, per ogni giorno della settimana, copia l'orario che aveva il mese prima.
3. Chi è nuovo e a tempo pieno prende l'orario pieno. Chi è nuovo e part-time va chiesto: i suoi giorni non li sai.
4. Controlla che la percentuale part-time sia la stessa del mese prima.

**I festivi**

Nel giorno del patrono (a Castel Maggiore il 30 novembre) e negli altri festivi in settimana, lo Zucchetti si compila come un giorno normale: è l'orario teorico. Sarà il file presenze a dire se la persona ha lavorato o no.

**Regola da ricordare:** nello Zucchetti scrivi il contratto, non quello che è successo.`,
      esercizi: [
        g("a", numeri("Un tempo pieno fa 08:00–12:00 e 13:00–16:48. Quante ore sono in un giorno, e in una settimana di cinque giorni?", [["Ore al giorno", 7.8], ["Ore a settimana", 39]], "4 ore la mattina più 3 ore e 48 minuti (3,8) il pomeriggio = 7,8. Per cinque giorni = 39."),
          numeri("Novembre ha 21 giorni da lunedì a venerdì. Quante ore standard ha un tempo pieno (7,8 h al giorno)?", [["Ore standard del mese", 163.8]], "21 giorni × 7,8 ore = 163,8 ore.")),
        g("b", scelta("Come sai in quali giorni lavora un part-time?", ["Li calcolo dalla percentuale", "Li copio dallo Zucchetti del mese prima", "Metto sempre da lunedì a mercoledì"], 1, "Due part-time con la stessa percentuale possono avere giorni diversi: i giorni si copiano dal mese prima."),
          scelta("A ottobre una persona aveva ore solo martedì, mercoledì e giovedì. A novembre cosa scrivi il lunedì?", ["Niente: non è un suo giorno", "L'orario pieno", "Metà orario"], 0, "I giorni di contratto restano gli stessi: il lunedì resta vuoto.")),
        g("c", scelta("Un part-time verticale al 60% e uno orizzontale al 50%: chi lavora tutti i giorni?", ["Quello verticale", "Quello orizzontale", "Nessuno dei due"], 1, "L'orizzontale lavora tutti i giorni per meno ore; il verticale solo alcuni giorni, a orario pieno.")),
        g("d", scelta("Nello Zucchetti del mese trovi una persona che il mese prima non c'era, part-time. Cosa fai?", ["Le metto l'orario pieno", "Chiedo i suoi giorni di contratto: non li posso sapere", "La cancello dal file"], 1, "Per un nuovo part-time i giorni non si possono ricavare da nessun file: vanno chiesti.")),
        g("e", scelta("Il 30 novembre è il patrono. Cosa scrivi nello Zucchetti per un tempo pieno?", ["Lo lascio vuoto", "L'orario standard, come un giorno normale", "Solo la mattina"], 1, "Lo Zucchetti è l'orario teorico: se ha lavorato o no lo dirà il file presenze."),
          scelta("Cosa si scrive nella riga TOTALE?", ["Le ore lavorate", "Niente: è una formula", "La percentuale part-time"], 1, "TOTALE calcola da solo le ore del giorno dalle quattro righe sopra.")),
      ],
      approfondisci: [VADEMECUM],
    },
    {
      slug: "il-file-presenze", titolo: "Il file presenze, colonna per colonna", minuti: 10,
      obiettivo: "Leggere una riga del foglio Presenze e sapere dove finiscono le ore dei festivi.",
      testo: `Il file presenze di Castel Maggiore ha più fogli. Quelli che contano sono tre.

| Foglio | Cosa c'è |
|---|---|
| **Presenze** | Una riga per **persona e giorno**: è qui che si scrive |
| Quello con il **nome del mese** | Il riepilogo: una riga per persona e per voce, un giorno per colonna. Si calcola da solo |
| **Anagrafica** | Una riga per persona: dipendente o somministrato, part-time, date del contratto |

**Una riga del foglio Presenze**

| Gruppo di colonne | Cosa dicono |
|---|---|
| Entrata 1, Uscita 1, Entrata 2, Uscita 2 | Gli orari scritti per quel giorno |
| Ore lavorate | Le ore calcolate da quegli orari |
| **Giustificativi** | Ferie, ex festività, ROL, 104, permesso sindacale, malattia, PNR, visita medica, donazione sangue |
| La colonna con i **due puntini** | Non ha un titolo: sono gli **«Altri giustificativi»**. Il nome lo trovi nel foglio del mese |
| Ore extra, Ore ordinarie, Ore tot. | Il conto finale del giorno |

**La regola del giorno**

In un giorno di contratto, **ore lavorate più giustificativi** devono fare le ore del contratto. Se una persona da 7,8 ore ha lavorato 5 ore, le altre 2,8 devono avere un giustificativo.

| Cosa trovi | Cosa vuol dire |
|---|---|
| Niente ore e niente giustificativo | Giorno vuoto: manca qualcosa |
| Meno ore del contratto | Manca un giustificativo per la differenza |
| Giustificativo intero e anche ore lavorate | Uno dei due è sbagliato |
| Part-time con ore in un giorno non suo | Sono ore in più, non ordinarie |

**Le ore lavorate nei festivi**

Chi lavora di domenica o in un festivo (il patrono, per esempio) viene pagato con una maggiorazione:

| Ore | Maggiorazione |
|---|---|
| Ordinarie in un festivo | 50% |
| Straordinarie in un festivo | 65% |

Attenzione: il foglio del mese somma **solo le ore feriali**. Le ore lavorate in un festivo restano nel foglio Presenze, in colonne a parte. Se guardi solo il foglio del mese, quelle ore non le vedi: il totale giusto è quello del foglio Presenze. Il sito le legge da lì.

**L'Anagrafica**

Chi è stato dipendente e poi è tornato come somministrato ha **due righe**. Il foglio Presenze prende la prima che trova: se è quella vecchia, la persona risulta nel gruppo sbagliato. La riga vecchia va tolta.

**Regola da ricordare:** lavoro più giustificativi uguale contratto. Quello che avanza o che manca è una domanda da fare.`,
      esercizi: [
        g("a", numeri("Una persona da 7,8 ore al giorno ha 5 ore lavorate. Quante ore di giustificativo servono per chiudere il giorno?", [["Ore di giustificativo", 2.8]], "Lavoro più giustificativi deve fare 7,8: 7,8 − 5 = 2,8 ore."),
          numeri("Una persona da 7,8 ore ha 2 ore di ROL. Quante ore lavorate ti aspetti?", [["Ore lavorate", 5.8]], "7,8 − 2 di ROL = 5,8 ore lavorate.")),
        g("b", scelta("Nel foglio Presenze una colonna ha come titolo solo due puntini. Cos'è?", ["Una colonna da ignorare", "Gli «Altri giustificativi»", "Le ore di straordinario"], 1, "È la colonna degli Altri giustificativi: il nome compare nel foglio del mese.")),
        g("c", scelta("Una persona ha lavorato 7,8 ore il giorno del patrono. Nel foglio del mese, alla voce Ordinarie di quel giorno, cosa trovi?", ["7,8", "0: il foglio del mese somma solo le feriali", "3,9"], 1, "Le ore dei festivi restano nel foglio Presenze, in colonne a parte: nel foglio del mese non compaiono."),
          scelta("Vuoi sapere quante ore sono state lavorate in tutto nel mese. Quale foglio guardi?", ["Il foglio con il nome del mese", "Il foglio Presenze", "L'Anagrafica"], 1, "Il foglio del mese non conta le ore dei festivi: il totale completo è nel foglio Presenze.")),
        g("d", scelta("Come sono pagate le ore ordinarie lavorate in un festivo?", ["Come le altre", "Con il 50% in più", "Con il 65% in più"], 1, "Ordinarie in un festivo: 50%. Il 65% è per lo straordinario in un festivo."),
          scelta("E le ore di straordinario fatte in un festivo?", ["30% in più", "50% in più", "65% in più"], 2, "Straordinario festivo: 65%.")),
        g("e", scelta("In un giorno trovi 7,8 ore di malattia e anche 7,8 ore lavorate. Cosa fai?", ["Va bene così", "Lo segnalo: uno dei due è sbagliato", "Cancello la malattia"], 1, "Non si può essere in malattia tutto il giorno e lavorare tutto il giorno: va chiesto quale dei due vale.")),
      ],
      approfondisci: [PAGINA, VADEMECUM],
    },
    {
      slug: "le-timbrature", titolo: "Le timbrature: chi timbra e quanto", minuti: 9,
      obiettivo: "Capire chi non timbra, e quando le ore del file non corrispondono a quelle timbrate.",
      testo: `L'export delle timbrature ha una riga per ogni tocco del badge: persona, giorno, ora e **verso** (E = entrata, U = uscita). Dentro ci sono anche le station Amazon: il sito tiene solo chi è nel file presenze di GLS.

**Tre tipi di persone**

| Tipo | Cosa vuol dire |
|---|---|
| **Non timbra mai** | Ha ore nel file tutto il mese, ma nemmeno una timbratura |
| **Non timbra in certi giorni** | Di solito timbra, ma in alcuni giorni lavorati manca |
| **Timbra sempre** | Ogni giorno lavorato ha entrata e uscita |

Chi non timbra mai è un problema da risolvere una volta: non ha il badge, o non sa che deve usarlo. Chi salta dei giorni va guardato giorno per giorno.

**Le timbrature sporche**

Il lettore registra cose che non sono vere entrate o uscite. Il sito le sistema prima di contare:

| Cosa trovi | Come si legge |
|---|---|
| Entrata e uscita nello **stesso minuto** | Un tocco solo: il lettore le ha scritte tutte e due |
| Due entrate o due uscite di fila | La prima entrata, l'ultima uscita |
| Un'uscita e subito dopo un'entrata, a inizio giornata | Tasto sbagliato: l'uscita non conta |
| Una sola timbratura in tutto il giorno | Manca l'altra: le ore non si possono calcolare |

**Ore timbrate e ore del file**

Le ore timbrate sono il tempo **tra entrata e uscita**, pausa compresa. Chi lavora 7,8 ore con un'ora di pausa resta timbrato 8,8 ore. Per questo è normale che le ore timbrate siano **un po' più** di quelle del file.

| Cosa trovi | Cosa vuol dire |
|---|---|
| Timbrate poco più del file | Normale: è la pausa |
| **File più del timbrato** | Sono state scritte ore che la persona non ha passato al lavoro |
| **Timbrato molto più del file** (oltre la pausa e mezz'ora) | Straordinario non scritto, o uscita timbrata tardi |
| Timbrature in un giorno senza ore | Ha timbrato, ma nel file c'è un giustificativo o niente |

**Il caso tipico**

Un part-time da 4 ore che resta timbrato sette ore e mezza quasi tutti i giorni. O sta lavorando molte più ore di quelle scritte, o il contratto nel file è sbagliato. In tutti e due i casi è una domanda per la sede.

**Regola da ricordare:** le ore del file possono essere meno di quelle timbrate. Mai di più.`,
      esercizi: [
        g("a", numeri("Una persona timbra l'entrata alle 08:30 e l'uscita alle 17:00, senza timbrare la pausa. Quante ore risultano timbrate?", [["Ore timbrate", 8.5]], "Dalle 08:30 alle 17:00 sono 8 ore e mezza: la pausa è compresa."),
          numeri("Entrata alle 09:00, uscita alle 17:48. Quante ore risultano timbrate?", [["Ore timbrate", 8.8]], "Dalle 09:00 alle 17:48 sono 8 ore e 48 minuti: 8,8.")),
        g("b", scelta("Nel file ci sono 7,8 ore; le timbrature dicono 8,5 ore tra entrata e uscita. È un problema?", ["Sì, mancano ore nel file", "No: la differenza è la pausa", "Sì, la persona ha timbrato male"], 1, "Le ore timbrate comprendono la pausa: è normale che siano un po' più di quelle del file."),
          scelta("Nel file ci sono 7,8 ore; tra entrata e uscita ce ne sono 5,5. È un problema?", ["No, è la pausa", "Sì: nel file ci sono più ore di quelle passate al lavoro", "No, basta arrotondare"], 1, "Le ore del file non possono superare il tempo timbrato: qui ne sono state scritte 2,3 in più.")),
        g("c", scelta("Trovi un'entrata alle 09:15 e un'uscita alle 09:15, poi un'entrata alle 17:13 e un'uscita alle 17:13. Come lo leggi?", ["Ha lavorato zero ore", "Due tocchi: è entrato alle 09:15 ed è uscito alle 17:13", "Sono quattro errori: si ignora il giorno"], 1, "Entrata e uscita nello stesso minuto sono un tocco solo: il primo vale come entrata, il secondo come uscita.")),
        g("d", scelta("Una persona ha ore nel file per 18 giorni e nessuna timbratura in tutto il mese. Come la segnali?", ["Una riga per ogni giorno", "Una riga sola: non timbra mai", "Non la segnalo"], 1, "Chi non timbra mai ha un problema solo, da risolvere una volta: basta una riga.")),
        g("e", scelta("Un part-time da 4 ore resta timbrato circa 7,5 ore quasi tutti i giorni. Cosa fai?", ["Niente, è la pausa", "Chiedo alla sede: o lavora più ore di quelle scritte, o il contratto nel file è sbagliato", "Correggo io le ore nel file"], 1, "Tre ore e mezza non sono una pausa: va chiesto alla sede quale dei due dati è sbagliato.")),
      ],
      approfondisci: [PAGINA, VADEMECUM],
    },
    {
      slug: "il-log-giornaliero", titolo: "Il log giornaliero: chi è uscito in giro", minuti: 9,
      obiettivo: "Usare il log per trovare chi ha lavorato senza ore, e chi ha ore senza aver lavorato.",
      testo: `Il log giornaliero è il registro dei giri: una riga per ogni autista uscito, ogni giorno. Dice il codice dell'autista, il nome, la targa, gli orari e la **durata del giro**. È il file che più somiglia ai CSV di Amazon: racconta chi ha lavorato davvero.

**Cosa si confronta**

| Nel log | Nel file presenze | Cosa vuol dire |
|---|---|---|
| In giro | Ore lavorate | A posto |
| **In giro** | **Zero ore**, magari con un giustificativo | Ha lavorato ma è stato scritto altro: errore |
| Non c'è | **Ore lavorate** | Ha lavorato senza uscire, o le ore non sono sue |
| In giro 6 ore | 7,8 ore | Nel file più ore di quanto è durato il giro |
| In giro 11 ore | 7,8 ore | Straordinario non scritto |

**Ore senza giro non è sempre un errore**

Ci sono motivi normali per avere ore senza comparire nel log:

- i **primi giorni** di un nuovo assunto, quando va in affiancamento con un collega;
- chi fa **coordinamento** o lavora in magazzino e non esce con il furgone;
- un giorno in cui il log è stato compilato a metà.

Per questo il sito segnala le ore senza giro solo per chi nel log compare almeno una volta: chi non esce mai non viene segnalato ogni giorno.

**Il problema dei nomi**

Il log **non ha il codice fiscale**. L'autista è scritto a mano, e la stessa persona può comparire in modi diversi: cognome e nome invertiti, una doppia in più, il secondo nome sbagliato, il nome tagliato.

Il sito riconosce queste varianti. Quando due persone hanno quasi lo stesso nome, guarda **in quali giorni hanno lavorato** per capire chi è chi. Se non è sicuro, **non indovina**: mette l'autista in un elenco a parte, «Driver del log non riconosciuto», e quello lo guardi tu.

**Un autista che non è nel file presenze**

Se nel log c'è un autista che nel file presenze non esiste, le possibilità sono due:

| Possibilità | Cosa fare |
|---|---|
| Il nome è scritto troppo diverso | Capire chi è e far correggere il log |
| Ha lavorato per GLS ma le sue ore sono altrove | Cercarlo nei tracking di Amazon: può essere contato su una station |

Il secondo caso è serio: le ore di una persona finiscono sul conto sbagliato.

**Regola da ricordare:** il log dice chi è uscito. Chi è uscito deve avere ore, e chi ha un giustificativo non può essere uscito.`,
      esercizi: [
        g("a", scelta("Nel log un autista è in giro dalle 08:30 alle 13:15. Nel file presenze quel giorno ha 0 ore e un giustificativo. Cosa vuol dire?", ["Tutto a posto", "Ha lavorato, ma nel file è stato scritto altro: è un errore", "Il log è sbagliato di sicuro"], 1, "Chi è uscito in giro ha lavorato: un giustificativo per tutto il giorno non può essere vero.")),
        g("b", scelta("Un nuovo assunto ha ore nel file nei primi due giorni, ma nel log non c'è. Qual è la spiegazione più probabile?", ["Ha rubato le ore", "Era in affiancamento con un collega", "Il file presenze è sbagliato"], 1, "I primi giorni un nuovo assunto esce insieme a un collega: nel log compare solo il collega."),
          scelta("Una persona che fa coordinamento ha ore tutti i giorni ma nel log compare una volta sola. È per forza un errore?", ["Sì, sempre", "No: può lavorare senza uscire con il furgone", "Sì, se è un dipendente"], 1, "Il log registra i giri: chi coordina o sta in magazzino lavora senza comparire.")),
        g("c", scelta("Perché il log è più difficile da incrociare degli altri file?", ["Perché è in PDF", "Perché non ha il codice fiscale e i nomi sono scritti a mano", "Perché ha troppe righe"], 1, "Senza codice fiscale l'autista si riconosce solo dal nome, che può essere scritto in modi diversi.")),
        g("d", scelta("Due persone hanno quasi lo stesso nome e il sito non capisce di chi è un giro. Cosa fa?", ["Lo assegna alla prima in elenco", "Lo mette tra gli autisti non riconosciuti, da guardare a mano", "Lo cancella"], 1, "Il sito non indovina: se non è sicuro, lo dice e lascia decidere a te."),
          scelta("Come fa il sito a distinguere due omonimi nel log?", ["Dalla targa", "Dai giorni in cui hanno lavorato nel file presenze", "Dall'ordine delle righe"], 1, "Tra due nomi quasi uguali vince chi ha lavorato negli stessi giorni del giro.")),
        g("e", scelta("Nel log c'è un autista con 10 giri che nel file presenze di GLS non esiste. Dove lo cerchi?", ["Da nessuna parte", "Nei tracking di Amazon: le sue ore possono essere contate su una station", "Nello Zucchetti del mese prima"], 1, "Se ha lavorato per GLS ma non è nelle presenze GLS, le sue ore possono essere finite su una station Amazon.")),
      ],
      approfondisci: [PAGINA, VADEMECUM],
    },
    {
      slug: "la-verifica-nel-sito", titolo: "La verifica nel sito, dall'inizio alla fine", minuti: 8,
      obiettivo: "Fare il controllo del mese nella pagina GLS → Presenze GLS e sapere cosa chiedere.",
      testo: `Tutto quello che hai visto nelle lezioni prima il sito lo fa da solo, in una pagina: **GLS → Presenze GLS**.

**I passi**

| Passo | Cosa fai |
|---|---|
| 1 | Apri la pagina: se puoi vederli, gli ultimi file già caricati si aprono da soli. Se no, li trascini tu. Il sito li riconosce dal contenuto: non conta il nome |
| 2 | Leggi la risposta in testa: se le presenze tornano, quante righe ci sono da guardare e che cosa non è stato controllato |
| 3 | In fondo alla pagina guardi i quattro riquadri: per ogni file dicono «caricato» o «manca», e lì trascini quello che manca |
| 4 | Apri le voci una per una, area per area |
| 5 | Scarichi l'elenco in CSV, se ti serve mandarlo |

Basta il file presenze per cominciare. Ogni altro file che aggiungi accende i suoi controlli.

**Le quattro aree**

| Area | Serve il file | Cosa trovi |
|---|---|---|
| Presenze e orario di contratto | Zucchetti | Giorni vuoti, ore mancanti, part-time fuori giorno |
| Zucchetti | Zucchetti | Chi manca da una parte o dall'altra, part-time diverso |
| Log giornaliero | Log | In giro senza ore, ore senza giro, durata del giro |
| Badgebox (timbrature) | Timbrature | Chi non timbra, ore sopra o sotto il timbrato |

Dopo le aree c'è una tabella con tutte le persone: ore del file, ore timbrate, giorni senza timbratura. Sotto, **chi timbra sul mese intero**, con l'Excel da mandare al referente di sede.

**Da dove cominciare**

Non tutte le righe pesano uguale. In ordine:

1. **In giro nel log, senza ore**: qualcuno ha lavorato e non è pagato, o ha un giustificativo falso.
2. **Driver del log non riconosciuto**: può essere una persona le cui ore sono sul conto sbagliato.
3. **Giorno di contratto vuoto** e **ore sotto il contratto**: manca un giustificativo.
4. **Ore nel file più di quelle timbrate o del giro**: ore scritte in più.
5. **Chi non timbra mai**: si risolve una volta, non ogni mese.

Quando la stessa persona compare in due aree per lo stesso giorno, la cosa è quasi certa: due file dicono lo stesso.

**Cosa non fare**

- **Non correggere tu** il file presenze. Chiedi alla sede, che conosce il motivo.
- **Non mandare i file in chat.** Hanno nomi, codici fiscali e ore: il controllo si fa nel tuo browser, e nell'archivio del sito i file li vedono solo chi li ha caricati, il titolare e chi sceglie lui, per 90 giorni.
- **Non fidarti del verde.** Zero righe in un'area spenta vuol dire solo che manca il file.

**Ogni mese, lo stesso giro**

Zucchetti compilato, quattro file caricati, righe guardate, domande alla sede, file presenze corretto, verifica rifatta. Quando le righe importanti sono sparite, il mese è chiuso.

**Regola da ricordare:** il sito trova le righe. Il motivo lo sa la sede, e la domanda la fai tu.`,
      esercizi: [
        g("a", scelta("Carichi solo il file presenze. L'area «Badgebox (timbrature)» dice «Carica il file per fare questo controllo». Vuol dire che le timbrature sono a posto?", ["Sì", "No: quel controllo non è stato fatto", "Sì, se il mese è chiuso"], 1, "Un'area spenta non ha controllato niente: serve il file delle timbrature.")),
        g("b", scelta("Quale di queste righe guardi per prima?", ["Chi non timbra mai", "In giro nel log, senza ore nel file presenze", "Riposo da controllare"], 1, "Chi è uscito in giro senza ore ha lavorato e non è pagato, o ha un giustificativo falso: è la più urgente."),
          scelta("Una persona compare sia tra «in giro senza ore» sia tra «timbrature senza ore», lo stesso giorno. Come lo leggi?", ["Sono due errori diversi", "È quasi certo che ha lavorato: due file dicono lo stesso", "È un doppione da ignorare"], 1, "Quando log e timbrature concordano, il file presenze è quasi sicuramente quello sbagliato.")),
        g("c", scelta("Hai trovato un giorno di contratto vuoto. Cosa fai?", ["Scrivo io le ferie nel file", "Chiedo alla sede il giustificativo", "Lo ignoro"], 1, "Il file presenze non si corregge da soli: il motivo lo conosce la sede.")),
        g("d", scelta("Come fa il sito a capire quale dei quattro file hai trascinato?", ["Dal nome del file", "Dal contenuto: fogli e intestazioni", "Dall'ordine in cui li trascini"], 1, "Il sito guarda dentro: puoi trascinarli tutti insieme, con qualsiasi nome.")),
        g("e", scelta("Dove finiscono i file che trascini nella pagina?", ["Li vede chiunque entra nel sito", "Su questo PC e, per 90 giorni, nell'archivio del sito, dove li vedono solo in pochi", "Vengono mandati alla sede"], 1, "I file hanno dati personali: nell'archivio del sito li vedono solo chi li ha caricati, il titolare e chi sceglie lui."),
          scelta("Un collega ti chiede di mandargli in chat il file presenze per dargli un'occhiata. Cosa fai?", ["Glielo mando", "Non lo giro: ha nomi, codici fiscali e ore", "Lo carico sul sito per lui"], 1, "Sono dati personali: il file non si manda in chat.")),
      ],
      approfondisci: [PAGINA, VADEMECUM],
    },
  ],
};
