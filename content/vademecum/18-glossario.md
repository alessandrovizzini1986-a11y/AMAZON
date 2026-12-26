---
title: "Glossario"
order: 18
category: "Il sito"
updated: "2026-12-26"
---

Le sigle e le parole che si incontrano nel sito e nei file. Nel sito, se tocchi una sigla sottolineata a puntini arrivi qui.

### Persone e costi

| Sigla | Significato | In pratica |
|---|---|---|
| **ROL** | Riduzione orario di lavoro | Ore di permesso retribuito che maturano ogni mese: si usano a ore e il saldo è in busta. |
| **PNR** | Permesso non retribuito | Assenza autorizzata che non si paga: in busta deve esserci la trattenuta. |
| **CCNL** | Contratto collettivo nazionale | Il contratto di categoria che fissa paghe, orari e regole: per noi Logistica, Trasporto merci e Spedizione. |
| **CTD** | Contratto a tempo determinato | Contratto con una data di fine (CTI è quello a tempo indeterminato). FT tempo pieno, PT part-time. |
| **LUL** | Libro unico del lavoro | I cedolini del mese con il calendario delle presenze di ogni dipendente: è la busta paga ufficiale. |
| **F24** | Modello di pagamento di tasse e contributi | Il modulo con cui si versano tasse, ritenute e contributi; la quietanza è la ricevuta del pagamento. |
| **DM10** | Denuncia contributiva INPS | La dichiarazione mensile all'INPS dei contributi dei dipendenti; l'attestazione dice periodo e data di presentazione. |
| **UNIEMENS** | Invio mensile all'INPS | Il flusso mensile con retribuzioni e contributi di ogni dipendente; la ricevuta riporta azienda, periodo e numero di denunce. |
| **INPS** | Istituto nazionale della previdenza sociale | L'ente a cui si versano i contributi per pensioni, malattia e disoccupazione. |
| **INAIL** | Assicurazione contro gli infortuni sul lavoro | L'ente che assicura i dipendenti per gli infortuni: il premio si paga ogni anno in autoliquidazione. |
| **IRPEF** | Imposta sul reddito delle persone fisiche | La tassa sullo stipendio, trattenuta in busta e versata con l'F24. |
| **D.U.R.C.** | Documento unico di regolarità contributiva | Il certificato che l'azienda è in regola con INPS e INAIL; vale 120 giorni e va ricaricato prima che scada. |
| **DURF** | Documento unico di regolarità fiscale | Il certificato dell'Agenzia delle Entrate che l'azienda è in regola con le tasse, chiesto negli appalti; ha una scadenza come il D.U.R.C. |
| **TRC** | TRC payroll file | Il modello Excel di Amazon con ore, paga netta e lorda di ogni lavoratore per station, da caricare ogni mese nel Compliance Tool. |
| **WHC** | Working Hours Compliance | Il modello Excel di Amazon sulle ore lavorate, da caricare nel Compliance Tool (folder Varie) entro il 20 del mese dopo. |
| **EBILOG** | Ente bilaterale della logistica | L'ente del CCNL Logistica a cui sono iscritti i dipendenti; Amazon chiede l'elenco degli iscritti ogni tre mesi. |
| **SANILOG** | Fondo sanitario della logistica | L'assistenza sanitaria integrativa del CCNL Logistica; Amazon chiede la documentazione ogni sei mesi. |
| **PEC** | Posta elettronica certificata | Una mail che vale come raccomandata con ricevuta di ritorno: si usa per contestazioni e comunicazioni ufficiali. |
| **CDC** | Centro di costo | Il codice contabile a cui va ogni costo e ricavo: 5569 per Amazon, 5565 per GLS. Gli altri CDC sono di altri progetti. |
| **SIC** | Dipendenti interni | Autisti assunti da Professional Solutions (contratti CTI FT, CTI PT, Dispatcher). La busta del mese M si paga il 27 del mese dopo. |
| **CTI** | Contratto dei dipendenti SIC | Il contratto dei SIC: FT a tempo pieno, PT part-time (anche 32 ore a settimana). |
| **STD** | Somministrati | Autisti in somministrazione tramite Adecco: il costo arriva nella fattura ADIT del mese di competenza. |
| **MOG** | Monte ore garantito | Le ore al mese che un somministrato ha pagate anche se ne lavora meno (file ADECCO_PS): se non le raggiunge, Adecco ci addebita la differenza. Per le multe chi ha il MOG si tratta come gli altri somministrati. |
| **ADIT** | Fattura dell'agenzia Adecco | La fattura mensile dei somministrati: arriva circa 5 settimane dopo la fine del mese e dice il loro costo vero. |
| **CDL** | Costo del lavoro base | Il costo mensile di base di ogni dipendente SIC, dal file HR DB_CDL_base. Senza CDL il sito usa la media del contratto nella station. |
| **Payroll** | Costi del personale PS | Il file con le paghe vere dei dipendenti: quando arriva sostituisce la stima. |
| **F.O.** | Foglio mensile dei costi per cliente | I file Costi F.O. (uno Amazon, uno GLS) con tutti i costi del mese per voce: il sito prepara i fogli da spostarci dentro. |
| **Open book** | Fatturazione a costi documentati | Il contratto GLS: ogni mese si fatturano a GLS i costi del mese prima (pedaggi di due mesi prima) più costi accessori, 7 % di struttura e 6,5 % di margine. |
| **Accantonamenti** | Costi maturati non ancora pagati | Straordinari, ferie e permessi del mese che verranno pagati dopo: nel F.O. si tolgono quelli del mese prima e si aggiungono quelli del mese. |
| **Competenza** | Mese di competenza | Il mese in cui il lavoro è stato fatto, diverso dal mese in cui arriva la fattura o si paga la busta (registrazione). |
| **Tracking** | Fogli presenze delle station | I file con le ore di ogni autista, giorno per giorno, dipendenti e somministrati separati: da lì nascono buste e stime dei costi. |
| **Badgebox** | Timbrature GLS | L'app con cui il personale GLS timbra: il sito la confronta con le presenze per trovare chi non timbra. |
| **Teste** | Persone | Numero di persone (per contratto o station), da non confondere con le ore o le giornate. |
| **OS** | Operation Supervisor | Chi segue una station e ne corregge il tracking. Nei testi si trova anche «Ops» o «operations»: sono le stesse persone. |
| **Rischio** | Punteggio di rischio delle assenze | Da 0 a 100: 50 = come tutte le station insieme, 100 = il doppio o più. Conta insieme malattia (50%), numero di infortuni (25%) e durata degli infortuni (25%), dalle buste. |

### Sito

| Sigla | Significato | In pratica |
|---|---|---|
| **CSV** | File di dati a colonne | Un file di testo con i dati separati da virgole o punti e virgola (per esempio gli «Addetti alla consegna» del portale Amazon): si apre con Excel. |
| **Audit** | Registro delle modifiche | Nel menu si chiama «Chi ha fatto cosa»: ogni salvataggio importante lascia una riga, con chi e quando. |
| **Anteprima** | Prova prima di salvare | Il sito mostra cosa cambierebbe: nulla si scrive finché non premi Applica o Salva. |

### Amazon

| Sigla | Significato | In pratica |
|---|---|---|
| **PDR** | Premio di Risultato | Premio che Amazon paga a parte, con una fattura per station ("Incentives - Premio di Risultato"). Nel fatturato è una categoria a sé: non è un incentivo e non entra nel forecast. |
| **DSP** | Delivery Service Partner | L'azienda che fa le consegne per Amazon: noi (Professional Solutions) su 7 station. |
| **DS** | Delivery Station | Il magazzino Amazon da cui partono i furgoni, con un codice: DER1, DER2, DLO2, DLO4, DLO5, DLZ2, DVN1. GLS è la sede di Castel Maggiore. |
| **fatt_2026** | Foglio delle righe di fattura Amazon | Nel file AGGREGATO: una riga per ogni riga delle fatture Amazon, con DS, data, descrizione, imponibile (AVERE) e macroarea. |
| **AVERE** | Imponibile | L'importo senza IVA di una riga di fattura. |
| **Week** | Settimana Amazon | Le settimane Amazon vanno da domenica a sabato: la numerazione può differire da quella del calendario. |
| **Block** | Rotta | "Block of 8 Hours 24 Minutes": una rotta di un furgone per un giorno, pagata a tariffa fissa per tipo di rotta. |
| **Forecast** | Previsione delle rotte | Le rotte che Amazon prevede per ogni station e giorno: servono a stimare quanto entrerà e quanti furgoni servono. |
| **FuelAllowance** | Rimborso carburante | La riga di fattura con cui Amazon rimborsa il carburante: si confronta con la spesa Q8 della stessa settimana. |
| **DNR** | Consegnato ma non ricevuto | Pacco segnato consegnato che il cliente dice di non aver ricevuto. Si misura ogni mille consegnati; il sito segnala gli autisti con più DNR del solito. |
| **DCR** | Tasso di completamento delle consegne (Delivery Completion Rate) | Pacchi consegnati su quelli usciti in consegna, in percentuale. È una metrica della scorecard di Amazon. |
| **DPMO** | Difetti ogni milione di occasioni (Defects Per Million Opportunities) | Quante volte succede una cosa ogni milione di occasioni: Amazon misura così DNR, DSC, LoR e giudizi negativi, per confrontare station grandi e piccole. |
| **DSC** | Delivery Success Conditions | Metrica della scorecard di Amazon: i difetti sulle condizioni di riuscita della consegna, contati ogni milione di occasioni (DSC DPMO). Più basso è meglio. |
| **LoR** | Lost On Road | Pacchi persi per strada: Amazon li conta ogni milione di occasioni (LoR DPMO). Nei dati che il sito scarica dal portale questa metrica non c'è. |
| **Contact Compliance** | Conformità dei contatti (CC %) | Le volte in cui l'autista ha contattato il cliente prima di riportare il pacco, su quelle in cui doveva. È una metrica della scorecard di Amazon. |
| **AMZL** | Programma Amazon Logistics | Il programma di Amazon delle nostre station: le metriche della scorecard che il sito scarica (DCR, CC, DNR, DSC) sono di questo programma. |
| **AMXL** | Altro programma di Amazon | Ha metriche sue: KPU % (concessioni per unità), DSLP % (performance a livello di slot di consegna), NFPS DPMO (Negative Feedback Per Service). Nel sito non ci sono dati di questo programma. |
| **CDF** | Customer Delivery Feedback | I giudizi negativi dei clienti sulla consegna. Nella scorecard di Amazon si contano ogni milione di pacchi (CDF DPMO). |
| **POD** | Photo On Delivery | La foto del pacco consegnato: la scorecard di Amazon misura quante consegne hanno la foto valida. |
| **DVIC** | Daily Vehicle Inspection Checklist | Il controllo giornaliero del furgone che l'autista fa nell'app di Amazon: la scorecard misura quanti sono fatti bene. |
| **VSA** | Vehicle Safety Audit | Le verifiche di sicurezza dei furgoni fatte da Amazon: la scorecard misura quante sono superate. |
| **RTS** | Ritorno in station | Pacco riportato in station non consegnato (cliente assente, attività chiusa, accesso o indirizzo). Dal portale Amazon. |
| **Costo per pacco** | Costi ÷ pacchi affidati | Quanto costa un pacco Amazon: i costi del mese (gli stessi di Quanto ci resta) divisi per i pacchi affidati, dal portale. Pagina Amazon → Costo di un pacco Amazon. |
| **Giro portale** | Preferito «FleetDSP – Giro portale» | L'unico preferito del browser per il portale logistics.amazon.it: premuto sul portale, il sito scarica da solo pacchi, DNR, rotte, qualità e fatture nuove. Ogni giorno alle 14; si trova in Amazon → Rotte fatte. |
| **Transporter ID** | Codice autista di Amazon | Il codice con cui Amazon riconosce ogni autista (ID addetto alla consegna); il sito lo collega alla persona, dipendente o somministrato. |
| **Settimana Amazon** | Settimana domenica–sabato | Come le fatture e il portale: ha lo stesso numero della settimana ISO (lunedì–domenica) ma comincia un giorno prima. |
| **OTR Services** | Rimborso pedaggi | Da aprile 2025 la riga dei pedaggi in fattura Amazon si chiama così. |

### GLS

| Sigla | Significato | In pratica |
|---|---|---|
| **E3** | Sede GLS di Castel Maggiore | La sede GLS di Bologna dove lavoriamo in appalto: le sanzioni che GLS dà alla sede per il nostro lavoro ci vengono riaddebitate. |
| **E301** | Punto A della sede E3 | Un «Punto» della sede di Castel Maggiore, con codici magazzino propri (91xx: 9110 ritardo linea, 9102 non in consegna). Nei report FIFO quasi tutte le spedizioni sono intestate a E301. |
| **GESC** | Gruppo Executive Società Consortile | La società del gruppo GLS che gestisce linee e centri di smistamento: emette anche sanzioni (linee, carico, peso), che ci vengono riaddebitate come quelle di GLS. |
| **PDX** | Esito della spedizione | Il codice che dice cosa è successo a una spedizione (consegnata, assente, rifiutata, ritardo linea…), dato dall'autista sul palmare o dal magazzino. Ogni spedizione arrivata ne deve avere uno ogni giorno: senza, 25 € al giorno. |
| **BRO** | Borderò | L'elenco delle spedizioni: quelle affidate a un autista (firmato sul palmare prima di uscire e al rientro) o quelle arrivate con una linea. La sera i BRO si trasmettono a GLS entro le 23:45. |
| **PDC** | Prova di consegna | La firma di chi riceve il pacco, con nome e cognome leggibili. Senza PDC la spedizione si paga: 100 € più il valore della merce (OP04). |
| **NAP** | Nulla Al Passaggio | La prova che l'autista è passato per un ritiro che non era pronto: il palmare chiede nome, cognome e firma della persona contattata. Incompleto o senza firma: 25 € (OS08). |
| **FIFO** | Prima il vecchio | First in, first out: le spedizioni arrivate prima escono prima. GLS sanziona quelle ferme da troppi giorni: 5 € al 3° giorno netto di ritardo, poi 2,50 €. Il Report FIFO arriva ogni giorno; la colonna FIFO ALERT = SI dice quali caricare per prime. |
| **MRS** | File mensile della resa | Il file che GLS manda ogni mese con arrivate, consegnate nei tempi, resa e performance di ogni sede: da lì si calcola la resa mancata (SA10). |
| **C/A** | Contrassegno | L'importo che il destinatario paga alla consegna, in contanti, POS o assegno come scritto sulla spedizione. Non incassato: 10% con minimo 50 € (OP06). |
| **ServiceNow** | Piattaforma ticket di GLS | Dove si segnalano eventi esterni (scioperi, meteo, linee in ritardo), reclami e richieste di storno. GLS toglie un evento esterno dal calcolo delle sanzioni solo se c'è il ticket, aperto il giorno stesso. |
| **PLUS** | Spedizioni di valore | Colli con merce di valore o appetibile (Safe Plus): viaggiano in gabbie sigillate e hanno un'area dedicata. Se si perdono per una procedura non rispettata si pagano per intero. |
| **ROD** | Ritorno documenti firmati | Servizio in cui l'autista fa firmare (o timbrare) un documento al destinatario e lo riporta. Busta vuota o documento non firmato: SA13 15 €, poi OP26 250 €. E-ROD è la versione con il documento da scansionare. |
| **FDV** | Foglio di viaggio | Il documento della linea: con la lettura del foglio di viaggio e del badge dell'autista all'arrivo si fissa l'ora di arrivo, cioè la prova di un ritardo linea. |
| **OPS** | Ufficio operativo di GLS | La direzione operativa GLS: riceve le notifiche dei problemi in distribuzione (PDX 19) e decide sulle controversie, per esempio sui disconoscimenti di firma (150 € alla sede che perde). |
| **PO.00** | Procedura Addebiti & Sanzioni | La procedura GLS con tutte le sanzioni e i loro importi (Rev.65 del 30/04/2026). Tutte le tabelle sono in Aiuto → Istruzioni, alla pagina delle penali GLS. |
| **Giacenza** | Spedizione in attesa di istruzioni | Spedizione non consegnabile (assente al 2° passaggio, rifiutata, indirizzo errato…) che resta in sede finché il mittente non dà lo svincolo. Si apre la sera stessa. |
| **Svincolo** | Istruzioni su una giacenza | La risposta del mittente su una giacenza: riconsegna, reso, inoltro. Se arriva entro le 18:00 si lavora in giornata; se non si rispetta: SA03 5 €. |
| **Backlog** | Arretrato | Le spedizioni ancora in sede che dovevano essere consegnate. Il lunedì costa 5 € ognuna oltre il 5% della media degli arrivi, a meno di consegnare il 155% della media tra sabato e lunedì. |
| **Linea** | Camion tra le sedi GLS | Il camion che di notte porta la merce in sede (arrivi) o la sera la porta via (partenze). L'ultima linea di E3 è prevista alle 7:00: oltre 45 minuti di ritardo si usa 9010 con PDX 17. |
| **Resa Inbound** | Consegnate nei tempi ÷ arrivate | La percentuale di spedizioni arrivate in sede e consegnate nei tempi, ogni mese. Sotto il target (94%, detto a voce da GLS) scatta la resa mancata, SA10. |
| **Delivery Performance** | Consegnate nei tempi ÷ consegnabili | La misura del contratto: comprende anche l'arretrato. Minimo 95%; dal 1/10/2026 sotto il 92% si toglie lo 0,8% del fatturato per ogni punto. |

### Mezzi e spese

| Sigla | Significato | In pratica |
|---|---|---|
| **Q8** | Carte carburante | Le fuel card Q8 dei furgoni: l'export mensile delle transazioni dà la spesa carburante per station. |
| **Telepass** | Pedaggi | I dispositivi sui furgoni: il file mensile dà i pedaggi per station e settimana. |
| **RMPP** | Mancato pagamento pedaggio | Lettera dell'autostrada per un pedaggio non pagato: non è una multa, si paga e si aggiunge ai pedaggi del mese. |
| **ZTL** | Zona a traffico limitato | Accessi alle ZTL (per esempio Rimini) pagati come pedaggi, aggiunti al Telepass del mese. |
| **Lista Targhe** | Elenco dei mezzi | Il file di riferimento della flotta: foglio Attivi (targa, station, contratto) e Cessati (mezzi restituiti). |
| **LT** | Noleggio a lungo termine | Contratto di noleggio di più anni, con canone mensile fisso: è il contratto normale dei furgoni. |
| **MT** | Noleggio a medio termine | Noleggio di alcuni mesi, più caro al mese del lungo termine: si usa per coprire i picchi o in attesa dei mezzi nuovi (per esempio ALD MT). |
| **BT** | Noleggio a breve termine | Noleggio di giorni o settimane, il più caro al giorno: per le emergenze. |
| **Sostitutivo** | Mezzo sostitutivo | Il furgone dato dal noleggiatore mentre il nostro è in officina: non si paga. |
| **Canone** | Costo mensile del noleggio | Quanto si paga al mese per un furgone a noleggio; dalla fattura del noleggiatore, altrimenti stimato. |
