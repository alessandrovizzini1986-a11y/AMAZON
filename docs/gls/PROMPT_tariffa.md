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
- **Solo il titolare**: `SOLO_SUPER`, `requireSuperAdmin()` nella pagina, in ogni azione e nello scarico. Nessun altro ruolo la vede
  nel menu, nella ricerca o nell'assistente.
- **Nel codice niente cifre**: prezzi, costi, margini e penali stanno solo nel database (`TariffaNota`, `TariffaFile`). Nel repo ci
  sono struttura, regole e questo prompt. Nemmeno nei test: esempi inventati.
- **Niente si cancella**: un file nuovo con lo stesso nome prende il posto del vecchio, che resta scaricabile; un file tolto o un
  appunto corretto restano nel database. Lo stesso identico file non si ricarica.
- **Lo Stato parco non entra**: ha i PIN delle carte carburante. Si riconosce dal contenuto, non dal nome, anche dentro uno zip.
- Un file arriva a pezzi, compresso; il sito lo ricompone e controlla l'impronta. Lo scarico esce a pezzi: un file grande
  supererebbe il limite di una risposta.
- Il sito non legge questi file e non fa conti: è un archivio con le spiegazioni. Nessun altro numero del sito cambia.
- Ogni caricamento, scarico, correzione lascia una riga nel registro (nome del file, mai le cifre degli appunti).
- Testi secondo `docs/ux-guida/CARTA_TESTI.md`; si usa anche da telefono (390 punti).

## Prove
Regole pure con i test; giro completo in locale (carica, versione nuova, scarico identico byte per byte, Stato parco rifiutato, appunto
corretto); un altro utente non vede la voce, non apre la pagina e non scarica.
