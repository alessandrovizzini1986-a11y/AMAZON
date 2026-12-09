# Regole di calcolo: costo per pacco

## 1. Grana e periodi
Tutto si calcola a **grana giorno** e poi si aggrega. Tre viste, sempre coerenti tra loro (stessi totali sull'anno):

| Vista | Giorni | Uso |
|---|---|---|
| Mese di calendario | 1 -> ultimo del mese | contabilita', payroll, confronto con bilancio |
| Settimana ISO | lunedi -> domenica | richiesta esplicita di Alessandro |
| Settimana Amazon | domenica -> sabato, numerata come la ISO del lunedi | coincide con portale e con WEEK di fatt_2026: serve per il margine |

Attenzione: settimana ISO e Amazon hanno lo **stesso numero ma un giorno diverso** (la domenica). Mostrare sempre l'intervallo date accanto all'etichetta.

Un periodo e' **completo** solo se tutti i suoi giorni sono coperti dai dati importati; i periodi incompleti vanno marcati e
esclusi dai confronti (es. W50 2026 al 9/12).

## 2. Numeratore: costi
I costi sono gia' in FleetDSP. Ogni costo diventa una `Voce` `{categoria, da, a, importo, stazione?, transporterId?}`:
- `da/a` = competenza (stipendio di gennaio: 1/1-31/1; rifornimento: il giorno; noleggio annuale: tutto l'anno).
- `stazione` valorizzata = costo della stazione; `null` = costo di struttura DSP.
- `transporterId` valorizzato = costo diretto di un driver (si ricava da driver FleetDSP -> TransporterAmazon).

**Ripartizione sui giorni** (`allocaVoce`): l'importo si spalma sui giorni di competenza **in proporzione ai pacchi spediti**
dell'ambito (driver, stazione o DSP). Se nell'ambito non ci sono pacchi, parti uguali sui giorni e stazione `NON_ALLOCATO`
(da mostrare come anomalia). Il totale e' sempre conservato (test: `il totale dei costi non dipende dal periodo scelto`).

Importi: **netti IVA** (coerenti con AVERE delle fatture).

## 3. Denominatore: pacchi
- Default: **pacchi spediti** (dispatched): il lavoro si fa anche sui pacchi che tornano in stazione.
- Sempre mostrato anche il **costo per pacco consegnato**. Scarto tipico 2023-2026: 1,5% (DER2) - 5,7% (DLO2).
- Pacchi per rotta = spediti / rotte completate, **solo a parita' di tipo servizio**. Verificato sulle rotte degli ultimi 92 giorni:
  a DLO2 il 48% delle rotte e' breve (Sameday Parcel ~41 consegne/3,3 h, Multi-Use ~24/2,5 h, Cargo bike ~89/3,1 h),
  a DLO4 e DVN1 il 21-23%, nelle altre 0-2%. Per questo DLO2 risulta a 114 pacchi/rotta contro 150-220. Le rotte vanno
  confrontate per `tipo_servizio` (o pesate per ore: `durata_rotta`), mai sommate tra tipi diversi.

## 4. Per driver
- `cppDiretto` = costi diretti del driver / pacchi spediti dal driver.
- `cppPieno` = (costi diretti + quota dei costi di stazione/DSP ripartita sui driver in base ai pacchi del giorno) / pacchi spediti.
- `dnrPerMille` = DNR / consegnati x 1000.
- Driver = `transporter_id` Amazon. Il collegamento al driver FleetDSP e' in `TransporterAmazon.driverId`
  (proposta automatica per nome normalizzato `chiaveNome`, conferma manuale). Pacchi di transporter non collegati: mostrati
  come "non collegati" e contati nel totale stazione.

## 5. Ricavi e margine (opzionale ma consigliato)
Dalle fatture gia' in FleetDSP (modulo fatture): ogni riga e' una `Voce` con `stazione` = DS e competenza = settimana Amazon della
fattura (o il giorno se presente). `ricavoPerPacco` = ricavi / spediti; `marginePerPacco` = ricavo per pacco - costo per pacco.
Escludere fatture "in fase di revisione".

## 6. Rotte (ultimi 92 giorni)
Servono per costo per stop e per ora. `durata_rotta` e' in **secondi** (mediana 2026: 24.000-25.000 s = 6,7-7 h),
`durata_blocco_min` in minuti (468 = blocco 7h48). Stop per rotta da `stop_totali` (estrattore v1.1+).

## 7. Aggiornamenti dei dati
- Upsert per chiave (data, stazione[, transporter_id | route_code]): vince l'import piu' recente.
- Mai cancellare righe assenti nel nuovo file: il portale ha finestre mobili (driver 53 settimane, rotte 92 giorni).
- DNR e RTS si consolidano dopo circa 2 settimane: reimportare sempre almeno le ultime 4 settimane.
- Frequenza minima di estrazione: ogni 60 giorni (altrimenti si perdono rotte). Consigliata: settimanale.
