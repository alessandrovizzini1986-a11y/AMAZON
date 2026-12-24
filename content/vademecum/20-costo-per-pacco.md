---
title: "Costo di un pacco Amazon e giro del portale"
order: 20
category: "Amazon"
updated: "2026-12-24"
---

Quanto ci costa consegnare un pacco Amazon, per DS, per driver e per periodo, con ricavo e margine per pacco. La pagina è in [Amazon → Costo di un pacco Amazon](/costo-pacco). I pacchi vengono dal portale Amazon (logistics.amazon.it), i costi da [Quanto ci resta](/conto-economico), i ricavi e le rotte dalle fatture Amazon: niente da inserire due volte.

**Ogni giorno: il giro del portale Amazon (pochi minuti)**

I dati del portale li scarica il sito, con un solo preferito. Tutto è in [Amazon → Rotte fatte](/portale-amazon).

1. La prima volta, su ogni computer: in [Rotte fatte](/portale-amazon) trascina il pulsante **«FleetDSP – Giro portale»** nella barra dei preferiti. È l'unico preferito Amazon che serve: «Estrattore FleetDSP», «Esploratore portale» e il preferito delle fatture si possono cancellare.
2. Accedi a logistics.amazon.it con il tuo account (password e 2FA restano solo lì).
3. Sulla pagina del portale premi il preferito: si apre una finestra del sito che scarica da sola quello che manca (pacchi, DNR, rotte, qualità e sicurezza, rotte di oggi, fatture nuove). Tieni aperte tutte e due le finestre finché non dice «Giro finito».

I nomi dei driver restano solo nell'anagrafica dei driver (pagine del titolare). Il portale tiene i dati per driver circa 53 settimane e le rotte circa 92 giorni: il giro di ogni giorno li salva prima che spariscano. Alle 14 il sito ricorda il giro (campanella e telefono); se l'ultimo giro ha 7 giorni o più arriva anche il promemoria della sera, e già dal terzo giorno senza giro si accende il semaforo «Giro del portale Amazon da rifare» in [Cosa non torna](/controlli). Un vecchio file dell'estrattore (`amazon_portale_….json`) si può ancora caricare in fondo a [Rotte fatte](/portale-amazon#file).

**Le pagine**

| Pagina | Cosa c'è | Chi la vede |
|---|---|---|
| [Costo di un pacco Amazon](/costo-pacco) | Per DS e periodo (mese, settimana Amazon, settimana ISO): pacchi spediti e consegnati, rotte fatturate, pacchi a rotta, costi con le voci, costo per pacco spedito e consegnato, ricavo e margine per pacco, stato del periodo. Grafico nel tempo, stress test, Excel. | Amministratori |
| [Driver](/costo-pacco/driver) | Per ogni driver: pacchi, DNR ogni mille, costo della persona, quota di furgoni e spese, costo per pacco diretto e pieno. In alto i driver con DNR in salita. Excel. | Solo il titolare |
| [Collegamento driver](/costo-pacco/collegamento) | Ogni codice Amazon del driver collegato alla persona del sito (SIC con il codice busta, STD con la matricola). | Solo il titolare |
| [Dati del portale: tornano?](/costo-pacco/qualita) | In testa se i dati tornano e fino a che giorno arrivano; poi cosa non torna, giorni coperti per station e mese, storico dei caricamenti, rotte in fattura contro rotte del portale. | Amministratori |
| [File del vecchio estrattore](/portale-amazon#file) | Non è più una scheda: il caricamento è in fondo a Rotte fatte. | Solo il titolare |

Ogni titolo di colonna ha la sua «i»: cosa si legge, come si calcola, da dove viene.

**Come si calcola**

- **Costo per pacco** = costi del periodo ÷ pacchi spediti. **Costo per consegnato** = costi ÷ pacchi consegnati (circa 2–6 % più alto).
- **Costi**: le voci di Quanto ci resta per DS e mese (personale, furgoni, carburante, pedaggi, parcheggi, altri), con la stessa regola del Cruscotto: contabilità dove c'è, altrimenti stime, canoni, Q8 e Telepass. Il costo di un mese si spalma sui giorni in proporzione ai pacchi spediti; se il portale copre solo una parte del mese, conta solo la parte coperta.
- **Ricavo per pacco** = imponibile (AVERE) delle righe di fattura dei giorni del periodo ÷ pacchi spediti. **Margine per pacco** = ricavo − costo.
- **Rotte** = rotte fatturate, con la regola di Fatturato: next day tutte, same day giro A più il maggiore tra B e C dello stesso giorno. Le rotte del portale si contano in modo diverso (rotte brevi, cargo bike): si vedono solo in «Dati del portale: tornano?», per confronto.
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
- [Cosa non torna](/controlli): «Giro del portale Amazon da rifare» e «Driver con DNR in salita».
- [Dove sono i furgoni → Il mese](/telematica/mese): pacchi e pacchi a km per furgone (abbinando l'autista del giorno al driver del portale).
- Presenze Amazon e la Giornata dei furgoni (Dove sono i furgoni → Giornata): nei giorni senza CSV «Addetti alla consegna» si usano i pacchi del portale (lo dicono gli avvisi).
- [Carica un file](/caricamenti): la voce «Portale Amazon», da aggiornare ogni giorno con il giro del portale: dopo 3 giorni risulta indietro.

**Km pagati per rotta**

Dalle fatture: km rimborsati (righe FuelAllowance) ÷ rotte fatturate, per DS e mese. Nel 2026 la media è circa 108 km a rotta. Il dato è pronto nel sito (l'assistente lo legge), la pagina si farà quando servirà.

**Errori tipici**

- Saltare il giro per giorni: DNR e resi delle ultime settimane restano quelli non ancora assestati. Quante settimane rileggere lo decide il sito, a ogni giro.
- Lasciar passare più di due mesi senza giro: le rotte più vecchie spariscono dal portale.
- Confrontare i pacchi a rotta di DLO2, DLO4 o DVN1 con le altre DS: hanno molte rotte brevi.
- Leggere il margine di un periodo con «fatture da arrivare»: il ricavo è incompleto, per questo il sito non lo mostra.
