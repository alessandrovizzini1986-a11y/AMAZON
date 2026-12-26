---
title: "Verifica presenze GLS"
order: 19
category: "GLS"
updated: "2026-12-26"
---

Per GLS (Castel Maggiore) non ci sono i CSV di Amazon. Il controllo si fa incrociando **quattro file** nella pagina [GLS → Presenze GLS](/presenze/gls): il file presenze è quello che diventa busta paga, gli altri tre servono a capire se dice il vero.

Il controllo si fa **nel tuo browser**. I file che trascini restano su questo PC e, per 90 giorni, nell'archivio del sito, dove li vedono chi li ha caricati, il titolare e chi sceglie lui: per loro la pagina apre da sola gli ultimi, da chiunque siano stati caricati. Il file presenze vale anche se è stato trascinato in Costo del personale GLS o nella Stima di metà mese. I file non vanno mandati in chat né salvati altrove: hanno nomi, codici fiscali e ore.

## I quattro file

| File | Cosa dice | Chi lo prepara |
|---|---|---|
| **Zucchetti** (foglio ORARI) | L'orario standard dei dipendenti, giorno per giorno | Noi, a inizio mese |
| **File presenze** | Ore lavorate e giustificativi, per persona e giorno | La sede di Castel Maggiore |
| **Log giornaliero** | Chi è uscito in giro, con quale mezzo, per quanto | La sede |
| **Badgebox (timbrature)** | Entrate e uscite dei badge | Il lettore dei badge |

Il sito riconosce i file dal contenuto: si possono trascinare tutti insieme, con qualsiasi nome. Basta il file presenze per cominciare; ogni file in più accende i suoi controlli. Un'area senza file **non ha controllato niente**: zero righe lì non vuol dire "tutto a posto".

Il **log giornaliero** va caricato anche in GLS → Carica i file GLS: le pagine «Com'è andata GLS» e «Giornata tipo» lo leggono da lì, non da questa pagina.

## Lo Zucchetti: ore standard

Nello Zucchetti di GLS si scrive il **contratto**, non quello che è successo. Si compila nel sito, in [Compila lo Zucchetti di GLS](/presenze/gls/zucchetti): dai il file vuoto del mese e quello compilato del mese prima (se qualcuno li ha già caricati si aprono da soli), e scarichi quello pronto. Le regole che il sito segue sono queste. Per ogni dipendente cinque righe: E1, U1, E2, U2 e TOTALE (formula, non si tocca).

- **Tempo pieno:** lunedì–venerdì 08:00–12:00 e 13:00–16:48, cioè 7,8 ore al giorno e 39 a settimana.
- **Part-time:** i giorni di contratto **si copiano dallo Zucchetti del mese prima**. Non si calcolano dalla percentuale: due persone con la stessa percentuale possono avere giorni diversi (verticale = alcuni giorni interi; orizzontale = tutti i giorni, meno ore).
- **Nuovo part-time:** i giorni vanno chiesti, non si possono ricavare da nessun file.
- **Festivi in settimana** (compreso il patrono, 30 novembre): si compilano come un giorno normale.

## Il file presenze

Tre fogli contano: **Presenze** (una riga per persona e giorno: è qui che si scrive), il foglio con il **nome del mese** (riepilogo, si calcola da solo) e **Anagrafica**.

- **Regola del giorno:** in un giorno di contratto, ore lavorate più giustificativi devono fare le ore del contratto.
- **Colonna con i due puntini:** sono gli «Altri giustificativi»; il nome compare nel foglio del mese.
- **Ore nei festivi:** il foglio del mese somma **solo le ore feriali**. Le ore lavorate di domenica o in un festivo restano nel foglio Presenze, in colonne a parte. Il sito le legge da lì e le aggiunge.
- **Maggiorazioni dei festivi (patrono compreso):** ore ordinarie **50%**, straordinario festivo **65%**.
- **Anagrafica con due righe per la stessa persona** (ex dipendente tornato come somministrato): il foglio Presenze prende la prima. La riga vecchia va tolta, altrimenti la persona risulta nel gruppo sbagliato.

## Cosa controlla il sito

| Area | File che serve | Cosa segnala |
|---|---|---|
| **Presenze e orario di contratto** | Zucchetti | Giorno di contratto vuoto · ore sotto o sopra il contratto · part-time con ore in un giorno non suo · orario diverso · riposo da controllare |
| **Zucchetti** | Zucchetti | Dipendente che manca nello Zucchetti o nel file presenze · percentuale part-time diversa |
| **Log giornaliero** | Log | In giro senza ore · ore senza giro · ore nel file sopra o sotto la durata del giro · autista non riconosciuto |
| **Badgebox (timbrature)** | Badgebox | Chi non timbra mai · giorni lavorati senza timbratura · timbrature senza ore · una sola timbratura · ore sopra o sotto il timbrato |

Dopo i controlli c'è la tabella di tutte le persone (ore del file, ore timbrate, giorni senza timbratura). L'elenco delle righe si scarica dal riquadro in testa.

Subito sotto c'è **chi timbra, sul mese intero**: chi non timbra mai, i giorni senza timbratura, chi ha più di 8 ore di scarto nel mese, le timbrature dispari e chi timbra nel gruppo GLS senza essere nel file presenze. Il pulsante scarica la tabella Excel da mandare al referente di sede. Qui le ore timbrate sono quelle scritte dall'app nel foglio «Quantità verticali», non il tempo tra entrata e uscita: i due numeri non sono uguali.

### Come vengono lette le timbrature

- Entrata e uscita nello **stesso minuto** contano come un tocco solo.
- Più entrate o più uscite di fila: vale la prima entrata e l'ultima uscita.
- Un'uscita seguita subito da un'entrata, a inizio giornata, è un tasto sbagliato.
- Le ore timbrate sono il tempo **tra entrata e uscita, pausa compresa**: è normale che siano un po' più di quelle del file (fino a un'ora di pausa più un quarto d'ora). Le ore del file non devono mai essere **più** di quelle timbrate.

### Come viene letto il log

Il log non ha il codice fiscale: l'autista si riconosce dal nome, anche se scritto invertito, con una doppia in più o tagliato. Tra due nomi quasi uguali il sito guarda **in quali giorni hanno lavorato**; se non è sicuro non indovina e mette l'autista tra i «non riconosciuti».

Le ore senza giro vengono segnalate solo per chi nel log compare almeno una volta: chi fa coordinamento o magazzino non esce mai e non è un errore. Anche i primi giorni di un nuovo assunto (affiancamento) sono normali.

## Da dove cominciare

1. **In giro nel log, senza ore**: ha lavorato e non è pagato, o ha un giustificativo che non può essere vero.
2. **Driver del log non riconosciuto**: può essere una persona che lavora per GLS con le ore contate su una station Amazon. Va cercata nei tracking Amazon.
3. **Giorno di contratto vuoto** e **ore sotto il contratto**: manca un giustificativo.
4. **Ore nel file più del timbrato o del giro**: ore scritte in più.
5. **Chi non timbra mai**: si risolve una volta (badge mancante), non ogni mese.

Quando la stessa persona compare in due aree per lo stesso giorno, la cosa è quasi certa.

## Il giro del mese

In testa a Carica i file GLS, Costo del personale GLS e Presenze GLS, e in [Da fare](/home), c'è una riga con i passi del mese appena chiuso: Zucchetti compilato, presenze verificate, mandato con tutti i giorni, costi salvati e, facoltativo, il payroll. Ognuno vede i passi delle pagine che può aprire, e il titolo della fascia nomina solo quelli (per esempio «Mandato GLS»).

| Passo | Cosa |
|---|---|
| 1 | Compilare lo Zucchetti del mese: lo fa il sito, in [Compila lo Zucchetti di GLS](/presenze/gls/zucchetti). Prende gli orari dal mese prima e si ferma a chiedere per chi è nuovo o ha un orario non regolare |
| 2 | Raccogliere file presenze, log e timbrature dello stesso mese |
| 3 | Aprire [GLS → Presenze GLS](/presenze/gls): la risposta è in testa, i file si trascinano in fondo se non si sono già aperti da soli. Poi guardare le righe, nell'ordine sopra |
| 4 | Mandare le domande alla sede: il file presenze **non si corregge da soli** |
| 5 | Ricaricare il file corretto e rifare la verifica |
| 6 | Controllare che il mandato copra tutti i giorni del mese: la fascia dice quali mancano. Si carica in [Carica i file GLS](/gls/file), con gli altri file del giorno; chi quella pagina non la apre lo carica in [Penali e mandati GLS](/costi/gls/mandati) |
| 7 | Salvare i costi e la fattura open book in [Costo del personale GLS](/costi/gls), con i passi in [Costi del personale a fine mese](/vademecum/15-costi-fine-mese). Quando arriva, il payroll si carica in [Consuntivo](/costi/consuntivo), che salva insieme Amazon e GLS; chi quella pagina non la apre lo trascina in Costo del personale GLS. Se i costi erano già salvati con la busta stimata, la fascia lo dice: si riapre Costo del personale GLS e si salvano di nuovo |

Rotte e volumi del mandato si leggono in [Penali e mandati GLS](/costi/gls/mandati).

**Che cosa ricorda il sito.** Il controllo resta nel tuo browser. Sul sito resta scritto solo che la verifica è stata fatta: il mese, fino a che giorno, quante righe c'erano da guardare, quante persone nel controllo Badgebox, quali file c'erano e quanti giorni mancavano nel log. Per lo Zucchetti: il mese e quanti orari. Mai i nomi. La verifica conta come fatta quando le presenze arrivano in fondo al mese e il log arriva fin lì. Le righe da guardare, le persone del controllo Badgebox, i giorni che nel log mancano in mezzo al mese e le malattie non ancora confrontate con i certificati non la fermano, ma restano dette. Se per quel mese il sito non sa se lo Zucchetti e la verifica sono stati fatti, la fascia scrive «Non so dirti…» e non dice mai «tutto fatto».

## Altre cose da ricordare

- **Straordinario a forfait:** coordinatori e autisti GLS con il forfait non devono avere straordinari pagati in busta. Le ore possono comparire, ma non diventare soldi.
- **Persone tra GLS e Amazon:** chi passa da una parte all'altra nel mese deve avere le ore nel tracking giusto. Se un autista del log GLS non è nelle presenze GLS, controllare i tracking delle station.
- **Omonimi:** capita che due persone abbiano nome e cognome scambiati. In questi casi fa fede il codice fiscale del file presenze.

Per imparare con esempi ed esercizi c'è il corso [Il controllo di GLS](/corsi), in sei lezioni.
