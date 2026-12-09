# Spec modulo "Costo per pacco" (FleetDSP)

## Obiettivo
Sapere quanto costa consegnare un pacco Amazon, per **stazione** e per **driver**, per **mese di calendario**, **settimana ISO**
e **settimana Amazon**, da gennaio 2026 in poi, con ricavo e margine per pacco dove ci sono le fatture.

## Fonti
| Fonte | Dove | Come entra |
|---|---|---|
| Volumi Amazon (pacchi, rotte, DNR, RTS, per stazione/driver/rotta) | portale logistics.amazon.it | file JSON dell'estrattore, letto nel browser (pagina Importa) |
| Costi (personale, mezzi, carburante, struttura...) | gia' in FleetDSP | adapter `caricaVociCosto(da, a): Voce[]` sui modelli esistenti |
| Ricavi (fatture Amazon) | gia' in FleetDSP (modulo fatture) | adapter `caricaVociRicavo(da, a): Voce[]` |

## Principio: sito connesso
Il modulo non e' un'isola. Le pagine qui sotto sono il minimo; Claude Code decide dove e come incastonare i dati negli
altri moduli (driver, flotta, fatturato, payroll, incentivi, dashboard) dopo aver studiato il codice. Esempi di
connessioni attese: scheda driver con pacchi/DNR/costo per pacco; flotta con pacchi e costo per pacco per mezzo;
fatturato con ricavo e margine per pacco e controllo rotte fatte vs pagate; dashboard con KPI e avvisi
(DNR in salita, costo per pacco fuori media, dati portale da riestrarre, giorni con pacchi ma senza costi).

## Ruoli
| Ruolo | Importa | Stazioni | Driver (nomi) | Collegamento driver | Qualita' dati |
|---|---|---|---|---|---|
| ADMIN | si | si | si | si | si |
| CONTROLLO | si | si | no | no | si |
| RESP_MEZZI | no | si (solo lettura) | no | no | no |
| DRIVER | no | no | no | no | no |

## Pagine (sotto `/costo-pacco`)
1. **Importa**: trascina il JSON -> `validaExport` + `controlliQualita` nel browser -> anteprima (periodo, stazioni,
   righe per tabella, quadrature, anomalie, file gia' importato? via sha256) -> **Conferma** -> invio righe a blocchi
   (es. 2.000) a una server action che fa upsert in transazione e scrive `PortaleImport`. Report finale: nuove / aggiornate / invariate.
2. **Panoramica**: selettore vista (Mese / Settimana ISO / Settimana Amazon), intervallo, stazioni. Tabella: periodo (con date),
   stazione, spediti, consegnati, rotte, pacchi/rotta, costo, costo/pacco spedito, costo/pacco consegnato, ricavo/pacco,
   margine/pacco, completo. Riga TOTALE. Grafico costo per pacco nel tempo per stazione. Dettaglio costi per categoria al clic.
   Export Excel della vista.
3. **Driver** (ADMIN): stessa vista per driver: pacchi, DNR per mille, costo diretto, quota struttura, cpp diretto, cpp pieno.
   Filtri stazione e periodo; ordinamento; export Excel.
4. **Collegamento driver** (ADMIN): elenco transporter_id con nome Amazon, stazioni, ultimo giorno; proposta automatica
   sul driver FleetDSP con `chiaveNome` uguale; conferma/modifica manuale; contatore pacchi non collegati.
5. **Qualita' dati**: calendario copertura (giorni x stazione con/senza dati, driver, rotte), anomalie di `controlliQualita`,
   avviso finestre portale ("i dati driver piu' vecchi di 53 settimane spariscono dal portale: ultimo import il ...").
6. **Stress test** (pannello nella Panoramica, su periodo e stazione selezionati), vedi `docs/STRESS_TEST.md`.

## Regole non negoziabili
- Il file non si carica sul server. Solo righe validate.
- Nessuna cancellazione per assenza: upsert e basta (finestre mobili del portale).
- Calcoli **solo** con `src/lib/costo-pacco` (copiare la cartella nel repo), coperti dai test del kit.
- Importi in euro netti IVA, arrotondati solo in visualizzazione (2 decimali; costo per pacco 3 decimali).
- Mostrare sempre se un periodo e' incompleto.

## Criteri di accettazione
- I 21 test del kit passano nel repo.
- Importando il file reale 2026, la Panoramica mostra per ogni stazione gli spediti di `dati/stazioni_mese_calendario.csv`
  (stessi numeri, scarto 0).
- Somma costi della Panoramica in un anno = somma delle voci di costo dell'anno (in qualsiasi vista).
- Un utente CONTROLLO non vede nomi di driver in nessuna pagina o export.
- Reimportare lo stesso file non cambia nulla (report: tutte invariate).
