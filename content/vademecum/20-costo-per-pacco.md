---
title: "Costo per pacco e portale Amazon"
order: 20
category: "Fatture"
updated: "2026-12-09"
---

Quanto ci costa consegnare un pacco Amazon, per DS, per driver e per periodo, con ricavo e margine per pacco. La pagina è in [Soldi → Amazon → Costo per pacco](/costo-pacco). I pacchi vengono dal portale Amazon (logistics.amazon.it), i costi dal [Conto economico](/conto-economico), i ricavi e le rotte dalle fatture Amazon: niente da inserire due volte.

**Ogni settimana: scaricare il portale Amazon (2 minuti)**

1. Accedi a logistics.amazon.it con il tuo account.
2. Clicca il preferito **«Estrattore FleetDSP»** nella barra dei preferiti. Se non ce l'hai, lo trovi in [Strumenti e portali → Segnalibri](/segnalibri) (scheda «Portale Amazon: estrattore per il Costo per pacco»): trascina il pulsante nella barra dei preferiti, una volta sola. In alternativa, in [Importa](/costo-pacco/importa) c'è il pulsante «Copia il preferito».
3. Date: **dalle ultime 4 settimane a ieri**. DNR e resi si assestano in circa due settimane: ricaricare le settimane già caricate aggiorna i numeri, non crea doppioni. Premi Avvia e aspetta il download del file `amazon_portale_….json`.
4. Vai in [Costo per pacco → Importa dal portale](/costo-pacco/importa), trascina il file, controlla l'anteprima (periodo, righe, segnali di qualità) e premi **Conferma e carica**. Il report dice quante righe sono nuove, aggiornate e invariate.

Il file contiene i nomi dei driver: si legge nel browser e al sito arrivano solo i numeri. Non va salvato altrove. Il portale tiene i dati per driver circa 53 settimane e le rotte circa 92 giorni: **se passano più di 60 giorni tra due estrazioni le rotte più vecchie si perdono**. Ogni sera alle 20 il sito manda un promemoria (campanella e telefono) quando l'ultimo caricamento ha 7 giorni o più; oltre 14 giorni si accende anche il semaforo «Dati del portale Amazon da riestrarre» nei [Controlli](/controlli).

**Le pagine**

| Pagina | Cosa c'è | Chi la vede |
|---|---|---|
| [Panoramica](/costo-pacco) | Per DS e periodo (mese, settimana Amazon, settimana ISO): pacchi spediti e consegnati, rotte fatturate, pacchi a rotta, costi con le voci, costo per pacco spedito e consegnato, ricavo e margine per pacco, stato del periodo. Grafico nel tempo, stress test, Excel. | Amministratori |
| [Driver](/costo-pacco/driver) | Per ogni driver: pacchi, DNR ogni mille, costo della persona, quota di furgoni e spese, costo per pacco diretto e pieno. In alto i driver con DNR in salita. Excel. | Solo il titolare |
| [Collegamento driver](/costo-pacco/collegamento) | Ogni codice Amazon del driver collegato alla persona del sito (SIC con il codice busta, STD con la matricola). | Solo il titolare |
| [Qualità dei dati](/costo-pacco/qualita) | Giorni coperti per station e mese, cosa non torna, storico dei caricamenti, rotte in fattura contro rotte del portale. | Amministratori |
| [Importa dal portale](/costo-pacco/importa) | Caricamento del file e preferito da copiare. | Solo il titolare |

Ogni titolo di colonna ha la sua «i»: cosa si legge, come si calcola, da dove viene.

**Come si calcola**

- **Costo per pacco** = costi del periodo ÷ pacchi spediti. **Costo per consegnato** = costi ÷ pacchi consegnati (circa 2–6 % più alto).
- **Costi**: le voci del Conto economico per DS e mese (personale, furgoni, carburante, pedaggi, parcheggi, altri), con la stessa regola di Cruscotto e Conto economico: contabilità dove c'è, altrimenti stime, canoni, Q8 e Telepass. Il costo di un mese si spalma sui giorni in proporzione ai pacchi spediti; se il portale copre solo una parte del mese, conta solo la parte coperta.
- **Ricavo per pacco** = imponibile (AVERE) delle righe di fattura dei giorni del periodo ÷ pacchi spediti. **Margine per pacco** = ricavo − costo.
- **Rotte** = rotte fatturate, con la regola di Fatturato: next day tutte, same day giro A più il maggiore tra B e C dello stesso giorno. Le rotte del portale si contano in modo diverso (rotte brevi, cargo bike): si vedono solo in Qualità dei dati, per confronto.
- **DS accorpate**: DLZ3 è contata in DLZ2, DVN5 e DVN6 in DVN1, come nelle fatture.
- **Stato del periodo**: «periodo incompleto» se il portale non copre tutti i giorni; «costi incompleti» se manca il costo del personale di una DS; «fatture da arrivare» se le fatture non arrivano ancora alla fine del periodo (rotte, ricavo e margine non si mostrano). Solo i periodi «completo» entrano nei numeri in alto, nel grafico e nel Cruscotto.
- **Settimane**: la settimana Amazon va da domenica a sabato e ha lo stesso numero della settimana ISO (lunedì–domenica): guarda sempre le date accanto.

**Per driver**

- **Costo della persona**: SIC = costo pieno del mese come in [Costo per rotta](/personale-rotta) (payroll, o buste × coefficiente). STD = la fattura di Adecco (ADIT) di quella persona e mese; dove manca, le ore del Report ore lavorate di Adecco × le tariffe dell'ADIT più recente (ore a tariffa standard, straordinari al 30 %, supplementari al 18 %, più il contributo a ora).
- **Furgoni e spese**: furgoni, carburante, pedaggi, parcheggi e altri costi della DS, divisi sui driver in proporzione ai pacchi spediti ogni giorno.
- **Diretto per pacco** = costo della persona ÷ pacchi. **Pieno per pacco** = (costo della persona + furgoni e spese) ÷ pacchi. Senza il costo della persona (driver non collegato) il pieno non si mostra: sarebbe troppo basso.
- **Collegamento**: il sito collega da solo il driver Amazon alla persona con lo stesso nome (senza accenti, in qualsiasi ordine) quando c'è una persona sola con quel nome. Gli altri si collegano a mano in [Collegamento driver](/costo-pacco/collegamento): scrivi il nome, scegli dall'elenco e salva.
- **DNR in salita**: ultime 4 settimane assestate (fino a 14 giorni prima dell'ultimo giorno caricato), almeno 3 DNR e 500 consegnati, DNR ogni mille almeno doppio della media della DS e più alto delle 8 settimane prima. Il caso si segna «gestito» con una nota.

**Dove compaiono i dati del portale negli altri posti del sito**

- [Cruscotto](/cruscotto): costo, ricavo e margine per pacco dell'ultimo mese completo, con il dettaglio per DS.
- [Controlli](/controlli): «Dati del portale Amazon da riestrarre» e «Driver con DNR in salita».
- [Telematica → Il mese](/telematica/mese): pacchi e pacchi a km per furgone (abbinando l'autista del giorno al driver del portale).
- Presenze e Giornata della telematica: nei giorni senza CSV «Addetti alla consegna» si usano i pacchi del portale (lo dicono gli avvisi).
- [Caricamenti del mese](/caricamenti): la voce «Portale Amazon», da aggiornare ogni settimana.

**Km pagati per rotta**

Dalle fatture: km rimborsati (righe FuelAllowance) ÷ rotte fatturate, per DS e mese. Nel 2026 la media è circa 108 km a rotta. Il dato è pronto nel sito (l'assistente lo legge), la pagina si farà quando servirà.

**Errori tipici**

- Estrarre solo l'ultima settimana: DNR e resi della settimana prima restano quelli non ancora assestati. Estrai sempre 4 settimane.
- Lasciar passare più di due mesi: le rotte più vecchie spariscono dal portale.
- Confrontare i pacchi a rotta di DLO2, DLO4 o DVN1 con le altre DS: hanno molte rotte brevi.
- Leggere il margine di un periodo con «fatture da arrivare»: il ricavo è incompleto, per questo il sito non lo mostra.
