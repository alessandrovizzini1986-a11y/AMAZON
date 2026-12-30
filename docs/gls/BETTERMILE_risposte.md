# Risposte su Bettermile

Guardato in sola lettura il 30/12/2026 tra le 17:38 e le 17:43, con l'accesso già fatto. Il token non è stato letto. La pagina «Account» non è stata aperta. Nel testo non ci sono nomi, telefoni, indirizzi né numeri interi.

**In breve per chi scrive il codice**
- Si può cambiare pagina da console e la pagina chiede i dati da sola, anche per un altro giorno.
- Le richieste partono dalla pagina con `XMLHttpRequest`. Niente service worker.
- Non ci sono Content-Security-Policy né Cross-Origin-Opener-Policy.
- **Attenzione alla memoria della pagina**: se riapri una pagina vista da poco, la richiesta non parte.
- **Correzione**: i «km percorsi» non sono km di strada (vedi risposta 1).

## 1. Indirizzi delle pagine

Tutti cominciano con `https://backoffice.bettermile.com/`.

| Pagina | Dopo il cancelletto | Richiesta che parte (`https://bobby.gls-ecl.com`) |
|---|---|---|
| Giri di oggi | `#/subcontractor/gls-it/E3/statistics/live-status/tours` | `/api/tours` con `date` 2026-12-30 e `subcontractorId` 1310 |
| Giri di un giorno passato | `#/subcontractor/gls-it/E3/statistics/activities/20261215` | vedi «Attività» |
| Dettaglio di un giro | `#/subcontractor/gls-it/E3/statistics/live-status/tours/df6875f0-4c9d-42c9-8e6e-b6057774020a` (E30201 del 15/12) | `/api/tours/<id>`, `/api/v2/tours/<id>/device`, `/api/tourPerformance/<id>` |
| Attività di un giorno | `#/subcontractor/gls-it/E3/statistics/activities/20261215` | `/api/activities` e `/api/activities/rtt` con `date` 2026-12-15 e `subcontractorId`; la prima volta anche `/api/activities/summary` |
| Prestazioni di un periodo | `#/subcontractor/gls-it/E3/tour-performance` | `/api/tourPerformance` con `dcId` 112, `from`, `to` |
| Prestazioni di un giro nel periodo | `#/subcontractor/gls-it/E3/tour-performance/details/E30201/2026-12-14_2026-12-17` | `/api/tourPerformance/details` con `dcId`, `tourName`, `from`, `to` |

**La data**
- L'elenco dei giri in diretta mostra **solo oggi**. Provati senza successo: `…/live-status/tours?date=20261215` (resta su oggi), `…/live-status/20261215/tours` (pagina 404), `…/live-status/tours/20261215` (la data è presa per l'id di un giro, errore 400).
- Per un giorno passato si usa **Attività**, con la data attaccata `AAAAMMGG`. La risposta è un elenco con `tourNumber` e `tourId`: da lì si apre ogni giro.
- `…/activities` senza data porta a oggi.
- **Un giorno fuori dal mese viene cambiato in silenzio**: chiedendo `20261130` la pagina è passata da sola a `20261201`. Prima di salvare va controllato che la data della risposta sia quella chiesta.
- Nelle Prestazioni il periodo **non entra nell'indirizzo**: di base sono gli ultimi 30 giorni e si cambia dal calendario. `?from=…&to=…` nell'indirizzo non ha effetto. Nel dettaglio di un giro, invece, il periodo è nell'indirizzo e può essere un giorno solo (`2026-12-17_2026-12-17`).
- Scegliendo dal calendario un giorno solo (17/12), una richiesta dà tutti gli 86 giri di quel giorno.

**I km non sono km di strada.** Il campo è `metersDriven`. Accanto ci sono `metersDrivenAirPercentage` e `metersDrivenRoutedPercentage`. Il 17/12, su 86 giri, la parte «air» va dal 60 al 100%, di mezzo 99%; `airDistanceMetersDriven` è quasi uguale al totale. Lo leggo così: è quasi tutta distanza in linea d'aria tra un punto e l'altro, quindi **meno dei km veri**. Non usarli per i consumi o l'antifrode: per quelli valgono la telematica o i km del log. È la mia lettura dei nomi dei campi, non una spiegazione del portale.

## 2. Cambio di pagina senza toccare niente

**Sì, funziona**, cambiando solo `location.hash`:
- da E30201 a E30206 dello stesso giorno: la richiesta parte da sola, risposta 200;
- a E30201 di un altro giorno (16/12): funziona;
- da Attività del 15/12 a Attività del 16/12: funziona.

**Da sapere: la pagina tiene in memoria le risposte.** Riaprendo dopo circa mezzo minuto un giro o un giorno già visto **non è partita nessuna richiesta**. Dopo qualche minuto, per un giro, è ripartita. La durata esatta non l'ho misurata. Quindi:
- chi legge deve mettersi in ascolto **prima** di cambiare pagina e tenere le risposte già viste;
- se non arriva niente non vuol dire errore: può essere la memoria. Ricaricare la pagina la svuota, ma toglie anche chi ascolta;
- non ripetere subito la stessa pagina per riprovare.

I primi dati arrivano di solito entro 3–5 secondi.

## 3. Come chiede i dati

- Verso `bobby.gls-ecl.com`: **`XMLHttpRequest`**, dalla pagina.
- **Nessun service worker** registrato.
- `fetch` è usato solo per altro: l'accesso (`cognito-idp.eu-central-1.amazonaws.com`) e le segnalazioni d'errore.
- Agganciare `XMLHttpRequest.prototype.open` dopo il caricamento della pagina basta: ha letto tutte le risposte.
- Le richieste viste sono tutte `GET`.

## 4. Regole di sicurezza della pagina

Letto dalle intestazioni della pagina principale (stato 200, server AmazonS3 dietro CloudFront):

| Intestazione | Valore |
|---|---|
| `Content-Security-Policy` | assente |
| `Content-Security-Policy-Report-Only` | assente |
| `Cross-Origin-Opener-Policy` | assente |
| `Cross-Origin-Embedder-Policy` | assente |
| `X-Frame-Options` | assente |

Nella pagina non ci sono regole nemmeno nei `<meta>`. Quindi da qui niente impedisce a un preferito di partire o di parlare con una finestra di FleetDSP. L'apertura di quella finestra non l'ho provata.

## 5. Durata dell'accesso

**Non ancora nota.** Accesso fatto il 30/12 verso le 11:35, ora di Roma. Alle 17:43, circa sei ore dopo, **valeva ancora**, anche dopo aver ricaricato la pagina. Per buona parte del pomeriggio la scheda non chiedeva dati.

All'apertura la pagina parla con il servizio di accesso, quindi probabilmente lo rinnova da sola. Ricontrollo il 31/12 alle 8:30 e aggiorno questa riga.

## 6. Forma dei numeri (15 dicembre)

Coperte le ultime quattro cifre del numero. Lettere, lunghezza e finale sono quelli veri; non ci sono spazi.

| Giro | Consegne | Ritiri |
|---|---|---|
| E30201 | `L166363XXXX`, `V366143XXXX`, `WW01913XXXX` | `MA966004XXXXE3`, `WW926230XXXXE3`, `UR966004XXXXE3` |
| E30521 | `WW01909XXXX`, `E326046XXXX`, `L126411XXXX` | `AK966004XXXXE3`, `E3966016XXXXE3`, `E3966016XXXXE3` |

- **Consegna**: 2 caratteri di sigla + 9 cifre, 11 in tutto.
- **Ritiro**: 2 caratteri di sigla + 10 cifre + 2 caratteri finali, 14 in tutto.
- Su 550 numeri di 5 giri (509 consegne e 41 ritiri) la forma è sempre questa. Il finale dei 41 ritiri è sempre `E3`.
- **Per il codice del sito**: il ritiro ha la stessa forma che `lettoriTxt.ts` accetta per `n_ritiro`. La consegna ha la stessa forma di `sig` (2) + `sped` (fino a 9 cifre) della stampa PDX, che però ha uno spazio in mezzo e potrebbe aver perso gli zeri davanti (qui ci sono numeri come `WW` + `01913…`). Che i numeri siano **gli stessi** va ancora provato con le stampe del 15/12 in archivio.

## 7. Una risposta d'esempio

`/api/tours/<id>` del giro E30201 del 15/12, ridotta a una consegna e un ritiro. È anche nel file `esempio_giro_senza_dati_personali.json`.

- `<tolto>` = testo tolto, `<id>` = codice interno, `0` in `geocoderRawId`, `geocoderNormId`, `gaId` e `sequenceId` = numero tolto (i primi tre identificano un indirizzo).
- Le coordinate sono arrotondate a due decimali; quelle vere ne hanno di più.
- In `physicalProperties` il campo `property` vale `quantity`, `volume` o `weight`.
- **Gli orari con la Z sono in ora UTC**: 11:44Z sono le 12:44 di Roma. Fanno eccezione `earliest` e `latest`, che sono in ora locale.
- `/api/activities` porta anche nome dell'autista e IMEI (`appUser`, `deviceImei`): da scartare subito in lettura.

```json
{
 "internalDepotId": "<tolto>",
 "jobStatistics": [
  {
   "type": "DELIVERY",
   "done": 70,
   "successful": 70,
   "total": 70
  },
  {
   "type": "PICKUP",
   "done": 11,
   "successful": 11,
   "total": 11
  }
 ],
 "closedWaypoints": [
  {
   "id": "<id>",
   "assignedId": null,
   "jobIds": [
    "<id>"
   ],
   "jobIdentifiers": [
    {
     "internalId": "<id>",
     "externalId": "L166363XXXX"
    }
   ],
   "address": {
    "street": "<tolto>",
    "streetNumber": "<tolto>",
    "locality": "<tolto>",
    "subLocality": null,
    "postalCode": "<tolto>",
    "country": "IT",
    "coordinates": [
     {
      "type": "ROOFTOP",
      "lat": 44.54,
      "lon": 11.36
     }
    ],
    "handoverLocationCoordinates": [],
    "geocoderRawId": 0,
    "geocoderNormId": 0,
    "gaId": 0
   },
   "routeCoordinates": null,
   "status": "CONFIRMED",
   "sequenceError": null,
   "stopTimeInSeconds": 132,
   "eta": null,
   "closedAtTimestamp": "2026-12-15T11:44:42.507Z",
   "timeFrame": null,
   "timeFrameConflicts": [],
   "priorityGroup": null,
   "type": "GENERATED"
  },
  {
   "id": "<id>",
   "assignedId": null,
   "jobIds": [
    "<id>"
   ],
   "jobIdentifiers": [
    {
     "internalId": "<id>",
     "externalId": "MA966004XXXXE3"
    }
   ],
   "address": {
    "street": "<tolto>",
    "streetNumber": "<tolto>",
    "locality": "<tolto>",
    "subLocality": null,
    "postalCode": "<tolto>",
    "country": "IT",
    "coordinates": [
     {
      "type": "ROOFTOP",
      "lat": 44.54,
      "lon": 11.35
     }
    ],
    "handoverLocationCoordinates": [],
    "geocoderRawId": 0,
    "geocoderNormId": 0,
    "gaId": 0
   },
   "routeCoordinates": null,
   "status": "CONFIRMED",
   "sequenceError": null,
   "stopTimeInSeconds": 132,
   "eta": null,
   "closedAtTimestamp": "2026-12-15T13:16:53.664Z",
   "timeFrame": {
    "id": "<id>",
    "earliest": "14:00:00",
    "latest": "18:00:00",
    "timezone": "Europe/Rome",
    "origin": "EXTERNAL"
   },
   "timeFrameConflicts": [],
   "priorityGroup": null,
   "type": "GENERATED"
  }
 ],
 "assignments": [
  "<tolto>"
 ],
 "lastOnlineGenerated": "2026-12-15T15:47:08.192687Z",
 "destination": {
  "address": {
   "street": "<tolto>",
   "streetNumber": "<tolto>",
   "locality": "<tolto>",
   "subLocality": null,
   "postalCode": "<tolto>",
   "country": "IT",
   "coordinates": [
    {
     "type": "STREET",
     "lat": 44.56,
     "lon": 11.38
    },
    {
     "type": "ROOFTOP",
     "lat": 44.56,
     "lon": 11.38
    }
   ]
  },
  "eta": "2026-12-15T16:02:12Z"
 },
 "openWaypoints": [],
 "modifiers": [],
 "sequenceId": 0,
 "mode": "REGULAR",
 "appConfig": {
  "geoMotionTrackingEnabled": false,
  "driverNotesEnabled": false,
  "showLinkedDevicesEnabled": false,
  "directNavigationAllowed": false,
  "pingFrequencyByProximity": {
   "enabled": false,
   "distanceInMeters": 500,
   "frequencyInSeconds": 15
  }
 },
 "vehicleProfile": "CAR",
 "startTime": "2026-12-15T08:30:00Z",
 "optimizationPotential": null,
 "jobs": [
  {
   "internalId": "<id>",
   "externalId": "L166363XXXX",
   "type": "DELIVERY",
   "businessType": "PRIVATE",
   "phone": "<tolto>",
   "contactNames": [
    "<tolto>"
   ],
   "originatorContactNames": [],
   "contactHints": [],
   "consigneeHint": null,
   "address": {
    "street": "<tolto>",
    "streetNumber": "<tolto>",
    "locality": "<tolto>",
    "subLocality": null,
    "postalCode": "<tolto>",
    "country": "IT",
    "coordinates": [
     {
      "type": "ROOFTOP",
      "lat": 44.54,
      "lon": 11.36
     }
    ],
    "geocoderRawId": 0,
    "geocoderNormId": 0,
    "gaId": 0
   },
   "originalAddress": {
    "street": "<tolto>",
    "streetNumber": null,
    "locality": "<tolto>",
    "subLocality": null,
    "postalCode": "<tolto>",
    "country": "IT",
    "coordinates": []
   },
   "navigationAddress": {
    "street": "<tolto>",
    "streetNumber": "<tolto>",
    "locality": "<tolto>",
    "subLocality": null,
    "postalCode": "<tolto>",
    "country": "IT",
    "coordinates": [
     {
      "type": "ROOFTOP",
      "lat": 44.54,
      "lon": 11.36
     }
    ],
    "geocoderRawId": 0,
    "geocoderNormId": 0,
    "gaId": 0
   },
   "redirectOriginalAddress": null,
   "outForDeliveryScanTime": null,
   "outcome": "SUCCESS",
   "outcomeMessage": "",
   "state": "PROCESSED",
   "physicalProperties": [
    {
     "property": "<tolto>",
     "value": 1
    },
    {
     "property": "<tolto>",
     "value": 100
    }
   ],
   "services": [
    {
     "acronym": "31",
     "description": ""
    }
   ],
   "timeFrames": [],
   "priorityGroup": null,
   "assignedWaypointId": null,
   "isTracked": false,
   "source": "APP2APP_SCAN",
   "latestStatusChangeTimestamp": "2026-12-15T11:44:42.507Z",
   "outcomeDetails": null
  },
  {
   "internalId": "<id>",
   "externalId": "MA966004XXXXE3",
   "type": "PICKUP",
   "businessType": "BUSINESS",
   "phone": "<tolto>",
   "contactNames": [
    "<tolto>"
   ],
   "originatorContactNames": [],
   "contactHints": [],
   "consigneeHint": null,
   "address": {
    "street": "<tolto>",
    "streetNumber": "<tolto>",
    "locality": "<tolto>",
    "subLocality": null,
    "postalCode": "<tolto>",
    "country": "IT",
    "coordinates": [
     {
      "type": "ROOFTOP",
      "lat": 44.54,
      "lon": 11.35
     }
    ],
    "geocoderRawId": 0,
    "geocoderNormId": 0,
    "gaId": 0
   },
   "originalAddress": {
    "street": "<tolto>",
    "streetNumber": null,
    "locality": "<tolto>",
    "subLocality": null,
    "postalCode": "<tolto>",
    "country": "IT",
    "coordinates": []
   },
   "navigationAddress": {
    "street": "<tolto>",
    "streetNumber": "<tolto>",
    "locality": "<tolto>",
    "subLocality": null,
    "postalCode": "<tolto>",
    "country": "IT",
    "coordinates": [
     {
      "type": "ROOFTOP",
      "lat": 44.54,
      "lon": 11.35
     }
    ],
    "geocoderRawId": 0,
    "geocoderNormId": 0,
    "gaId": 0
   },
   "redirectOriginalAddress": null,
   "outForDeliveryScanTime": null,
   "outcome": "SUCCESS",
   "outcomeMessage": "",
   "state": "PROCESSED",
   "physicalProperties": [
    {
     "property": "<tolto>",
     "value": 3
    },
    {
     "property": "<tolto>",
     "value": 30000
    }
   ],
   "services": [
    {
     "acronym": "26",
     "description": "<tolto>"
    }
   ],
   "timeFrames": [
    {
     "id": "<id>",
     "earliest": "14:00:00",
     "latest": "18:00:00",
     "timezone": "Europe/Rome",
     "origin": "EXTERNAL"
    }
   ],
   "priorityGroup": null,
   "assignedWaypointId": null,
   "isTracked": false,
   "source": "APP2APP_SCAN",
   "latestStatusChangeTimestamp": "2026-12-15T13:16:53.664Z",
   "outcomeDetails": null
  }
 ],
 "unassignedWaypoints": [],
 "tourName": "E30201",
 "waypointStatistics": {
  "done": 64,
  "total": 64
 },
 "rttCategory": null,
 "sequenceFidelity": 0.16145833333333331,
 "assignmentValue": "<tolto>",
 "tenantId": "gls-it",
 "generatedAt": {
  "position": {
   "lat": 44.54,
   "lon": 11.37
  },
  "time": "2026-12-15T15:47:08.195502Z",
  "positionSource": "PREVIOUS_SEQUENCE_POSITION"
 },
 "estimatedTourEnd": "2026-12-15T16:02:12Z",
 "trackedParcelsOnTourCount": 0,
 "activeAlerts": [],
 "username": "<tolto>"
}
```
