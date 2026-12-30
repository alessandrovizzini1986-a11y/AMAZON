# Prompt per Claude Code: GLS a giro con Bettermile, mappa delle zone di E3, zona o persona

Scritto il 30/12/2026 dopo una scansione in sola lettura del portale. I numeri qui sotto sono misurati, non stimati; dove una cosa non è stata provata c'è scritto.

---

## 1. Cosa ti chiedo

Lavori sul sito FleetDSP (repo AMAZON). Prima di scrivere codice leggi `CLAUDE.md`, `docs/gls/SPECIFICA.md`, `docs/gls/MANDATI_E3_formato.md`, `docs/ux-guida/CARTA_TESTI.md`.

1. **Valuta i dati di Bettermile** (il portale GLS dei giri in corso) e dimmi quali conviene prendere ogni giorno, così anche GLS va «a giro» come Amazon e Q8.
2. **Costruisci la mappa delle zone di E3**: poligoni definiti, che si accendono al passaggio con nome o codice, e al tocco aprono tutto quello che sappiamo di quella zona.
3. **Dimmi se il problema è la zona o la persona**, con un calcolo onesto che sa anche dire «non si può dire».
4. **Confronta i dati live con il mandato ufficiale** del giorno dopo.
5. **Integra tu questo prompt**: in base ai dati che il sito ha già e a quello che sai del progetto, completa, correggi e collega tutto, così che ogni cosa sia connessa e logicamente integrata, **telematica compresa**. Se qui sotto propongo una tabella o una regola che c'è già, usa quella che c'è.

Prima consegna: un piano breve con cosa prendi, cosa scarti, cosa esiste già, le fasi e le domande che restano. Poi parti dalla fase 1.

## 2. La regola del codice E3

In Bettermile il palmare (PDA) è preceduto dal codice della station: **E3 + PDA**. `E30201` = PDA 201 = `MandatoRiga.pda` 201.

- `pda = Number(tourNumber.slice(2))`, solo se comincia per `E3`. Gli altri codici non si indovinano.
- Chiave di aggancio: **data + PDA**.
- Provata su tre giorni: 88 giri su 88 il 10/12, 87 su 87 il 15/12, 86 su 86 il 17/12 trovati nel mandato. Nel mandato in più solo PDA con zero o poche consegne (273 e 414).

## 3. Cosa c'è nel portale

`https://backoffice.bettermile.com/#/subcontractor/gls-it/E3/…`; i dati arrivano da `https://bobby.gls-ecl.com/api/…`, solo richieste GET.

| Pagina | Indirizzo dei dati | Cosa dà | Serve? |
|---|---|---|---|
| Giri in corso | `/api/tours?date&subcontractorId`, `/api/statistics` | giri del giorno, fermate fatte e totali, servizi non riusciti, partenza, ora di arrivo stimata | **Sì**, live |
| Dettaglio di un giro | `/api/tours/<id>` (circa 150 KB) | ogni fermata con coordinate, ora, esito, tempo di sosta calcolato, privato o azienda, servizi, colli, peso | **Sì**, è il cuore |
| Ultima posizione | `/api/tourLocationHistory/<id>` | una sola posizione, l'ultima. Non è una traccia | Solo live |
| Attività | `/api/activities?date&subcontractorId` | primo e ultimo uso dell'app, minuti d'uso, quanto è stata seguita la sequenza | Sì, per sapere se l'app è stata usata davvero |
| Prestazioni | `/api/tourPerformance?dcId&from&to` | per giro: consegne, ritiri, kg, km **quasi tutti in linea d'aria** (non di strada); scarico Excel o CSV | Sì, per volumi; i km no |
| Prestazioni di un giro | `/api/tourPerformance/details` | lo stesso giorno per giorno | Sì, per recuperare il mese |
| Account dell'app | `/api/v3/users/app` | nomi e telefoni degli autisti | **No** |

Campi di `/api/tours/<id>` da usare: `jobs[]` con `externalId` (numero di spedizione o di ritiro), `type` (DELIVERY, PICKUP), `businessType`, `navigationAddress` (coordinate, precise al civico in 5.574 casi su 5.621 il 10/12), `outcome` (SUCCESS, UNSUCCESSFUL, vuoto), `latestStatusChangeTimestamp`, `services`, `physicalProperties`; `closedWaypoints[]` e `openWaypoints[]` con `closedAtTimestamp`, `stopTimeInSeconds`, `eta`, `timeFrame`, `sequenceError`; `sequenceFidelity`, `startTime`, `vehicleProfile`.

**Limiti da sapere subito**
- **Lo storico dura un mese.** Oltre, il server risponde «Date must not be older than a month». Un giorno non salvato si perde: conviene cominciare presto a salvare, anche prima della mappa.
- **Il motivo di una mancata consegna non c'è** (`outcomeMessage` e `outcomeDetails` sempre vuoti). Viene dalle stampe GLS, con il numero di spedizione.
- **Il nome dell'autista non è affidabile**: è legato al palmare. Tra l'1 e il 22 dicembre i nomi dei 70 giri in comune sono identici, 70 su 70. Chi guidava lo dice il log GLS (`GlsLogGiro.persona`).
- **La zona non c'è**: Bettermile non ha un codice zona. Si ricava (punto 6).

## 4. Come prenderli: il giro

Modelli da copiare: `src/lib/portale-sync/giro.ts`, `src/app/giro-q8/giro.ts`, `src/domain/q8/giro.ts`, `src/app/giro-portale`, `android/giro/LEGGIMI.md`.

- L'accesso è con un token, non con un cookie: un semplice `fetch` con i cookie probabilmente non basta (non provato). Ha funzionato lasciare che sia **la pagina** a fare le sue richieste e leggerne le risposte: si cambia `location.hash` e si ascolta la risposta. Il token non si legge, non si salva, non si manda.
- **Sola lettura.** Le pagine Account e Giri hanno pulsanti per modificare ed eliminare: il giro non li tocca mai.
- Lento: una richiesta ogni 1,5–2 secondi. Una giornata sono circa 90 giri, quindi 3 o 4 minuti.
- Utente e password li mette chi fa il giro. Se il portale chiede il login o blocca, ci si ferma.
- Quando: la sera, a giri finiti, per la giornata; di giorno solo l'elenco, per il live. Al primo giro si recupera tutto il mese disponibile (circa 22 giorni, più di un'ora: va diviso e deve riprendere da dove si era fermato).
- Un giorno passato già letto bene non si rilegge.

**Cosa non si salva mai**: nomi, telefoni e indirizzi dei destinatari; nomi e telefoni degli autisti; IMEI. Si salvano numero di spedizione, CAP, coordinate arrotondate, ora, esito.

Proposta di tabelle (verifica se il sito ha già di meglio):
- `BmGiro`: data, pda, tourId, partenza, primo e ultimo esito, fermate, consegne e ritiri riusciti, non riusciti e aperti, km, primo e ultimo uso dell'app, fedeltà alla sequenza, letto il.
- `BmFermata`: data, pda, ordine, cella, lat e lon a 4 decimali, CAP, ora, secondi di sosta, esito, consegne, ritiri, privato o azienda.
- `BmJob`: data, pda, numero di spedizione o ritiro, tipo, esito, ora, fermata. Serve ad agganciare stampe e penali. Per quanto tempo tenerlo va deciso.
- Peso: circa 6.000 righe al giorno. La mappa legge somme per cella fatte dal database, mai le righe intere (regola del traffico Neon).

## 5. Live contro mandato

Il mandato arriva per mail e il titolare lo carica già in `/gls/file` (`src/domain/gls/mandato.ts`). **Non serve un nuovo caricamento.** Ho riletto i 10 file veri con il lettore di riferimento del repo: tutti tornano con i loro totali. Formato già coperto dalla vostra specifica: testo a colonne fisse `E3_AL_GGMMAA.txt`, blocco per società e palmare, una riga al giorno.

| Giorno | Giri nei due | Affidate app / mandato | Uguali giro per giro | Riuscite app / mandato | Non riuscite app / mandato | Senza esito nell'app | Ritiri fatti app / mandato |
|---|---|---|---|---|---|---|---|
| 10/12 | 88 | 4.954 / 4.957 | 85 | 4.501 / 4.682 | 237 / 275 | 216 | 568 / 585 |
| 15/12 | 87 | 4.981 / 4.975 | 82 | 4.504 / 4.657 | 291 / 318 | 186 | 609 / 631 |
| 17/12 | 86 | 6.319 / 6.319 | 86 | 5.628 / 5.915 | 376 / 404 | 315 | 532 / 575 |

Riuscite del mandato = fatte + Shop. Affidate e riuscite sono sui giri presenti da tutte e due le parti.

**Cosa vuol dire**
- Le **quantità** affidate tornano. Gli **esiti** nell'app sono sempre di meno, perché alcuni autisti smettono di chiudere: il 17/12 il PDA 212 ha 7 riuscite nell'app e 81 nel mandato, il 278 ne ha 14 contro 74.
- **Regola**: finché non c'è il mandato il dato è «live, provvisorio». Quando arriva, **vale il mandato** per data e PDA. Bettermile resta per il dove e il quando.
- Per ogni giro: `copertura = esiti chiusi nell'app ÷ affidate del mandato`. Sotto una soglia (parti da 90% e provala) quel giro non entra nel giudizio delle zone, oppure i suoi esiti si prendono dalla stampa «PDX Autista» con il numero di spedizione.
- Mostra anche «chi non chiude nell'app»: è un problema di qualità del dato, non di resa.

## 6. La mappa delle zone

**Base cartografica gratuita.** Provata e funzionante: **OpenFreeMap** (`https://tiles.openfreemap.org/styles/positron`, senza chiave) con Leaflet più `maplibre-gl` e `@maplibre/maplibre-gl-leaflet`. Leaflet è già nel progetto (`/telematica/mappa`). **CARTO oggi chiede una chiave**: provato, scrive «API KEY REQUIRED» sulla mappa. Lascia sempre l'attribuzione a OpenStreetMap. I dati delle zone non vanno a servizi esterni: alla base si chiedono solo le tessere.

**Parti da qui**: `mappa_zone_E3_modello_senza_dati.html` è la pagina di prova, già disegnata e provata con 18.134 fermate vere. È un modello da rifare con i componenti del sito, non da incollare. La riga di dati è descritta nel codice.

### 6.1 Da dove viene la zona, in ordine

1. **Codice ufficiale GLS**, se si riesce a collocarlo. Il sito ha già i codici zona (una, due o tre lettere e a volte un numero, per esempio B1) in tre posti: `GlsLogGiro.zona` (data, PDA), `GlsPannelloGiorno` (PDA e zona) e `GlsRitiriZona`. Nella stampa dei ritiri **ogni ritiro ha numero e zona**: se quel numero è lo stesso `externalId` dei ritiri di Bettermile, ogni ritiro diventa un punto sulla mappa con il codice ufficiale. I due formati si somigliano (lettere, dieci cifre, lettera e cifra), ma **non l'ho verificato su una stampa vera: è la prima prova da fare**.
2. **Zona ricavata dai giri fissi**, quando il codice manca. Nella prova: esagoni di circa 600 metri, ogni esagono va al giro fisso che ci passa di più, si riempiono i buchi e si tiene il contorno. Risultato: 48 zone, solo 472 fermate su 18.134 fuori.
3. **Nome leggibile** accanto al codice: comune o CAP prevalente («B1, San Lazzaro»). Modificabile a mano da chi conosce le zone, e il nome scritto a mano vince.

Da correggere rispetto alla prova: in centro a Bologna 600 metri sono troppi (una zona ha 28 giri diversi). Prova 200–250 metri in città e 600 fuori. Dai confini una data di validità: cambiano quando cambiano i giri, e un mese passato va letto con le zone di allora.

### 6.2 Cosa si vede

- **Al passaggio** (sul telefono al primo tocco): la zona si accende, con codice, nome, fermate e titolare.
- **Colore a scelta**: una tinta per zona, % di non riuscite, minuti per fermata, zona scoperta o senza titolare.
- **Filtri**: periodo, giorno, autista, giro, mezzo, consegne o ritiri, privati o aziende.
- **Scegliendo un giro o un autista**: i suoi punti e il suo sottopoligono dentro la zona.

### 6.3 Il pannello al tocco: ogni domanda del titolare e la sua fonte

| Domanda | Risposta | Fonte | Stato |
|---|---|---|---|
| Che zona è? | codice, nome, comuni e CAP, fermate al giorno, privati e aziende | log e stampe GLS, Bettermile | codice da agganciare |
| Chi ci va spesso? | elenco con giornate, fermate, ultima volta | `GlsLogGiro.persona` + `zona` | **c'è già nel sito** da marzo 2026 |
| Chi è il titolare? | regola 6.4 | calcolato | nessuna fonte lo scrive: è una proposta |
| Chi è jolly? | regola 6.4 | calcolato | nessuna fonte lo scrive: è una proposta |
| Che mezzo si guida lì? | targa e tipo di mezzo più usati, elettrico o no | `GlsLogGiro.targa` → `Vehicle.tipoMezzo`, `GlsMezzoGiorno` | **c'è già** |
| Quando partono e rientrano? | orari di mezzo e del giorno | log (E1, U1, E2, U2); telematica come controllo | **c'è già** |
| Quando si fermano e ripartono? | striscia della giornata: soste vere, consegne, vuoti | **telematica** (`TelematicaGiorno.tappe`), poi Bettermile | telematica solo sul 39–44% delle uscite |
| Che cosa fanno tutto il giorno? | carico, viaggio, prima consegna, ritmo per ora, pausa, ritiri, rientro | log + Bettermile + telematica | da comporre |
| Come va la resa? | affidate, riuscite, non riuscite e motivi | mandato; stampe per i motivi | **c'è già**, da portare sulla zona |
| Quanto si guida? | km e litri | telematica, km del log, Q8 | da collegare |
| Ci sono penali? | quante, quali, quanto | `GlsPenaleTrovata` (numero, PDA, zona) | **c'è già** |

### 6.4 Titolare e jolly: regola proposta

Nessuna fonte dice chi è titolare. Proposta, sulle ultime 8 settimane dal log (persona, zona, giorno), quindi **si può calcolare subito, anche senza Bettermile**:

- **Titolare**: chi ha fatto almeno il 50% delle giornate in cui la zona è uscita, con almeno 10 giornate. Se nessuno ci arriva: «zona senza titolare».
- **Sostituto abituale**: il secondo, con almeno il 15%.
- **Jolly**: almeno 10 giornate, almeno 4 zone diverse, nessuna zona sopra il 40% delle sue giornate.
- **Nuovo**: meno di 10 giornate. Non si giudica.
- Le tre soglie vanno in Configurazione. Titolare e jolly si possono correggere a mano, con data e chi l'ha fatto, e il valore a mano vince. In pagina scrivi sempre «calcolato» o «deciso da».

Dalla prova, ma sui **palmari** e non sulle persone: di 90 giri visti in almeno due giorni, 53 tornano per almeno il 70% negli stessi posti, 30 per meno del 40%. Tra questi ultimi ci sono quasi tutti i PDA della serie 900 e diversi 800: sono i giri che cambiano posto. Attenzione: giro variabile non vuol dire autista jolly.

### 6.5 La giornata, soste e ripartenze

Tre misure diverse, da non confondere:
1. **Telematica**: il furgone è fermo o si muove. È l'unica prova di una sosta. Riusa `src/domain/gls/gpsGiornata.ts` e `src/domain/telematicaSoste.ts`.
2. **Bettermile**: l'ora in cui una fermata viene chiusa. Un vuoto tra due chiusure può essere pausa, viaggio, coda o app non usata: si chiama «nessun esito dalle … alle …», mai «fermo».
3. **Log**: arrivo, partenza, rientro, fine, scritti a mano.

Nella prova, su 237 giornate con almeno 20 esiti: di mezzo 369 minuti tra primo e ultimo esito, il vuoto più lungo è di 51 minuti e comincia quasi sempre tra le 12 e le 14; 52 giornate non hanno nessun vuoto di 30 minuti.

Quando telematica e Bettermile ci sono tutti e due, il vuoto si spiega da solo: furgone fermo in un posto senza consegne = pausa; in movimento = viaggio; fermo con consegne dopo = consegne chiuse in ritardo. Le chiusure in blocco a fine giro (tanti esiti in pochi minuti, lontano dagli indirizzi) vanno riconosciute e tolte dal ritmo.

## 7. Zona o persona

**Domanda**: qui le consegne non riescono perché la zona è difficile o per chi ci va?

1. Per ogni cella e ogni persona, la quota di non riuscite **degli altri** in quella cella, avvicinata alla media del CAP e poi di E3 quando i casi sono pochi (nella prova: peso 30 consegne, media di E3 5,8%).
2. Corretta per quello che cambia il risultato: privati e aziende (nella prova 6,9% contro 4,3%), fascia oraria, tipo di mezzo, tipo di servizio, giorno della settimana, primo o secondo passaggio.
3. **Attese** = somma di quelle quote sulle sue consegne. **Effetto della persona** = non riuscite vere − attese.
4. **Effetto della zona** = quanto la zona sta sopra E3 guardando persone diverse.

| Esito | Quando |
|---|---|
| **La zona** | almeno 3 persone diverse fanno fatica, oltre l'oscillazione normale |
| **La persona in quella zona** | gli altri lì vanno bene, lei no, e altrove va bene (non conosce la zona, orari, chiusure) |
| **La persona ovunque** | sopra le attese in quasi tutte le zone |
| **Tutti e due** | valgono insieme |
| **Niente di strano** | dentro l'oscillazione normale |
| **Non si può dire** | meno di 3 persone, o meno di 40 consegne per parte, o app usata male |

- Usa la stessa prudenza di `verso` in `src/domain/gls/autistiKpi.ts`: almeno 1 punto **e** più di 1,64 volte l'oscillazione. **Prova del nove**: mescola a caso le persone tra le giornate; se il calcolo trova ancora «colpe» in più di una zona su dieci, le soglie sono troppo larghe.
- La versione semplice della prova (tre giorni, palmari e non persone, senza correzioni) su 48 zone dà: 22 niente di strano, 14 la zona, 2 il giro, 1 tutti e due, 9 non si può dire. **Non è un risultato da usare**: serve a dire che il calcolo gira.
- Con una storia più lunga guarda anche se la zona peggiora da quando è cambiato il titolare.
- Le stesse due domande valgono per minuti per fermata, ritiri e penali.

## 8. La catena completa

```
Bettermile (data, PDA, spedizione, coordinate, ora)
  ├─ data + PDA ──────────► mandato: quantità ed esito ufficiale
  ├─ numero spedizione ───► stampe consegne e ritiri: esito ufficiale, motivo, zona
  ├─ numero spedizione ───► penali: quale zona, quale autista
  └─ data + PDA ──────────► log GLS: persona, targa, zona, orari
                               ├─ targa + data ─► telematica: soste, ripartenze, km
                               ├─ targa ────────► tipo di mezzo, elettrico
                               └─ targa + data ─► Q8: litri contro km (anche antifrode)
```

Collegamenti da valutare, oltre alla mappa:
- **Cruscotto GLS e scheda dell'autista**: le zone in cui va, e la resa corretta per la difficoltà della zona accanto a quella grezza. Oggi la pagina avvisa che le zone non si confrontano: così si potrebbe.
- **Controllo di ogni mattina**: «dove sono successe», con la zona accanto alle righe aperte.
- **Com'è andata GLS**: il live di oggi con «provvisorio» finché non arriva il mandato.
- **Telematica**: distanza tra il furgone fermo e l'indirizzo quando la consegna viene chiusa.
- **Gasolio**: non usare i km di Bettermile, sono quasi tutti in linea d'aria (corretto il 30/12, vedi `RISPOSTE_bettermile.md`). Dove la telematica non c'è valgono i km del log.
- **Tariffa GLS**: fermate e minuti per zona; i km dalla telematica o dal log. Solo per il titolare.
- **Registro di completezza, Caricamenti, promemoria**: il giro di Bettermile va aggiunto, con una scadenza corta perché dopo un mese il dato si perde.

## 9. Regole d'uso, già decise dal titolare

- **C'è l'accordo sindacale: i dati per autista si possono usare per il controllo, ma non per contestazioni.** Scrivilo in piccolo nella pagina e nell'Excel, e non creare pulsanti, testi o esportazioni pensati per una contestazione disciplinare. (Le penali di GLS sono un'altra cosa: quelle si contestano a GLS.)
- «Zona o persona» è un segnale per organizzare e formare, non un giudizio.
- Ruoli: chi ha `GLS_PENALI` non deve vedere la parola «telematica» né capire che c'è; `GLS_COMPLETO` sì. Il pannello si compone sul server in base al ruolo.
- Amazon e GLS mai sommati. Un dato che manca è «—», mai zero.

## 10. Fasi

1. **Subito, senza Bettermile**: chi va in ogni zona, titolare e jolly, mezzo, orari, resa per zona, dal log e dalle stampe già nel sito.
2. **Il giro di Bettermile**, solo salvataggio e confronto con il mandato. È urgente per il limite di un mese.
3. **La mappa** con zone, passaggio e pannello.
4. **La giornata** con telematica e soste.
5. **Zona o persona**, prima provata sui dati veri e mostrata al titolare, poi in pagina.
6. **Live** e collegamenti alle altre pagine.

Controlli prima di chiudere una fase: giri agganciati al mandato ≥ 98%; affidate uguali giro per giro ≥ 90%; nessun nome, telefono o indirizzo di destinatari nel database; `GLS_PENALI` provato; mappa fluida sul telefono con un mese di dati.

## 11. Cose da chiarire, senza fermarsi

1. GLS o Bettermile permettono una lettura automatica? L'account usato per la scansione è intestato a un'altra persona: per un giro quotidiano ne serve uno nostro.
2. Il numero di spedizione di Bettermile è lo stesso delle stampe? E quello dei ritiri? Da provare con le stampe del 10, 15 e 17 dicembre già in archivio.
3. Quanto dura l'accesso al portale? Non misurato.
4. Il codice zona del log e quello delle stampe dei ritiri sono lo stesso elenco?
5. GLS ha un file ufficiale dei confini delle zone? Se c'è, vince su tutto il calcolo.
6. Tutti i giri risultano sotto un solo fornitore: basta per separare le società 91 e 94 e i terzi? Altrimenti si usa il mandato.

---

## 12. Stress test di questa analisi

**Da dove arriva**

| Dato | Fonte | Punto debole |
|---|---|---|
| Fermate, coordinate, esiti | Bettermile, 10, 15 e 17/12, 261 giri, 18.310 consegne e ritiri | tre giorni di Peak, scelti a mano |
| Ufficiale | mandato 1–19/12, tornato con i suoi totali | «Preventivo»: GLS può ancora correggerlo |
| 48 zone | calcolo sui palmari che tornano negli stessi posti | con altri giorni o altre soglie i confini cambiano |
| 14 zone difficili | non riuscite degli altri giri sopra la media | non corretto per privati, orario, mezzo; con 48 zone un paio escono per caso |

**Cosa sposta di più il risultato**

| Leva | Effetto misurato |
|---|---|
| Esiti non chiusi nell'app | tra 153 e 287 riuscite al giorno in meno del mandato, dal 3,3% al 4,9% |
| Privati contro aziende | 6,9% contro 4,3% di non riuscite |
| Palmare al posto della persona | ignoto: senza il log non si può misurare |

**Se non avessimo Bettermile**: restano zona, persona, mezzo, orari e resa per giornata. Si perdono i punti sulla mappa, i sottopoligoni, la zona a livello di strada e il live.

**Le tre domande più probabili**
1. *Posso fidarmi degli esiti live?* Per le quantità sì. Per gli esiti no: si sottostimano le riuscite del 3–5%, concentrate su pochi palmari.
2. *Chi è il titolare della zona?* Nessun file lo scrive. Il calcolo dal log si può fare da subito, e si corregge a mano.
3. *Quanto storico ho?* Di Bettermile un mese e non di più. Del log, dal 17 marzo 2026.

**Dati che mancano**: numeri di spedizione confrontati con una stampa vera; confini ufficiali delle zone; durata dell'accesso; un account nostro; km e tempi di sosta confrontati con la telematica.
