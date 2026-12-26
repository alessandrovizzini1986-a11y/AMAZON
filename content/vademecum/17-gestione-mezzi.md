---
title: "Gestione mezzi e noleggiatori"
order: 17
category: "Mezzi"
updated: "2026-12-26"
---

Questa pagina riassume il passaggio di consegne sulla gestione dei mezzi (15/05/2026): cosa si fa e quando, con chi si parla, dove si trovano tariffe e portali. Le **password non sono qui**: i portali hanno account personali da chiedere (vedi *Portali*). Le multe hanno le loro pagine: [flusso](/vademecum/03-multe-flusso), [albero e template](/vademecum/04-multe-albero-template), [foglio 2026](/vademecum/05-multe-foglio-2026).

**Perimetro**

| Sede | Cliente | Località | Codice progetto | CDC |
|---|---|---|---|---|
| DER1 | Amazon DSP | Valsamoggia (BO) | PS00009460 | 5569 |
| DER2 | Amazon DSP | Rimini | PS00009460 | 5569 |
| DLO2 | Amazon DSP | Origgio (VA) | PS00009460 | 5569 |
| DLO4 | Amazon DSP | Buccinasco (MI) | PS00009460 | 5569 |
| DLO5 | Amazon DSP | Castegnato (BS) | PS00009460 | 5569 |
| DLZ2 | Amazon DSP | Pomezia (RM) | PS00009460 | 5569 |
| DVN1 | Amazon DSP | Vigonza (PD) | PS00009460 | 5569 |
| GLS | GLS Castel Maggiore | Castel Maggiore (BO) | PS00022667 | 5565 |

I codici progetto e i CDC servono ogni volta che imputi un costo: nelle fatture dei noleggiatori sono la colonna CDC (5569 Amazon, 5565 GLS; gli altri CDC sono di altri progetti Adecco).

### La Lista Targhe è il riferimento

Il file `Lista_Targhe` (cartella Teste+mezzi) dice **quali targhe sono attive, in quale station e con quale contratto**. Ci si risale anche per le multe e i pedaggi (a quale station appartiene una targa).

1. **Attivi**: una riga per targa in flotta. Distingui sempre **attivo** e **sostitutivo**: cambia il costo. Nelle note scrivi quale targa sostituisce ("sostituisce GD…") o il passaggio tra station ("passata da DLO5 a GLS", "in GLS fino al 25/9").
2. **Cessati**: quando una targa viene riconsegnata o il contratto si chiude, **sposti la riga** in Cessati con la data di fine. Non cancellarla: è lo storico che conferma le uscite.
3. **Sul sito**: [Aggiorna da Lista Targhe](/vehicles/aggiorna) legge Attivi e Cessati più le fatture dei noleggiatori. Aggiunge le targhe nuove, segna restituite quelle uscite (solo se sono in Cessati), aggiorna stato, contratto e canone.
4. **Come si fa** ([/vehicles/aggiorna](/vehicles/aggiorna), Mezzi → Elenco dei furgoni → Aggiorna da Lista Targhe): trascini la Lista Targhe (e, se le hai, le fatture dei noleggiatori del mese), premi **Guarda cosa cambia** (targhe **Nuove**, **Rientrate**, **Cambiate**, **Uscite** e **Da guardare**) e poi **Applica sul sito**. Se nel frattempo qualcuno ha cambiato i furgoni, il sito chiede di guardare di nuovo. Con la spunta «Non toccare i canoni che il sito ha già» (consigliata), dove manca la fattura resta il canone del sito e non vale la tariffa della Lista. Alla fine trovi i controlli (attivi senza canone, sostitutivi con canone, doppie) e puoi salvare un **canone stimato** (quello dei furgoni uguali) o scriverlo a mano per i mezzi senza un simile. La fattura Europcar serve anche al **costo vero del mese**, che si salva a parte: se l'hai messa insieme alla Lista, premi **Salva il costo del mese** e poi conferma nel riquadro in fondo.

### Attività e periodicità

| Quando | Attività | Strumento | Note |
|---|---|---|---|
| Ogni giorno | Mail dei noleggiatori → aggiorni la Lista Targhe di ogni station (AMZ e GLS) | Lista Targhe | Attivo / sostitutivo; riconsegne in Cessati |
| Ogni giorno | Analisi Flotta: lavorazioni e danni dei mezzi | Analisi Flotta | Stato mezzi e danni segnalati |
| Quando arrivano | Mail di consegna nuove targhe → tabella consegne programmate | Tabella consegne | Targa, VIN, n° ordine, data consegna |
| Ogni giorno | Mail di cessazione o passaggio tra station → note della Lista Targhe | Lista Targhe | "sostituisce …", "passata da … a …" |
| Ogni giorno | Mail sanzioni e avvisi pedaggio → risali alla station | Lista Targhe | Vedi pagine Multe |
| Ogni giorno | Furgoni sempre operativi, ognuno col suo sostitutivo | — | Se manca il sostitutivo: subito il Forms Ayvens e una mail al referente Ayvens |
| Mercoledì e giovedì | Call con i responsabili mezzi: ti mandano la loro lista, la allinei (formattazione condizionale) e verifichi con il pivot | Lista Targhe + pivot | DER1 e GLS non mandano form né mail: solo telefono |
| Due volte a settimana | Mezzi in manutenzione: problemi aperti, solleciti ad Arval e ALD, reclami sul portale Arval | Analisi Flotta, portale Arval | servizio.clienti@aldautomotive.com |
| Ogni settimana | Furgoni che servono nel giorno più pieno contro furgoni che abbiamo; quanti prenderne nei picchi | Prof_Rampa_Peak, [Bastano i furgoni?](/panoramica/mezzi) | Per settimana, DS e società di noleggio |
| Ogni settimana | Check list del controllo olio | — | — |
| Ogni settimana | Addebiti multe agli autisti dipendenti: righe con metodo pagamento diverso da "no costo aziendale" | File Multe + file addebiti | Controlla che il recupero sia arrivato in busta |
| Ogni settimana | Mezzi in trasferta verso GLS (DLO2 → GLS, DLO5 → GLS) | Tracciamento Master GLS | Driver, RA, date, tariffa |
| Ogni mese | File flotte a Giuseppe Ciuffreda: Lista Targhe, tessere Q8, Telepass (stato attuale e precedente) | FLOTTA_AMAZON-GLS-FUEL_Q8-TELEPASS | Dati vecchi in "before", aggiornati in "actual"; **niente formattazione condizionale** (darebbe falsi positivi sullo storico) |
| Ogni mese | Chiusura del file Multe e pivot dei costi a carico del progetto | File Multe + pivot | Ad Annalisa Pinazzi |
| Ogni mese | **Fatture noleggiatori**: canone atteso contro fatturato, giorni lavorati, voci "spese gestione multe" (10 € a riga) | Fatture Arval, Europcar, Ayvens, Avis | Le manda Annalisa Pinazzi: se non arrivano, sollecita la prima settimana del mese |
| Ogni mese | Associazioni targhe Telepass: le targhe attive devono essere associate, quelle cessate dissociate | Portale Telepass | Evita di pagare dispositivi su targhe uscite |
| Ogni mese | Lista attiva contro FLOTTA AMAZON actual: targhe da aggiungere, da spostare in before, passaggi GLS ↔ Amazon | FLOTTA_AMAZON | — |
| Ogni 3 mesi | Chilometri dei van | Analisi Flotta, foglio Tagliandi | — |
| Un anno prima della scadenza | Proroghe dei contratti lungo termine | Portali Arval e Ayvens | Con Valerio Solito e Simona Negri |
| Ogni anno | Tagliandi assicurativi dei lungo termine | Intranet Adecco | Riferimento Simona Negri |
| Quando serve | Noleggi breve termine (BT) | Forms Ayvens, mail ai noleggiatori | Con l'account Ayvens personale ricevi le conferme |
| Quando serve | Attivazione Area C (richieste da DLO4) | Portale Telepass | Le richieste arrivano da Giovanni Di Carlo |

### Noleggiatori

| Fornitore | Uso | Referente | Contatti | Note |
|---|---|---|---|---|
| Ayvens (ALD) | ★ 1ª scelta per tutti i noleggi | Graziano Sarcone | graziano.sarcone@ayvens.com · 347 5463917 | Niente WhatsApp, solo chiamata o mail. Chiedigli l'account My Ayvens personale |
| Europcar | Standard | Gianluca Burani | gianluca.burani@europcar.com · 335 7198505 | In ferie: Barbara Pedrali, barbara.pedrali@europcar.com · 338 7294398 |
| Avis (Amicoblu) | Flessibile in rampa peak | Mohamed El Seroy | mohamed.seroy@abg.com · 345 6118565 | Permette il **no-show**: utile quando le previsioni cambiano |
| Hertz | Standard | Lorenzo Ranzani | lorenzo.ranzani@hertz.com · 345 0831070 | — |
| Noleggiare | Standard | Dario Catenazzi, Luca Beghin | dario.catenazzi@noleggiare.it · 340 4857712; luca.beghin@noleggiare.it · 345 7458235 | Due referenti |
| Locauto | Standard | Massimiliano Corradini | massimiliano.corradini@locautorent.it · 331 6333000 | Tariffe VAN200: massimo 200 km al giorno, attenzione alle tratte lunghe (es. Origgio → Bologna) |
| Autovia | Standard | Massimo Pietragalla | massimo.pietragalla@autovia.it · 344 1567438 | — |
| Nolo Experience (NoloWay) | ⚠ Solo rampa natale | Marco Esposito | bergamo@noloway.it · 333 6439631 | Tariffe più alte: mai per l'uso normale |
| Torental | Solo motrici GLS | — | — | In uso solo per le motrici di Castel Maggiore |

**Tariffe**: i listini (Ayvens, Europcar, Avis/Amicoblu con il rinnovo 2026 e l'offerta elettrici, Hertz, Noleggiare, Locauto, Autovia, Nolo Experience, Torental) sono sul sito in [/vehicles/listini](/vehicles/listini), con il miglior prezzo per classe e la data di validità. Il confronto si fa sulla classe **LARGE** (Ducato / Movano): Ayvens a 900 €/mese è il più conveniente, da 40 a 180 € al mese in meno a mezzo rispetto agli altri.

### Officine, lavaggi, AdBlue e metano

Alcuni fornitori mandano un riepilogo mensile o bimensile, altri lavorano a ordine. Non tutti quelli in elenco sono ancora attivi: chiedi alla station prima di ordinare.

| Station | Servizio | Fornitore | Mail |
|---|---|---|---|
| DER1 | Lavaggio | Topwash | topwashsnc@gmail.com |
| DER1 | Lavaggio | Totaljob | amministrazione@totaljob.it |
| DER1 | AdBlue | Cacciari | amministrativo.t.sport@gmail.com |
| DER1, DLO2, DLO4 | AdBlue | Bottari | giovanna.vicini@bottari.it, spedizioni@bottari.it |
| DLO2 | Lavaggio | Francesco Colonna | francescocolonnafc@gmail.com |
| DLO4 | Lavaggio | Autolavaggio Pinguino (Nati Srl) | nati@lagrasrl.com |
| DLO5 | Lavaggio | Rokowash | rossana@studiochiaraschi.it |
| DLO5 | AdBlue | Pieffe Filtri e Batterie | plattofabio@gmail.com |
| DLZ2 | Lavaggio | Akram | aliroma786@yahoo.com |
| DLZ2 | AdBlue | Autofficina Pontina | segreteria@autofficinapontina.it |
| DVN1 | Lavaggio | Tecnowash | paolopoletti03@libero.it, tecnowasnsnc@pec.it |
| DVN1 | AdBlue | Zampieron Tiziano | t.zampi@alice.it |
| DVN1 | Metano | Gabogas (unica station a metano) | distributore.vigonza@gabogas2.it, sara@gabogas2.it |

### Portali

Ogni portale ha il suo account: **chiedi il tuo** appena puoi. Gli accessi condivisi (utente e password) sono sul sito in [Portali fornitori](/portali) (Aiuto → Siti dei fornitori): le vede solo chi gestisce il sito, dopo aver riscritto la propria password. Ogni volta resta scritto in «Chi ha fatto cosa». Le password condivise durante il passaggio di consegne vanno cambiate e poi aggiornate lì.

| Portale | A cosa serve | Come avere l'accesso |
|---|---|---|
| My Ayvens (passport.aldautomotive.it) | ★ Contratti attivi, libretti e assicurazioni, ordini in arrivo, lungo termine. Per i BT si apre il Forms | Account personale da chiedere a Graziano Sarcone |
| My Arval (my.arval.com) | Contratti Arval, reclami sui mezzi in manutenzione | Oggi è intestato a Valerio Solito: chiedi a lui |
| Telepass Business | Associazione e dissociazione targhe, Area C | Oggi è intestato a Valerio Solito: chiedi a lui |
| Europcar Business (europcar.biz) | Prenotazioni e contratti Europcar | Chiedi al titolare |
| Hertz (programma aziende) | Prenotazioni Hertz | Chiedi al titolare |
| Intranet Adecco | Tagliandi assicurativi dei lungo termine | Simona Negri |

### Note chiave

- DER1 e GLS **non compilano** form né mail: l'allineamento delle targhe è solo telefonico. Non aspettare informazioni scritte che non arriveranno.
- Ayvens è la prima scelta, Avis serve per il no-show nei picchi, Nolo Experience solo a Natale, Locauto ha il limite dei 200 km al giorno.
- Senza un account My Ayvens personale le conferme dei Forms BT non arrivano a te.
- Il file FLOTTA_AMAZON-GLS-FUEL_Q8-TELEPASS è enorme (circa 16.000 colonne nel foglio Q8): aprilo solo da PC.
- Le proroghe dei lungo termine si preparano **un anno prima** della scadenza.
- I verbali arrivati a casa del lavoratore si pagano tramite Tesoreria (Nicola Bellopede) e **poi** si addebitano all'autista: è una procedura diversa dalle multe normali (vedi [flusso multe](/vademecum/03-multe-flusso)).
- Controllo fatture: una targa riconsegnata non deve più comparire a canone il mese dopo. Aggiorna da Lista Targhe elenca le targhe **fatturate dopo la cessazione**, da contestare al noleggiatore.

### Stima costi dei mezzi ([/vehicles/costi](/vehicles/costi), Mezzi → Stima costi dei mezzi)

È la tabella che va nella mail della **stima dei costi**: per Amazon e per GLS, quanto costa ogni noleggiatore nel mese e quanti mezzi ha. La stessa tabella è anche in fondo a [Situazione per station](/dashboard#costo-flotta), in una sezione da aprire. **Copia per la mail** la prepara già pronta da incollare. Di solito si manda nell'ultima settimana del mese: il lunedì di quella settimana, alle 14, il sito lo ricorda al titolare nella campanella e sul telefono.

Come conta i mezzi che non ci sono stati tutto il mese (da dicembre 2026):

- **Ogni mezzo paga i suoi giorni**: canone del mese ÷ giorni del mese × giorni a noleggio. Un furgone riconsegnato il 15 dicembre conta 15 giorni su 31; uno arrivato il 20 ne conta 12. Sotto il numero dei mezzi c'è scritto quanti contano «in parte».
- **Arrivo** = inizio del contratto nella scheda del mezzo. **Uscita** = data di cessazione della Lista Targhe (foglio Cessati). Una riconsegna che la Lista Targhe non ha ancora registrato conta fino a fine mese: per questo conviene aggiornare la Lista prima di mandare la stima.
- **Restituito e poi tornato**: i giorni in cui non l'avevamo non si contano, si riparte dal giorno del contratto nuovo. Un mezzo che la scheda dà in flotta conta comunque, anche se la data di fine contratto è passata o è quella del noleggio di prima.
- **Spostati tra GLS e Amazon**: il mezzo costa a un appalto fino all'ultimo giorno in cui ci lavorava e all'altro dal giorno in cui arriva. Il giorno giusto è quello scritto nelle **note** del mezzo. Scrivile sempre così: `IN GLS FINO AL 22/12/2026` (la station dove stava e l'ultimo giorno), oppure `spostata da DVN1 a GLS in data 07/04/2026`. Una nota senza data («passati da GLS a DLO2») il sito non la può usare: vale il giorno in cui ha letto il cambio di station dalla Lista Targhe.
- I **sostitutivi** non contano (coprono un mezzo già contato). Un mezzo senza canone nella scheda è contato tra i mezzi ma vale zero: la tabella dice quanti sono.
- Fino a novembre 2026 la tabella contava il canone intero di chi era in flotta e niente per chi era già stato riconsegnato: il confronto tra dicembre e novembre mescola le due regole.

Gli stessi giorni, mezzo per mezzo, valgono anche per il costo dei furgoni station per station in [Quanto ci resta](/conto-economico), per il [Cruscotto](/cruscotto) e per il foglio F.O. dei [costi a fine mese](/costi/fine-mese): la regola è una sola.

### Furgoni la notte a casa ([/telematica/furgoni-casa](/telematica/furgoni-casa), solo il titolare)

Ogni sera alle 20, e di nuovo nella notte, il sito legge dai GPS dove sono i furgoni. Per le station scelte (oggi DER2 e GLS; si cambiano in [Configurazione](/config), «Furgoni la notte a casa») guarda dove ogni furgone finisce la sera e lo confronta con le **case dei lavoratori**:

- quelle segnate a mano nel sito;
- quelle prese dalle buste paga.

Si confrontano solo **via e comune**, scritti in modo uniforme: *V.le* e *Viale* sono uguali, così come maiuscole, accenti e numero civico. Non si salvano numero civico, CAP o altri dati.

**Via vicina (dal 10/12/2026):** il furgone conta come a casa anche se è parcheggiato in una **via vicina** a quella del lavoratore, entro **100 metri** (anche questo si cambia in Configurazione; 0 = solo la stessa via). Per saperlo il sito cerca le vie sulla mappa di OpenStreetMap (servizio Photon) **solo come "via, comune"**: mai numero civico, nomi o targhe. Ogni via si cerca una volta sola. Due vie sono vicine se un loro tratto sta entro il raggio: le vie che si incrociano sono a 0 m. Nella tabella delle notti, sotto il posto, c'è *via vicina: a circa N m*. Non è una misura al metro dal portone: senza civico la casa è "tutta la via".

- **Non sono casa** le officine segnate a mano e i centri autorizzati Ayvens (stessa via e stesso comune), e nemmeno i parcheggi della station.
- **Storico**: ogni notte trovata resta salvata per 24 mesi, anche quando i percorsi si cancellano (dopo 120 giorni). Ha giorno, targa, posto, di chi è la casa, chi guidava, l'ora di arrivo e l'ora di ripartenza la mattina dopo.
- **Succede spesso**: almeno 2 notti in 30 giorni oppure 3 in 90. Le notti giustificate non contano.
- **Avviso**: alle 20, o la mattina per le notti trovate dopo, nella campanella e sul telefono, solo se c'è qualcosa. Dice anche quante volte è già successo (per esempio *3ª volta in 30 giorni*).
- **Va bene, c'è un motivo** / **Confermo: era a casa**: per ogni notte, con una nota (per esempio furgone autorizzato, reperibilità). **Rimetti da guardare** torna indietro.
- **Ricontrolla tutti i giorni**: rifà il controllo su tutti i giorni che hanno ancora i percorsi. Serve dopo aver caricato o cambiato gli indirizzi; le notti già guardate restano.
- **Scarica in Excel**: un foglio per persona e uno con tutte le notti.

**Privacy.** Incrociare gli indirizzi di casa con la posizione dei furgoni è un trattamento di dati personali. Prima di usare questi dati per una contestazione, verifica con HR o il consulente due cose:

- che l'informativa ai lavoratori copra questo uso;
- che i localizzatori siano coperti da un accordo sindacale o da un'autorizzazione dell'Ispettorato del Lavoro (art. 4 dello Statuto dei lavoratori).

Gli indirizzi non escono dal sito: nessun servizio esterno di mappe. Le case di chi è uscito si cancellano 30 giorni dopo la cessazione.

### Soste del giro ([/telematica/soste](/telematica/soste), Mezzi → Dove sono i furgoni → Soste del giro, solo il titolare)

«A casa» guarda solo la sera. Qui si guardano le soste **durante il giro**, per i furgoni di GLS. Ce ne sono di due tipi:

- **vicino a casa**: almeno 20 minuti nella via di casa di **chi guidava quel furgone quel giorno**, o in una via entro 100 metri. La casa degli altri autisti non conta: lì si passa per consegnare;
- **sosta lunga**: almeno 75 minuti in un altro posto, che non è il deposito, un parcheggio o un'officina.

**È un segnale, non una colpa.** A metà giornata può essere la pausa: guarda l'ora, e apri la giornata del furgone toccando la targa.

Come fa il sito a saperlo:

- Il GPS dice dove si è fermato il furgone, ma **non dice mai chi guidava**. Lo dice il **log giornaliero** che si carica in [Carica i file GLS](/gls/file). Senza il log di quel giorno la risposta è «Non so dirlo».
- Il nome scritto nel log si confronta con le persone che il sito conosce: dipendenti dalle buste, somministrati dal file dell'agenzia. Deve avere le stesse parole, in qualunque ordine. Il nome del file **non si salva**: resta solo il collegamento alla persona. Se non la riconosce, o se due persone hanno lo stesso nome, l'uscita finisce in **Autisti che non riconosco**, con il giorno e la targa.
- Se quel giorno il furgone ha avuto **due autisti**, vale quello del giro in corso a quell'ora. Se non si capisce, la sosta resta senza nome.
- La casa si conosce **solo per i dipendenti** (via e comune, dalle buste). Dei somministrati si vedono solo le soste lunghe: nella tabella per autista hanno un trattino, non zero.
- **Il GPS non è su tutti i furgoni**: in testa alla pagina c'è scritto quante uscite vede. Chi non compare può semplicemente guidare un furgone senza GPS.

Cosa puoi fare:

- **Va bene, c'è un motivo** / **Confermo la sosta** / **Rimetti da guardare**, con una nota, come per le notti. Le giustificate restano in elenco ma non contano nei numeri. Ogni cambio resta scritto in «Chi ha fatto cosa». Una sosta già guardata resta di chi era quando l'hai guardata, anche se poi il log viene corretto: al massimo si aggiornano gli orari.
- **Autista per autista**: quante soste, quanto tempo e in quanti giorni nel mese, con lo scarico in Excel.
- Le soste si cercano ogni notte negli ultimi 7 giorni, e di nuovo ogni volta che arriva il log di GLS. Se il log arriva tardi, o correggi un nome e lo ricarichi, il sito rifà anche i giorni più vecchi, un mese per volta, finché ha i loro percorsi. Le soste restano nel sito 24 mesi, anche quando la telematica cancella i percorsi (dopo 120 giorni). Non parte nessun avviso.
- Minuti, metri e station si cambiano in [Configurazione](/config), «Soste del giro». Si possono aggiungere station Amazon, ma lì chi guidava non si sa: si trovano solo le soste lunghe, e si contano a parte da quelle di GLS.

Vale anche qui quello che è scritto sopra sulla **privacy**: prima di usare queste soste per una contestazione, verifica con HR o il consulente l'informativa ai lavoratori e l'accordo sui localizzatori.

### Telefoni e SIM ([/telefoni](/telefoni), menu Mezzi)

Il **file Wind ufficiale** del mese (fogli *Mobile Ricaricabile* = SIM, *terminali* = telefoni) dice cosa paghiamo a canone; i file **&lt;DS&gt;_GESTIONE_BYOD** delle station (e QUERY_BYOD, planning_DEVICE) dicono dove sono, a chi sono assegnati, in che stato, e PIN/PUK. In fondo alla pagina, nella riga **File Wind e file delle station**, li trascini tutti insieme: il sito abbina le SIM per numero e i telefoni per IMEI, ti fa vedere l'anteprima e, con **Salva il nuovo elenco**, sostituisce l'elenco di SIM e telefoni. Il **Censimento SIM** è un'altra cosa: è il giro di ogni sei mesi con le station, e questo caricamento non lo tocca. Se un file è protetto da password, aprilo e salvalo senza prima di trascinarlo.

- **SIM pagate, ma non sappiamo dove** (righe gialle): Wind ce le fa pagare ma nessuna station le ha scritte. Vanno cercate o fatte cessare.
- **Solo nei file delle station**: SIM o telefoni che le station hanno ma che non sono a canone Wind (cessati, restituiti, di proprietà o di altri contratti).
- **PIN e PUK ufficiali** arrivano da Wind nel file *consistenza con pin puk iccid* (protetto da password: aprilo e salvalo senza prima di trascinarlo): caricato insieme agli altri, i suoi codici e ICCID vincono su quelli dei file delle station. Se una station ha cambiato il PIN sul telefono (es. 0000) resta scritto nelle note.
- **PIN e PUK** non compaiono mai nelle tabelle né nell'Excel: li legge solo chi gestisce il sito, con **Mostra PIN e PUK**, e ogni volta resta scritto in «Chi ha fatto cosa».
- Quando più file dicono cose diverse sulla stessa SIM vale il file di gestione della station, poi i fogli per station di QUERY_BYOD, poi i riepiloghi; i fogli dei restituiti e da cessare contano per ultimi.

- **Situazione** (tabellina in alto e filtro, di base *Solo attivi*): *assegnato* e *a rotazione* come scritto nei file; *scorta* per scorta, backup, scatole e uffici; *dismesso* quando stato o note dicono rotto, spedito, restituito, smarrito, furto, batteria, da cessare o da bloccare; dove lo stato manca (DER2, DLZ2) conta l'assegnatario. Il resto è *attivo, stato non indicato*: da completare nei file delle station.
- **Comanda Wind**: se per Wind la SIM (o il noleggio del telefono) è *Attivo*, non è mai dismessa, anche se le note della station dicono il contrario.
- **Correggere a mano**: sotto il badge della situazione c'è una tendina (chi carica i file). La scelta vince sul calcolo, il badge mostra ✎, resta anche dopo un nuovo caricamento e resta scritta in «Chi ha fatto cosa»; *Dai file* la riporta al calcolo automatico.
