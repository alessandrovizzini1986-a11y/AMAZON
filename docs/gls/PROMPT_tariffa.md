# Pagina «Tariffa» di GLS (titolare 29/12/2026)

## Cosa ha chiesto
«Tutti questi file e ragionamenti mettimeli in una pagina nel menu GLS che chiamiamo Tariffa e che posso vedere solo io, dove
posso caricare e scaricare i file utilizzati.»

## A che domanda risponde
«A che punto siamo con la tariffa GLS del 2027, perché quei numeri, e dove sono i file?» Oggi la risposta sta in una chat: chi la
riapre tra un mese deve ritrovare i numeri, il ragionamento e l'ultima versione di ogni file, senza cercare.

## Come deve essere
1. **In testa** la risposta: i numeri che contano e una frase (il primo appunto).
2. **I file**, subito dopo: quelli da usare adesso, divisi in «Quello che consegniamo», «Da dove vengono i numeri» e «Documenti».
   Per ognuno: a cosa serve, quando è arrivato, quanto pesa, «Scarica». Le versioni di prima restano, chiuse.
3. **I ragionamenti**, uno per sezione da aprire: la riga chiusa dice già la conclusione. Si correggono e se ne aggiungono.
4. **Caricare**: si trascina il file, si sceglie che cos'è, si conferma. Lo stesso nome = versione nuova.

## Regole
- **Solo il titolare** (tranne la proposta finale, in fondo): `SOLO_SUPER`, `requireSuperAdmin()` nella pagina, in ogni azione e nello scarico. Nessun altro ruolo la vede
  nel menu, nella ricerca o nell'assistente.
- **Nel codice niente cifre**: prezzi, costi, margini e penali stanno solo nel database (`TariffaNota`, `TariffaFile`). Nel repo ci
  sono struttura, regole e questo prompt. Nemmeno nei test: esempi inventati.
- **Niente si cancella**: un file nuovo con lo stesso nome prende il posto del vecchio, che resta scaricabile; un file tolto o un
  appunto corretto restano nel database. Lo stesso identico file non si ricarica.
- **Lo Stato parco non entra**: ha i PIN delle carte carburante. Si riconosce dal contenuto, non dal nome, anche dentro uno zip.
- Un file arriva a pezzi, compresso; il sito lo ricompone e controlla l'impronta. Lo scarico esce a pezzi: un file grande
  supererebbe il limite di una risposta.
- I file si conservano com'erano. Dal 30/12/2026 dell'Excel dell'offerta si leggono anche i numeri (seconda parte, sotto).
- Ogni caricamento, scarico, correzione lascia una riga nel registro (nome del file, mai le cifre degli appunti).
- Testi secondo `docs/ux-guida/CARTA_TESTI.md`; si usa anche da telefono (390 punti).

## Prove
Regole pure con i test; giro completo in locale (carica, versione nuova, scarico identico byte per byte, Stato parco rifiutato, appunto
corretto); un altro utente non vede la voce, non apre la pagina e non scarica.

## Seconda parte: la pagina diventa un cruscotto (titolare 30/12/2026)
«Io mi aspetto lì la dashboard dove posso vedere ciò che è stato fatto in Excel con tutte le spiegazioni, e con un controllo live della
produttività sull'affidato, consegnato, ritiri fatti, ritiri affidati e divisione per tipologia di mezzo, in un iter poka-yoke che mi
faccia caricare sempre i file giusti per avere tutto sotto controllo.»

Quattro schede, una domanda ciascuna:
1. **Come va**: siamo produttivi quanto dice la tariffa? Affidato, consegnato, ritiri e rotte di un mese, una settimana o un giorno, mezzo
   per mezzo; e se quel mese starebbe in piedi con il prezzo nuovo. Nessun conto nuovo: gli stessi totali di «Com'è andata GLS».
2. **L'offerta spiegata**: prezzo, pareggio, confronto, quanto paga GLS oggi, piano, rischi e contratto, con le spiegazioni scritte nel
   file. I valori si leggono dall'Excel, non si rifanno. Due barre muovono spedizioni e prezzo con il conto del foglio BREAK EVEN.
3. **Carica i file**: i passi in ordine di importanza; il primo che manca è in evidenza, con il nome del file già scritto.
4. **File e appunti**: l'archivio di prima.

Il poka-yoke: un file si riconosce da quello che ha dentro; nella zona sbagliata si ferma e il sito dice dove va; un'offerta che non si
legge si conserva, ma la pagina resta sui numeri di prima e lo dice; un valore vuoto non diventa mai zero.

**Simulatore delle persone** (stesso giorno): fissi, part-time e MOG in più o in meno, per tutto l'anno o un mese solo, 2027 o 2028. Risponde
«bastano?» e «quanto costano rispetto al piano?». «Metti i MOG che bastano» calcola il minimo mese per mese. Una prova
si salva con un nome, si riapre, si toglie e si confronta con il piano e con le altre.

## Terza parte: la proposta finale (titolare 30/12/2026)
Una pagina sola, `/gls/tariffa/proposta`, per il titolare e per chi lui mette in elenco. In testa due domande: che prezzo proponiamo, ci resta
qualcosa. Il resto si apre: aumenti, costo di una rotta, persone e mezzi, il 2026, le tre ipotesi, le condizioni, le prove. I valori si leggono
dall'Excel; l'Excel si scarica da lì. Gli altri file e gli appunti della trattativa restano del solo titolare.
