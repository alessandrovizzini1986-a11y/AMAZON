# Prompt da incollare in Claude Code (repo FleetDSP)

> Copia tutto il blocco qui sotto in Claude Code, dopo aver copiato la cartella del kit nella root del repo come `kit-incentivi-peak/`.

---

Ciao. Devi aggiungere a FleetDSP gli **incentivi Peak di Amazon** (P1 rotte idonee + P2 rotte incrementali): il sito deve
calcolarli da solo, verificarli contro quanto Amazon ha pagato in fattura e far scaricare un Excel con tutte le formule.
Tutto il materiale è in `kit-incentivi-peak/`. Leggi PRIMA, in quest'ordine: `README.md`, `docs/REGOLE_INCENTIVI.md`,
`docs/SPEC_MODULO.md`, `docs/EXCEL.md`, `docs/CONTROLLI_E_STRESS_TEST.md`, `prisma/incentivi_peak.prisma`,
`src/lib/incentivi-peak/*.ts`, `tests/*.ts`, e apri `esempio/Incentivi_Peak_2026_esempio.xlsx` per vedere il risultato atteso.

**Prima di tutto studia il sito.** Leggi `prisma/schema.prisma`, la struttura delle pagine, i moduli già fatti (fatture, fatturato e
forecast, sync del portale, costo per pacco, driver, mezzi, dashboard), i componenti, lo stile e i permessi. Tu conosci il codice:
sei tu che decidi come integrare questi dati nella struttura esistente.

**Come voglio il sito (vale più di tutto il resto del kit).** FleetDSP è un sistema unico, connesso e intelligente: nessun dato
deve restare chiuso in una pagina e nessun dato va caricato due volte. Gli incentivi devono usare in automatico quello che il sito
ha già: le righe delle fatture settimanali (rotte per giorno, DS e servizio), lo stato delle fatture (in revisione, riemesse),
le fatture "Incentivo stagionale" (pagato), l'ultimo forecast Amazon, le rotte del portale. Le fatture sono già tutte nel sito:
non chiedere di caricarle di nuovo. A loro volta gli incentivi devono comparire dove servono: nel fatturato e nella previsione
ricavi (riga separata, per mese di calendario e settimana ISO), nelle fatture (badge verificato/da contestare, avviso "fattura
settimanale forse incompleta" quando Amazon conta più rotte di noi), nel costo per pacco e margini, nella scheda driver (rotte
fatte nel peak, nomi ok), nei mezzi (rotta massima vs mezzi disponibili), in dashboard. Il sito deve "ragionare" e avvisare da
solo: ricorso in scadenza, fattura incentivo mancante, pagato in più o in meno, P1 non pagato, settimana in corso a poche rotte
da un cambio di livello (vale migliaia di euro), giorni con CR sotto 100%, servizi nuovi in fattura non classificati.
Periodi: settimane Amazon (dom-sab, come le fatture), mesi di calendario e settimane ISO.

Il kit (schema Prisma, pagine, nomi) è una **proposta**. Restano obbligatori solo: la libreria `src/lib/incentivi-peak` con i suoi
test (regole e golden test sulle fatture reali), le regole di `docs/REGOLE_INCENTIVI.md`, l'Excel con formule vive e le sue regole
di forma (`docs/EXCEL.md`), il pannello stress test con controlli e dati mancanti (`docs/CONTROLLI_E_STRESS_TEST.md`),
"mai cancellare per assenza" e nessun numero inventato (se manca un dato, il sito lo dice).

Lavora così, fermandoti dove indicato:

1. **Ricognizione (fermati e mostrami il risultato).** Dimmi:
   (a) dove sono le righe delle fatture settimanali (campi DS, data servizio, descrizione, quantità, numero, stato) e come
       riconosci una fattura in revisione o riemessa con importo diverso;
   (b) dove sono le fatture "Incentivo stagionale" e se hai la **data di emissione** (serve per la scadenza del ricorso);
   (c) dove sono i forecast PROF next/same e come prendi sempre l'ultimo emesso;
   (d) se il sync del portale porta già rotte per giorno/DS/tipo servizio e la Capacity Reliability; se la CR non c'è, proponi
       come averla (portale o inserimento manuale ADMIN);
   (e) quale test runner usa il repo e se c'è già una libreria xlsx che scrive formule e commenti (il kit usa exceljs);
   (f) una **mappa delle connessioni**: per ogni modulo/pagina esistente cosa riceve dagli incentivi e cosa dà, con priorità
       (parti da `docs/SPEC_MODULO.md`, ma correggila sul codice vero);
   (g) il piano di integrazione (cosa crei, cosa estendi, cosa riusi), anche diverso dal kit se è meglio.
   Non scrivere codice finché non ti confermo.
2. **Libreria e test.** Copia `kit-incentivi-peak/src/lib/incentivi-peak/` in `src/lib/incentivi-peak/`, test e fixture in
   `tests/incentivi-peak/`. Se nel repo esiste già `src/lib/costo-pacco/periods.ts`, importa da lì e cancella `periodi.ts`.
   Adatta solo import e percorsi. Falli passare con il runner del repo. Non cambiare le regole di calcolo: se pensi che una sia
   sbagliata, dimmelo con i numeri.
3. **Database.** Aggiungi i modelli che servono (proposta in `prisma/incentivi_peak.prisma`), seed della stagione con `PEAK_2026`.
   Mostrami l'SQL della migrazione prima di applicarla.
4. **Adapter** dai dati del sito agli input della libreria: `rotteDaFatture`, `rotteDaForecast`, rotte del portale, `CrGiorno`,
   `FatturaIncentivo` (con data di emissione), `settimaneProvvisorie`, `consuntivoFinoA`. Test su dati finti.
5. **Pagina, Excel e collegamenti** secondo il piano confermato: pagina Incentivi Peak (KPI, verifica, calcolo, previsione,
   pannello stress test, impostazioni ADMIN, stato dei ricorsi), pulsante "Scarica Excel" (`costruisciExcel` con `stressTest`,
   tracciabilità e dati mancanti), poi tutte le connessioni ad alta priorità e gli avvisi in dashboard e nelle schede.
6. **Verifica con i dati veri del DB.** Mostrami la tabella pagato vs calcolato per wk41–wk44 e oltre. Attesi: wk41 P2 15.817
   contro 15.820 pagato; wk42 P2 7.893 contro 7.893 e P1 30.428 contro 30.397 (+ DVN5 564, DVN6 144); wk43 con le settimanali
   riemesse deve avvicinarsi al pagato 35.797 (se resta 32.223 il DB ha ancora le versioni in revisione: dimmelo). Apri l'Excel
   scaricato in Excel (o LibreOffice con ricalcolo forzato) e controlla che il foglio Controlli sia tutto OK e che i totali coincidano
   con la pagina.
7. **Chiusura.** Elenco file creati/modificati, come si usa (3 righe per la stagista), stress test sui dati veri (tabella scenari),
   cosa resta aperto e la lista secca dei dati mancanti.

Regole: rispondi in italiano; niente segreti nei log o nei commit; non modificare la logica dei moduli esistenti oltre a quanto
serve per leggere i dati e mostrare gli incentivi; chiedi prima di installare dipendenze diverse da exceljs, vitest e tsx.
