# Prompt: dashboard degli incentivi Peak (Excel e sito) e «perché» per DS

Titolare, 16/12/2026: «nel primo foglio fammi una dashboard con i controcoglioni dove si vede il totale incentivi fin ora, il totale
incentivi stimato a fine picco e stessa cosa per ogni DS; dammi la possibilità di mettere le DS in ordine anagrafico e in ordine di
incentivi dal più grande al più piccolo; e perché chi ha preso pochi incentivi li ha presi? baseline alta? poche rotte?».
Poi: «sul pagato nel sito voglio il tooltip con il numero di fatture e se ci clicco vado alle fatture, che posso filtrare per
incentivi, e se ci clicco da lì si aprono già filtrate».

## Cosa fare

### 1. Excel: foglio «Dashboard» come primo foglio (il Leggimi diventa il secondo)
- In alto, quattro numeri grandi, tutti **a formula** (il file resta vivo):
  - **Pagato finora** = somma delle fatture «Incentivo stagionale» (foglio Pagato_Amazon);
  - **Maturato finora** = calcolato sulle settimane con le rotte già in fattura (foglio Calcolo, fonte «fattura»);
  - **Stimato a fine Peak** = calcolato di tutte le settimane fino alla fine del P2 (fatture + portale + forecast), con la fascia ±10%
    di rotte dello stress test accanto (valori del sito, scritti come tali);
  - **Ancora da incassare** = stimato a fine Peak − pagato; e **da contestare** (righe «Pagato in meno» della Verifica).
- Tabella **per DS** con gli stessi numeri, più rotte al giorno, baseline, rotte in più al giorno, livello medio, € per rotta,
  una barra fatta con i caratteri (█, formula REPT: si vede in ogni Excel e su iPhone, niente grafici che exceljs non sa fare)
  e la colonna **Perché**.
- **Ordine** scelto da una tendina in alto: «Stimato a fine Peak (dal più grande)», «Pagato finora (dal più grande)»,
  «Anagrafico (A-Z)». Funziona con formule compatibili con Excel 2010 (rango con CONTA.SE + INDICE/CONFRONTA), niente
  ORDINA.PER (solo Excel 365).
- Regole di forma del kit: tabelle native, ogni tabella con titolo + cosa leggi + come si calcola + da dove arriva, nota su
  ogni intestazione, periodi come numeri, ogni formula con il risultato già calcolato dalla libreria.

### 2. Il «perché» (stessa regola nel sito e nell'Excel)
L'incentivo è P1 + P2. Il P1 dipende solo dalle rotte (12 € next day, 7 € same day nel periodo P1). Il P2 dipende da quante
rotte al giorno si fanno **sopra la baseline** (le soglie dei livelli sono in rotte in più al giorno, uguali per tutte le DS).
Quindi una DS prende poco per una di due ragioni, che vanno separate:
- **baseline alta**: le rotte superano di poco la baseline (rapporto rotte medie ÷ baseline basso rispetto alle altre DS);
- **poche rotte**: la DS è piccola (rotte medie al giorno basse rispetto alle altre DS), anche se il rapporto è normale.

Regola (linea next day, quella che pesa di più; DS con baseline):
1. senza baseline → «Solo P1» (DVN5, DVN6: non hanno P2; DLZ3: baseline 0 sul same day);
2. incentivo stimato sopra la mediana delle DS → «Sopra la mediana», con rotte in più al giorno e livello medio;
3. sotto la mediana → motivo principale = il più lontano dalla mediana tra
   rapporto (rotte ÷ baseline) e dimensione (rotte al giorno), ognuno diviso per la sua mediana:
   - «Baseline alta: le rotte superano la baseline del X% (DS mediana Y%)»;
   - «Poche rotte: X al giorno contro Y della DS mediana».
Mediane solo sulle DS con baseline next day. Numeri dal P2 (giorni lavorati del periodo P2).

### 3. Sito
- Pagina Incentivi Peak, «Incentivo per DS»: ordine scelto (stessi tre ordini), colonna **Perché** (stessa funzione pura).
- **Pagato**: al passaggio del mouse le fatture che lo compongono (numero e importo); il clic apre Fatture → Registro già filtrato
  sulle fatture incentivo di quella DS.
- Registro fatture: filtro **«Solo fatture incentivo»** (fatture con una riga «Incentivo stagionale»), da usare anche a mano.
- Tabella della verifica: i numeri di fattura aprono la fattura.

## Prove
- Test della regola del «perché» con dati inventati (baseline alta, poche rotte, sopra la mediana, solo P1).
- Excel con i dati veri ricalcolato con LibreOffice: Dashboard senza errori, totali uguali a Calcolo e Pagato_Amazon, ordine che
  cambia con la tendina; controllo nel foglio Controlli «Totale Dashboard = totale Calcolo».
- Struttura del file ancora giusta per Excel desktop (note prima delle tabelle).
