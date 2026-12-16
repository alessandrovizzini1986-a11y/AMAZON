# Export Excel con formule vive (`costruisciExcel`)

Stessa logica e stessi nomi di foglio del file fatto a mano `Incentivi_Peak_2026_PROF`, ma generato dal sito.
Esempio pronto: `esempio/Incentivi_Peak_2026_esempio.xlsx` (fatture wk41–44 reali + forecast PROF_42 come stima).

## Fogli
| Foglio | Contenuto | Si modifica? |
|---|---|---|
| Leggimi | come si legge, regole verificate | no |
| Riepilogo | per DS, settimana Amazon, **mese di calendario**, **settimana ISO** (P2 ripartito per giorno in proporzione alle rotte) | no |
| Verifica | 1) recap per DS, 2) recap per settimana, 3) dettaglio settimana × DS con esito, scadenza ricorso, rotte equivalenti | colonna "Settimanali provvisorie" |
| Pagato_Amazon | una riga per fattura "Incentivo stagionale" | sì (righe in fondo) |
| Calcolo | griglia completa settimane × DS/linea, tutti i passaggi | no |
| Rotte | formato lungo giorno × DS × linea: rotte, CR, fonte | sì (correzioni, CR = NO, righe nuove) |
| Rotte_griglia | vista giorno × DS come il vecchio foglio | no |
| Rotta_Max | massimo giornaliero per settimana | no |
| Parametri | baseline, € P1, livelli, periodi, regole con tendina | sì |
| Controlli | 10 controlli automatici a formula, stress test, tracciabilità, dati mancanti | no |

## Regole di forma (richieste da Alessandro)
- Tabelle native con stile standard (come Ctrl+T), nessun colore custom.
- Ogni tabella ha sopra titolo + "Cosa leggi" + "Come si calcola" + "Da dove arriva".
- Ogni intestazione ha una nota: cos'è il dato e da dove arriva (test `excel.test.ts`).
- Periodi come numeri AAAASS / AAAAMM: le funzioni TESTO cambiano con la lingua di Excel, i numeri no.
- Ogni formula porta il risultato calcolato dalla libreria (anteprime iPhone/Teams lo vedono già) e Excel ricalcola all'apertura.
- Funzioni Excel 2019+: MAX.PIÙ.SE / MIN.PIÙ.SE (scritte `_xlfn.MAXIFS`, `_xlfn.MINIFS`). Il resto è compatibile con Excel 2010.

## Verifica fatta (16/12/2026)
- File generato con exceljs, cache rimossa, **ricalcolato da zero con LibreOffice**: 100 righe di Calcolo su 100 identiche alla
  libreria (P1, P2, livello, rotte per salire/scendere), 0 errori di formula, i 6 controlli "atteso 0" tutti OK.
- Cambiando in Parametri l'arrotondamento in "Per difetto", il totale dell'Excel ricalcolato (579.799 €) coincide con lo scenario
  della libreria. Le formule quindi rispondono davvero ai parametri.
- Unica differenza attesa: gli esiti che dipendono dalla data (l'Excel usa OGGI(), il test una data fissa).
- **16/12/2026**: Excel desktop apriva il file come danneggiato. Causa: exceljs scrive `<tableParts>` prima di `<legacyDrawing>` (le note) nei fogli con tabelle e note, e lo schema vuole il contrario. Il sito lo riordina prima del download (`src/lib/incentivi-peak/xlsx.ts`, con test).
- **Da rifare in Excel vero** (Claude Code o Alessandro): aprire l'esempio in Excel desktop, controllare foglio Controlli tutto OK.
- **16/12/2026, foglio Dashboard** (primo foglio): file vero ricalcolato con LibreOffice. Totali uguali alla libreria (stimato a fine Peak 503.262 €, pagato 330.078 € su 66 fatture), i tre controlli nuovi (totale Dashboard = Calcolo, pagato Dashboard = Pagato_Amazon, posizioni non ripetute) danno 0, e cambiando la tendina in B9 le DS si riordinano (stimato, pagato, anagrafico). Motivi e frasi del perché uguali a quelli della pagina del sito.
