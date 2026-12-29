---
title: "Fatture Amazon: compilazione di fatt_2026"
order: 6
category: "Amazon"
updated: "2026-12-24"
---

Ogni riga della sezione **"Dettagli fattura"** del PDF diventa una riga del foglio `fatt_2026`. Non si usa mai il "Riepilogo" in testa alla fattura: è aggregato per descrizione, non per giorno.

**Dal sito, in 3 passi ([/fatture-amazon/importa](/fatture-amazon/importa))**

1. Le fatture nuove le scarica il **giro del portale** di ogni giorno ([Rotte fatte](/portale-amazon), preferito «FleetDSP – Giro portale»): legge i PDF, salva le righe e le mette nel riquadro **«Già nel sito, da copiare nel tuo Excel»** sotto la zona dei PDF, con **Scarica in Excel** e **Copia le righe** (poi passa al punto 3). Le fatture in revisione da Amazon non si importano finché non sono definitive. Trascina i PDF a mano solo per una fattura che il giro non ha preso (o rivista da Amazon con lo stesso numero): in alto leggi «Ultima fattura nel sito».
2. Trascina tutti i PDF (o lo zip) nella pagina. Ogni file ha uno stato: **nuova**, **già presente** (esportata il … / presente in fatt_2026), **doppione nel caricamento**, **errore** (es. PDF non Amazon). Controlla la colonna **Differenza** (importo PDF − somma righe): tra −3 e +3 € è normale, oltre compare "da guardare". Guarda le descrizioni marcate **nuova**: vanno aggiunte al foglio MACROAREA.
3. Premi **Scarica in Excel** (foglio `righe` con le 16 colonne di fatt_2026) oppure **Copia le righe** e incolla in fondo a `fatt_2026` dalla colonna DS. Le fatture entrano nel sito in quel momento, non quando trascini i PDF: finché non scarichi o copi, la pagina scrive «non ancora salvate» e te lo ricorda se esci. Da quel momento risultano "esportate": ricaricandole il sito le segna "già presente", così non si inseriscono due volte. Le fatture esportate ma non ancora viste in fatt_2026 sono elencate nel [registro](/fatture-amazon/registro) finché il titolare non riallinea il file.
4. **Non devi più ricaricare il tuo file sul sito.** Le righe importate restano nel registro. Quando ti serve il file aggiornato, in [Fatture → Stato](/fatture-amazon) premi **Scarica il 2026 in Excel**: è un Excel con tutte le fatture dell'anno e tutte le righe nelle 16 colonne di `fatt_2026`, più l'elenco delle fatture e, in un foglio a parte, le righe di servizi dell'anno prima fatturati quest'anno (quelle vanno nel file dell'anno del servizio). La scheda **Controllo con il tuo file** resta, ma è facoltativa: serve solo se vuoi verificare che nel tuo Excel ci siano tutti i numeri.

**L'aumento di Amazon da gennaio 2027.** Amazon ha scritto che dal 1° gennaio 2027 la rotta completa Standard Parcel vale **284,47 €**. Il prezzo nuovo si vede in fattura dalla settimana 3 (dal 17 gennaio); l'arretrato delle settimane 1 e 2 arriva con la fattura della settimana 6 (7–13 febbraio). Il sito lo controlla da solo a ogni fattura, station per station, in [Tariffe delle rotte](/fatture-amazon/tariffe#aumento): se manca qualcosa dice quanto e prepara il testo da mandare ad Amazon.

**I due formati di fattura**

| Formato | Come lo riconosci | Periodo | Cosa si inserisce | Attenzione |
|---|---|---|---|---|
| Settimanale servizi | Intestazione "Fattura", sezioni Riepilogo + Dettagli fattura | Domenica-sabato (es. 06/09/2026 a 12/09/2026) | Una riga per ogni riga di "Dettagli fattura": stessa data + stessa descrizione + stesso prezzo = una riga | Date in formato GG/MM/AAAA. Le descrizioni vanno a capo nel PDF: ricomponile su una riga sola |
| Mensile incentivi | Intestazione "Fattura per conto del fornitore", "Appendice incentivo" | Mese intero o settimana (es. 04/01/2026 a 04/30/2026) | Una riga per ogni riga dell'appendice (Incentivi - Parcheggio, Incentivi - Pedaggi, Incentivi settimanali - DEI) | **Date in formato MM/GG/AAAA** (americano): 04/05/2026 è il 5 aprile, non il 4 maggio |

| Scheda | |
|---|---|
| Trigger | Nuovo PDF nella cartella `2026/<STATION>/` (settimanali: ogni lunedì per la settimana precedente; incentivi: entro il 5 del mese) |
| Input | PDF fattura, foglio `MACROAREA` (descrizione → MACROAREA e MICROAREA) |
| Passi | 1. Apri il PDF, leggi numero fattura (`INV-IT3JDBF-00xxxxx`), station (indirizzo di consegna) e importo totale. 2. Vai in fondo a `fatt_2026`, inserisci le righe dei "Dettagli fattura" in ordine di data. 3. Compila le colonne di mapping con le formule (sotto). 4. Verifica la quadratura. 5. Rinomina il PDF: settimanale `DS_WK<settimana>_<numero fattura>.pdf` (es. `DER1_WK37_INV-IT3JDBF-0002484.pdf`), mensile `DS_<MESE>_<numero fattura>.pdf` (es. `DER1_APR_INV-IT3JDBF-0002151.pdf`). |
| Output | Righe in `fatt_2026` con Numero fattura compilato su ogni riga |
| Check finale | Somma `Totale (€)` delle righe inserite = "Importo dovuto" del PDF (tolleranza 0,02 €). Somma `AVERE` = Sub-totale. Nessuna cella vuota in Numero e MACROAREA. |

![Anteprima: AGGREGATO, foglio fatt_2026](img/fatt_2026.png)

![Anteprima: foglio MACROAREA, il mapping descrizione → MACROAREA / MICROAREA](img/macroarea_mapping.png)

**Colonne di `fatt_2026`**

| Colonna | Formato | Da dove / regola |
|---|---|---|
| DS | testo | Station dall'"Indirizzo di consegna" del PDF (DER1, DLO2...) |
| Data | data | Colonna Data della riga di dettaglio (per le fatture incentivi: data dell'appendice, convertita da MM/GG) |
| Descrizione | testo | Copia esatta, su una riga sola, senza punto finale (es. `Standard Parcel - Block of 7 Hours 48 Minutes`) |
| Quantità | numero | Dal PDF |
| Prezzo (€) | numero | Prezzo unitario, dal PDF |
| Tasse | testo | Sempre `VAT 22` |
| Rateo IVA | numero | Sempre `0,22` |
| Importo IVA (€) | numero | Dal PDF |
| Totale (€) | numero | Dal PDF, IVA inclusa |
| AVERE | numero | Imponibile: `=Totale-Importo IVA`. **Solo numeri**, mai nomi o testo |
| MICROAREA | formula | `=SE.ERRORE(CERCA.VERT(Descrizione;MACROAREA!A:C;3;FALSO);"")` |
| MACROAREA | formula | `=CERCA.VERT(Descrizione;MACROAREA!A:C;2;FALSO)`. Se dà #N/D, la descrizione è nuova: aggiungila al foglio `MACROAREA` con il titolare, non scriverla a mano |
| WEEK | formula | `=NUM.SETTIMANA(Data;21)` (settimana ISO) |
| MESE / ANNO | formula | `=MESE(Data)` / `=ANNO(Data)` |
| Numero | testo | Numero fattura, uguale su tutte le righe della stessa fattura (es. `INV-IT3JDBF-0002484`) |

**Esempio: fattura DER1 INV-IT3JDBF-0002484** (06-12/09/2026, importo dovuto 105.493,57 €). Le prime righe dei Dettagli fattura diventano:

| DS | Data | Descrizione | Q.tà | Prezzo | IVA | Totale | AVERE | MICROAREA | MACROAREA | WEEK | Numero |
|---|---|---|---|---|---|---|---|---|---|---|---|
| DER1 | 06/09/2026 | Nursery Route Level 1 - Block of 7 Hours 48 Minutes | 1 | 279,28 | 61,44 | 340,72 | 279,28 | STANDARD 8H | ROTTA 8,24 | 36 | INV-IT3JDBF-0002484 |
| DER1 | 06/09/2026 | DSP Bonus Coverage - weekend | 23 | 91,03 | 460,62 | 2.554,31 | 2.093,69 | | DSP Bonus Coverage weekend | 36 | INV-IT3JDBF-0002484 |
| DER1 | 06/09/2026 | FuelAllowance | 3364 | 0,21 | 151,99 | 842,94 | 690,95 | | Carburante | 36 | INV-IT3JDBF-0002484 |
| DER1 | 06/09/2026 | AMZL Late Cancel - weekend | 2 | 325,00 | 143,00 | 793,00 | 650,00 | ABORT | ROTTE ABORT WEEKEND | 36 | INV-IT3JDBF-0002484 |

Le colonne Tasse (`VAT 22`), Rateo IVA (`0,22`), MESE (9) e ANNO (2026) sono uguali su tutte le righe e sono omesse dalla tabella per leggibilità.

**Esempio: fattura incentivi DER1 INV-IT3JDBF-0002151** (importo dovuto 13.323,37 €):

| DS | Data | Descrizione | Q.tà | Prezzo | IVA | Totale | AVERE | MACROAREA | Numero |
|---|---|---|---|---|---|---|---|---|---|
| DER1 | 05/04/2026 | Incentivi - Parcheggio | 1 | 5.026,05 | 1.105,73 | 6.131,78 | 5.026,05 | PARCHEGGI | INV-IT3JDBF-0002151 |
| DER1 | 05/04/2026 | Incentivi - Pedaggi | 1 | 5.894,75 | 1.296,85 | 7.191,60 | 5.894,75 | Pedaggi | INV-IT3JDBF-0002151 |

La stessa fattura ha più righe con la stessa descrizione nello stesso giorno ma prezzo diverso (es. due "AMZL Late Cancel - weekday" a 145,00 e a 243,35): sono due righe distinte, non sommarle.

**Righe doppie** ([/fatture-amazon/registro](/fatture-amazon/registro)): clicca il numero di una fattura per vederne le righe. In cima al registro c'è l'elenco delle fatture con **righe forse doppie** (stesso giorno, quantità e importo; le rotte non contano perché più rotte uguali nello stesso giorno sono normali). Le righe sospette sono segnate con ⚠: confrontale col PDF e, se è davvero un doppione, l'amministratore la elimina (i totali della fattura si ricalcolano, la riga resta nell'Audit). Se la fattura viene da fatt_2026, togli la riga anche lì.

### Rimborsi da controllare ([/fatture-amazon/rimborsi](/fatture-amazon/rimborsi))

In testa alla scheda **Rimborsi** c'è la risposta, voce per voce: **Sì**, **No, mancano X €** oppure **Non si può ancora dire**. «No» si legge solo quando le fatture del mese e il nostro costo ci sono tutti; per i parcheggi, che Amazon paga in una fattura del mese dopo, si aspettano anche le fatture di quel mese. Toccando un numero si apre la sua tabella, per mese e DS, IVA esclusa, da tenere a portata di mano per le contestazioni:

- **Parcheggi**: rimborso in fattura (*Incentivi - Parcheggio*, datato il 1° del mese) contro il costo del parcheggio di ogni DS (Costo del personale Amazon → Parametri, `PARCHEGGIO_<DS>`, con la data da cui vale: DLO2 dal 15/11/2026 è 0 perché il parcheggio è di Amazon; DER2 ha il temporaneo da 3.500 €/mese dal 01/10/2026 al 15/01/2027).
- **Pedaggi**: righe *Pedaggi* e, da fine aprile 2026, *OTR Services* (settimanali) contro l'elaborazione Telepass del mese (pedaggi + RMPP + ZTL). Se una DS non c'è nell'elaborazione del mese il suo costo manca: c'è un trattino, come in Quanto ci resta, e il totale dice che è parziale e confronta solo le altre DS. Nei mesi con l'elaborazione Telepass, zero vuol dire che quella DS non ha dispositivi. Nei mesi con il costo dal consuntivo contabile (il 2025) ha zero anche una DS che nel consuntivo non c'è.
- **Carburante**: *FuelAllowance* contro la spesa Q8 **fino all'ultimo giorno fatturato** di ogni DS (se le fatture arrivano al 21, il Q8 si conta fino al 21: i rifornimenti dopo aspettano le prossime fatture). Per i mesi senza le transazioni Q8 nel sito vale il totale dell'elaborazione del mese.
- **Training**: giornate *Training Day* (80 € l'una) contro i nuovi STD del mese (data inizio contratto nel file MOG) × 80 €. I nuovi SIC non hanno data di assunzione nel sito: se ci sono, il fatturato è giustamente più alto.

Nella seconda scheda c'è l'andamento dell'anno e di quello prima (il 2025 usa i costi del consuntivo contabile, per mese di registrazione). Il **carburante per settimana** (FuelAllowance contro Q8 della stessa settimana Amazon), utile per contestare le settimane scoperte, è in [Gasolio: spesa e rimborso](/fatture-amazon/carburante?sezione=settimane): il collegamento è nella voce Carburante.

**Dati della contabilità (file FO)** ([/fatture-amazon/rimborsi/consuntivo](/fatture-amazon/rimborsi/consuntivo), pulsante "Carica i dati della contabilità"): trascini `consuntivo_costi_fatturato_AAAA.xlsx`; dal foglio SOLITO il sito somma il Costo Effettivo del CDC 5569 per mese, DS e voce (carburante, pedaggi, parcheggi = Affitti Amazon). In anteprima vedi file contro sito; salvando, per i mesi del file i costi della contabilità sostituiscono quelli stimati. Controlla l'anno (si prende dal nome del file).

Lo stesso caricamento accetta anche il file **MM_AA_FO_PER_VALERIO** (foglio Outsourcing) e salva **tutte le voci**, per Amazon e per GLS: personale SIC (busta, accantonamenti, buoni pasto), personale STD (fatture dell'agenzia), furgoni (noleggi, lavaggi e servizi), danni e multe, carburante, pedaggi, parcheggi e gli altri costi, più i ricavi. Si tengono le somme per mese, DS, tipo di costo e fornitore; niente note e niente nomi di dipendenti. L'anteprima mostra i totali per mese e gruppo. Queste voci servono a **Quanto ci resta**, a **Quanto costa una rotta** e al **Cruscotto**; dopo il salvataggio il sito dà i collegamenti per guardarle. Controlla l'anno: "09_26" è il 2026; se nel nome non c'è, il sito lo chiede prima di salvare.

### Gasolio: spesa e rimborso ([/fatture-amazon/carburante](/fatture-amazon/carburante))

In testa la risposta: il rimborso copre la spesa Q8 del mese? **Sì, avanzano X €**, **No, mancano X €**, oppure **Non lo so ancora** se mancano le fatture o la spesa Q8. Sotto, per ogni DS e mese, sempre negli stessi giorni (dal 1° all'ultimo giorno fatturato, scritto sopra le schede):

- **Carburante**: km pagati da Amazon (quantità delle righe FuelAllowance), rimborso e € per km pagato, spesa Q8 con litri e € al litro, rimborso − Q8, costo Q8 per km pagato, litri ogni 100 km pagati e **pareggio**: i litri ogni 100 km a cui il rimborso copre la spesa (€ al km pagato ÷ € al litro). Sopra il pareggio la DS perde sul carburante.
- **Perché**: per ogni DS, in parole semplici, se perde per il consumo, per il prezzo al litro o per km fatti e non pagati. I km fatti si vedono solo dove c'è la telematica: dove copre pochi furgoni il sito lo dice.
- **Fatturato e km**: fatturato degli stessi giorni (rotte, premi, carburante, rimborsi di pedaggi e parcheggi, cancellazioni, altro), € per rotta, fatturato per km pagato, km pagati per rotta, carburante per rotta e quota del carburante sul fatturato.
- **Telematica**: furgoni con telematica sulla flotta, km fatti, km per furgone al giorno, consumo reale (litri riforniti ÷ km, solo dai furgoni che mandano i litri) e ore a motore acceso da fermo.
- **Settimane**: rimborso − Q8 per settimana Amazon e DS.

Il consumo si legge come preferisci, con i pulsanti **Litri ogni 100 km** o **Km con un litro**: nel secondo modo il pareggio è il minimo di km da fare con un litro, e sotto si perde. "Scarica in Excel" dà le stesse tabelle, con tutte e due le unità.

La differenza in **rosso** vuol dire rimborsato meno del costo: da controllare o contestare. Le note credito vanno nella voce della fattura che stornano. "Scarica in Excel" dà il recap dell'anno e tutte le righe di fattura con il numero, da allegare alla contestazione.
