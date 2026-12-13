# Prompt: un solo preferito Amazon, pagina unica "Dati Amazon", rotte contro forecast «mele con mele»

Richieste del titolare dell'11 e del 13/12/2026. Usare questo testo per rifare o correggere il lavoro.

## 1. Un solo preferito, una sola pagina

- Sul sito c'erano più preferiti per il portale Amazon (Estrattore FleetDSP, Esploratore portale, Giro portale; più il preferito
  delle fatture tenuto solo nel browser). **Ne resta uno solo, «FleetDSP – Giro portale», che scarica tutto**: pacchi, DNR, rotte,
  qualità e sicurezza, rotte di oggi e **fatture nuove** (mai quelle in revisione da Amazon).
- Il preferito fa solo da ponte (GET su percorsi permessi, una lettura ogni 1,5 s, si ferma a captcha/403/login). Ha una versione:
  la finestra del giro la chiede all'inizio e, se il preferito è vecchio, dice di rifarlo. I percorsi di Harmony e del piano mensile
  sono già permessi, così quando il giro li leggerà il preferito non va rifatto.
- Le fatture del giro si leggono nella finestra del sito con lo stesso lettore di Fatture → Importa (il PDF non si conserva), si
  registrano «da incollare in fatt_2026» e in Fatture → Importa compaiono nel riquadro «Arrivate dal giro del portale» con
  Scarica Excel e Copia righe (che le segnano esportate).
- **Una sola pagina per i dati Amazon**: Soldi → Amazon → **Dati Amazon** (`/portale-amazon`). In ordine: il giro di oggi con il
  preferito; «Cosa c'è nel sito» (per ogni dato: dal, al, righe, dove si usa); i recap (link alle pagine che usano i dati,
  solo quelle che l'utente può aprire); rotte contro forecast; dati in scadenza ed errori; in fondo, per il super admin, il
  caricamento di un vecchio file dell'estrattore. `/costo-pacco/importa` porta qui.

## 2. Rotte contro forecast: mele con mele

- **Non confrontare giorni senza dati.** Se il lunedì le rotte scaricate arrivano fino a domenica, il forecast si prende solo di
  domenica: mai il forecast di giorni (o di station) per cui le rotte non ci sono ancora. Altrimenti il lunedì esce «sotto del
  90%», che non è vero.
- Un giorno conta per una station solo se le rotte di quel giorno per quella station sono scaricate (giorni chiusi). Oggi (giro
  delle 14, rotte provvisorie) sta **su una riga a parte** e non entra nel totale: a metà giornata le rotte same day non sono
  ancora partite.
- In alto il **totale**: rotte contro forecast negli stessi giorni, delta in valore e in %, con scritto quali giorni sono confrontati.
- Con un **interruttore** (apri/chiudi) sotto compare la tabella **station per station** con, per ognuna, il delta rotte – forecast
  in valore assoluto e in %: **next day**, **same day**, **MFN pickup**, e il totale.
- Tipi di rotta: si usa la stessa classificazione del file forecast (`service_type_scheduling` → classe): SD_* = same day,
  ND_SWA (MFN Pickup – Large Full Van) = MFN pickup, gli altri ND_* = next day. I tipi del portale hanno gli stessi nomi;
  un tipo mai visto nel forecast va nel next day, salvo i nomi «Sameday»/«Multi-Use» (same) e «MFN»/«Pickup» (MFN).
- Come si conta una rotta: **come la paga Amazon** (verificato il 13/12/2026 sulle fatture della settimana 29/11–04/12: next day
  2.931 rotte dal portale contro 2.932 fatturate, MFN 71 = 71). Next day = rotte (non driver) con più di `portale.sogliaPacchi`
  (10) pacchi consegnati, cargo bike 2 blocchi = 1 rotta; MFN pickup = ogni rotta con un driver (i pickup non consegnano pacchi);
  same day = rotte del ciclo del mattino (partenza prima delle 12) più il maggiore dei due cicli del pomeriggio (B = Multi-Use,
  C = Sameday del pomeriggio), cioè A + max(B, C) come fatture e forecast. Contare i driver distinti dava il 10% in meno.
  Oggi (provvisorio): rotte già assegnate, senza soglia di pacchi. Forecast: ultima versione per station e giorno
  (`statoAlla` → `giorni`): next = nd − swa, MFN = swa, same = sdA + max(sdB, sdC). La somma dei tre è `rotteGiorno`, la stessa
  della pagina Forecast.
- DS come in fattura: DLZ3 in DLZ2, DVN5 e DVN6 in DVN1 (`dsAmazon`).

## 3. Se per giorni nessuno apre il sito

Il sito non entra da solo nel portale Amazon: servono la sessione e il 2FA di chi è loggato, e il titolare non vuole un agente
sul PC. Il dato arriva solo con il giro (preferito premuto sul portale). Se per qualche giorno nessuno lo fa, il giro dopo
recupera tutto quello che il portale tiene ancora (rotte 92 giorni, driver 53 settimane, fatture sempre): si perdono solo le
rotte provvisorie «di oggi» dei giorni saltati, che vengono comunque sostituite da quelle definitive. Promemoria: alle 14
(campanella e telefono) a super admin e Sara; la sera, se l'ultimo giro ha 7 giorni o più; semaforo oltre 14 giorni.
