# Prompt per la chat che lavora in Chrome: script che scarica Bettermile dalle API

Lavori nel mio Chrome, dove sono già entrato in Bettermile. Devi scrivere, provare e consegnarmi **uno script** che scarica i giri di GLS chiedendo i dati direttamente alle API, senza cambiare pagina. Poi lo provo io e un'altra chat lo mette nel mio sito e nella mia app Android. Rispondimi in italiano semplice.

## Il problema
Oggi il nostro strumento fa come una persona: apre una pagina, aspetta, apre quella dopo. Ogni giro caricato così fa partire più richieste e la mappa. È lento (circa 2–4 secondi a giro, 4 minuti per un giorno da 61 giri) e carica il portale più del necessario. Lo script deve fare **una richiesta per ogni giro** e basta.

## Cosa sappiamo già
- Pagina: `https://backoffice.bettermile.com/` (indirizzi dopo il cancelletto). Dati: `https://bobby.gls-ecl.com`, richieste `GET` con `XMLHttpRequest`. Niente service worker, nessuna Content-Security-Policy.
- L'accesso passa da `cognito-idp.eu-central-1.amazonaws.com`: quindi probabilmente c'è un token nell'intestazione `Authorization`.
- Giri di oggi: `/api/tours?date=AAAA-MM-GG&subcontractorId=1310`
- Elenco di un giorno: `/api/activities?date=AAAA-MM-GG&subcontractorId=1310`
- Un giro con le fermate: `/api/tours/<id>`
- Prestazioni di un periodo: `/api/tourPerformance` con `dcId=112`, `from`, `to`
- Il portale mostra circa un mese. La pagina tiene in memoria le risposte già viste.

## Regole (non si toccano)
1. **Solo `GET`, solo verso `https://bobby.gls-ecl.com/api/`.** Mai modificare, creare o cancellare. Non aprire la pagina Account.
2. **Token**: lo script lo può usare, ma solo nella memoria della pagina e solo verso `bobby.gls-ecl.com`. Mai in console, nel file scaricato, nella chat, in un indirizzo, in `localStorage`, in un messaggio a un'altra finestra. Non scrivermelo nemmeno in parte: mi dici solo *dove* sta e *come si chiama* il campo. Password e token di rinnovo (refresh token) non si toccano.
3. **Con calma**: al massimo 2 richieste insieme, almeno 300 ms tra una e l'altra. Nelle prove non più di 150 richieste in tutto.
4. **Ci si ferma subito** con 401, 403, 429, un captcha o la pagina di accesso. Con un 5xx o senza risposta entro 30 secondi: un solo nuovo tentativo dopo 5 secondi, poi si annota l'errore e si va avanti; dopo 3 errori di fila ci si ferma.
5. **Mai dati personali** nel risultato: niente nomi, telefoni, vie, civici, note, email, firme, foto, IMEI, nomi degli autisti. Passa solo l'elenco chiuso di campi qui sotto; tutto il resto si scarta appena arriva.

Campi ammessi: `tourNumber, tourName, tourId, id, date, type, done, successful, total, internalId, businessType, externalId, lat, lon, postalCode, outcome, status, latestStatusChangeTimestamp, stopTimeInSeconds, closedAtTimestamp, jobIds`. Più i contenitori che servono a tenerli in ordine (per esempio `jobStatistics`, `closedWaypoints`, `address`, `coordinates`).

## Passo 1: guarda come chiede la pagina
Scrivimi una tabella con, per le tre chiamate (oggi, giorno, giro): indirizzo, parametri, **nomi** delle intestazioni che servono davvero, tempo di risposta, peso. E poi:
- dove la pagina tiene il token (nome della chiave o dell'intestazione, senza valore), quanto dura e se la pagina lo rinnova da sola;
- se la stessa chiamata funziona rifatta dallo script con `fetch` o con `XMLHttpRequest` dalla pagina di Bettermile;
- se per avere le fermate serve davvero una chiamata per giro, o se il portale ha una chiamata che dà **tutti i giri di un giorno insieme** (o un'esportazione): prova solo con quello che la pagina già usa, non provare indirizzi a caso;
- se `/api/activities` risponde anche per un giorno più vecchio di un mese (una sola prova: il 16/11/2026);
- se nelle risposte ci sono intestazioni che parlano di limiti (`ratelimit`, `retry-after`).

## Passo 2: scrivi lo script
Un file solo, `bettermile_api.js`, JavaScript semplice, senza librerie, che si incolla nella console della pagina di Bettermile o si usa come preferito. Deve funzionare anche dentro una WebView di Android (Chrome 100 o più recente), quindi niente funzioni disponibili solo nella console.

Separa bene due parti:
- **il lettore**, `creaLettoreBettermile()`, che restituisce un oggetto con:
  - `oggi(giorno)` → `{ status, body }`
  - `giorno(giorno)` → `{ status, body }`
  - `giro(tourId)` → `{ status, body }`
  - `ferma()`

  `body` contiene già solo i campi ammessi. In caso di problema: `{ status, errore }`, oppure `{ status, blocco: "login" }` se bisogna rientrare. `giorno` è `AAAA-MM-GG`. Se il token scade a metà, il lettore usa quello nuovo che la pagina si è rinnovata; se non c'è, si ferma con `blocco: "login"`.
- **la prova**, che usa il lettore: chiede quali giorni leggere (di base ieri), mostra in un riquadro sulla pagina «giorno, giro N di M, errori», ha il pulsante «Ferma» e alla fine scarica `bettermile_prova_<data>.json` con i giorni, i giri e il tempo impiegato.

Non deve dipendere da quale pagina di Bettermile è aperta, e non deve cambiare pagina.

## Passo 3: controlla che i numeri tornino
Leggi con lo script il **28/12** (35 giri) e confronta con questi numeri, già nel mio sito:

| Giorno | Giri | Consegne | Riuscite | Non riuscite | Ritiri | Ritirati |
|---|---|---|---|---|---|---|
| 28/12/2026 | 35 | 421 | 302 | 84 | 494 | 323 |
| 29/12/2026 | 61 | 3.502 | 2.976 | 343 | 375 | 215 |

Il 29/12 lo provo io con lo script finito. Se un numero non torna dimmelo, non aggiustarlo. Se nel frattempo un autista ha chiuso altre consegne, i numeri possono essere un po' più alti.

Poi provalo anche con l'accesso scaduto o assente (deve fermarsi e dirlo) e con «Ferma» premuto a metà.

## Cosa mi consegni (in uno zip, `pacchetto_script_bettermile.zip`)
1. `bettermile_api.js`, leggibile e commentato, non compresso.
2. `COME_SI_USA.md`: i passi per provarlo io, e come farne un preferito.
3. `RISPOSTE.md`: la tabella del passo 1, il confronto del passo 3, quanto ci mette per un giorno e quante richieste fa, e una sezione **«Non provato»** con tutto quello che non hai potuto verificare.
4. `esempio_risposte.json`: una risposta per tipo (oggi, giorno, giro) già passata dal filtro, con le ultime 4 cifre dei numeri di spedizione coperte.

Prima di consegnare rileggi i quattro file e controlla che dentro non ci siano token, nomi, telefoni o indirizzi. Se qualcosa non si può fare rispettando le regole, fermati e dimmelo invece di aggirarle.
