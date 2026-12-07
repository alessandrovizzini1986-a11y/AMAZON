# Note per le sessioni di lavoro

## Ogni mese: buste paga (LUL)

Quando il titolare carica i PDF delle buste del mese (SIC per station, GLS) e il file HR dell'organico:

1. Aggiorna i dati del sito: Buste paga (mese della busta), Assenze e infortuni (mese di lavoro, cioè il mese prima per i SIC), organico (`OrganicoPersona`, versione = mese del file). In `PersonaleAssenzaPersona` (SIC) salva **tutte** le persone, anche chi non ha assenze (serve `ggLavorati` = rotte al Costo per rotta), e anche `eventiMalattia`: gli eventi di malattia del mese contati dal calendario del LUL (giorni di malattia di fila = un evento; riposi e festivi in mezzo non lo spezzano). Serve al Costo della malattia: i primi 3 giorni di ogni evento li paga l'azienda. Salva in `BustaCostoPersona` (SIC) le competenze di ogni busta per persona, per categoria (le categorie di `src/domain/personale/buste.ts`), e la quota TFR: servono al Costo per rotta nei mesi senza report payroll. Carica anche `BustaLavoroPersona` (ore per voce del mese di lavoro, dal calendario e dalle voci di straordinario della busta): serve al confronto tracking–buste. Le ore del tracking (`TrackingPersonaMese`) le salva il sito da solo quando il titolare esegue Presenze → Fine mese.
2. **Restituisci sempre il PDF di DER1 senza la busta del titolare** (calendario e cedolino, di solito 3 pagine). Chiedi a lui il codice fiscale se non lo hai nella conversazione: non va scritto nel repo.
3. I PDF, i testi estratti e i file con nomi o codici fiscali restano fuori dal repo.
4. **Restituisci anche i cedolini SIC e STD ripuliti** (GLS non serve), uno zip con un PDF per station: `python3 scripts/pulisci_cedolini.py USCITA.pdf ENTRATA.pdf` (serve `pip install pymupdf`). Per DER1 aggiungi `--togli-cf <codice fiscale del titolare>`. Nomi dei file: `LUL_<MESE>_<STATION>_redacted.pdf`. Dopo, controlla che nel testo dei PDF non restino codici fiscali, IBAN, "sindacal", "pignoramento", "Addizionale": lo script toglie il testo davvero, non lo copre soltanto. Netto e IRPEF restano visibili, per scelta del titolare. Per gli STD (cedolini dell'agenzia) le regole sono state estese per analogia con i SIC, senza un esempio ripulito a mano: nomi `LUL_STD_<MESE>_<STATION>_redacted.pdf`.

## Ogni mese: file dei somministrati (Query STD-SL)

Il titolare carica da solo in Buste paga → "Somministrati STD" il file dell'agenzia "Query STD-SL al <data>" (tabella `StdContratto`, versione = data nel nome del file). Il sito tiene solo CDC 5569 (Amazon) e 5565 con progetto "GLS - Servizi di distribuzione Bologna", e non salva codici fiscali, indirizzi, email o cellulari. La stima STD in Costi usa le tariffe dell'ADIT. Il costo orario del file (colonna "Costo", uguale allo Standard dell'ADIT: 20,86 €/h a ottobre 2026; la colonna "Tariffa", circa +8%, non è quella fatturata) fa da campanello: se il file è più recente dell'ADIT e il costo più diffuso tra gli Amazon si scosta di oltre l'1% dallo Standard, tutte le tariffe a ore si spostano della stessa percentuale (`adeguaTariffe` in `src/domain/personale/std.ts`) e Costi → Fine mese lo segnala.

## Ogni mese: report "Costi del personale PS" (payroll)

Il file contiene Amazon (CDC 5569) e GLS (CDC 5565). Le voci di carenza e integrazione (componente `CARENZA_INTEGR`) alimentano la pagina Personale → Costo della malattia (`/personale-malattia`): più mesi di payroll sono caricati, più la classifica è completa. Tutto il payroll per persona alimenta anche Personale → Costo per rotta (`/personale-rotta`): un mese di lavoro è completo quando ci sono il suo payroll e quello del mese dopo (che porta le voci variabili). Amazon va in `PayrollRiga` (Costi → Consuntivo), con la station presa dall'anagrafica dei costi e, per chi manca, dall'organico HR. GLS va in `PayrollGlsRiga` (la pagina Costi GLS lo usa senza ricaricare il file). Dopo ogni report nuovo ricontrolla i coefficienti di `src/domain/personale/buste.ts` (stima del costo in Buste paga) contro il costo vero.

## Ogni mese: consuntivo contabile (file "FO PER VALERIO" / "Outsourcing SOLITO")

Il titolare lo carica da solo in Fatture Amazon → Rimborsi → "Carica consuntivo contabile" (foglio `Outsourcing` o `SOLITO`). Il sito salva in `ConsuntivoRiga` tutte le voci di Amazon (CDC 5569, per DS) e GLS (CDC 5565): somme per mese, tipologia di costo e fornitore, senza note e senza nomi di dipendenti. I gruppi (personale SIC, STD, furgoni, danni, carburante…) sono in `src/domain/consuntivo/completo.ts`. Il Cruscotto usa questi costi per il personale e i furgoni per rotta; dove un mese manca vale la stima di Costi. Carburante, pedaggi e parcheggi vanno anche in `CostoConsuntivo` (Rimborsi). Attenzione all'anno: "09_26_…" è il 2026; se il nome non ha l'anno il sito chiede di confermarlo. I file restano fuori dal repo.

## Compliance Tool (`/compliance`)

Registro dei documenti da caricare sul portale esterno Compliance Tool (SD Worx, per Amazon). Il sito **non** si collega al portale e non conserva documenti: si segna chi ha caricato cosa. Anagrafica dei folder e stato iniziale sono in `src/domain/compliance/seed.ts` (letti dal portale il 27/11/2026, senza un secondo controllo: da una sessione cloud non c'è un browser in cui il titolare possa fare il login). Nel codice ci sono solo i ruoli ("Referente PS", …): i nomi veri dei referenti e i fac-simile del portale stanno nel database, non nel repo. Ruolo `COMPLIANCE` = vede solo `/compliance`. I cedolini ripuliti per i folder LUL non stanno nel sito: li prepara la sessione ogni mese (vedi sopra) e li consegna in chat.

## Ogni mese: controllo dello straordinario forfettizzato

Alcuni lavoratori (dispatcher e impiegati Amazon, coordinatori e autisti GLS) hanno lo **straordinario a forfait**: una cifra fissa al mese che copre gli straordinari, fatti o non fatti. In busta **non devono avere straordinari pagati**, né in Amazon né in GLS; le ore possono comparire nel LUL, ma non devono diventare soldi. Chi ha il forfait e di quanto è scritto nel file HR "DASH" (foglio SIC ATTIVI, colonna "STRAO A FORFAIT"): il file lo dà il titolare e resta fuori dal repo. A ogni caricamento delle buste: incrocia quell'elenco con le voci di straordinario pagate e segnala al titolare chi ne ha.

## Ogni mese: case dei lavoratori per la telematica

Per le station in AppConfig `telematica.case.station` (oggi DER2 e GLS), dalle buste del mese aggiorna `CasaLavoratore`. Salva solo **via e comune**: usa `luogoDaIndirizzo` di `src/domain/telematicaCase.ts`, senza civico né CAP. La chiave è `SIC:<codice busta>` o `STD:<matricola>`, la fonte è `BUSTA`. Chi non c'è più va segnato `cessatoIl`. Poi, in `/telematica/furgoni-casa`, il titolare può premere "Ricalcola". Gli indirizzi della "Query STD-SL" dell'agenzia sono quelli del posto di lavoro, non di casa: non usarli.

## Da ricordare alle prossime buste

- **Buste di dicembre 2026 (SIC DER1):** nella busta di novembre un lavoratore di DER1 ha il saldo ROL a circa −63 ore (è l'unico saldo ROL così negativo della station). Il titolare ha chiesto a payroll di rettificare scambiando ROL e ferie, per avere un saldo meno negativo. Quando arriva la busta di dicembre controlla quella persona: saldo ROL e ferie prima e dopo, e dillo al titolare. Il nome è nella conversazione e nel database, non qui.
- **Tredicesime (in arrivo il 15/12/2026):** non servono per il Compliance Tool (nessun LUL da ripulire). Vanno caricate comunque nel sito, tenute distinte dalla busta ordinaria di dicembre: il costo stimato conta già il rateo di 13ª ogni mese, quindi la tredicesima pagata non va sommata un'altra volta al costo di dicembre. Controlli utili: tutti i presenti in organico l'hanno ricevuta; importo in linea con i mesi lavorati e con il part-time; confronto con il rateo di 13ª usato nei coefficienti di `src/domain/personale/buste.ts`.

## Richieste di modifica dal sito

Il titolare può chiedere modifiche nella chat dell'assistente (✦ Chiedi): finiscono nella tabella `RichiestaSviluppo` (allegati in `RichiestaSviluppoAllegato`), visibili in `/richieste`. Non arrivano da sole: quando il titolare scrive "guarda le richieste dal sito", leggile da Neon (solo quelle con stato `NUOVA` o `IN_LAVORO`, allegati compresi; quelle `DA_APPROVARE` no: sono di altri utenti, come Sara, e aspettano che il titolare le approvi in `/richieste`; chi può chiederle è in AppConfig `richieste.utenti`), mettile `IN_LAVORO`, lavorale come una richiesta normale e alla fine aggiorna `stato` (`FATTA` o `SCARTATA`), `risposta` (in italiano semplice: cosa è cambiato o perché no) e `pr` (link alla pull request).
