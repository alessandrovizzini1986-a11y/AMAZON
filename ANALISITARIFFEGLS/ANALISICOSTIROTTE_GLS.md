# Analisi del costo delle rotte GLS

Revisione tecnica ed economica del sito, in sola lettura. Dati letti il 28 dicembre 2026, codice alla versione `7e5dd57`.
Importi in euro senza IVA. Nessun dato personale: niente nomi, codici fiscali o targhe.

## In breve

1. **Il sito non calcola il costo di ogni singola rotta.** Somma i costi GLS del mese e li divide per le rotte del mese. Tutte le rotte dello stesso mese hanno lo stesso costo, qualunque siano autista, mezzo, chilometri e pacchi.
2. **Il costo medio è 365,35 € per rotta** (gennaio–novembre 2026: 5.882.554 € ÷ 16.101 rotte). Il personale è il 74,2%, i furgoni il 19,5%.
3. **Non comprende costi generali e staff.** Non è quindi un costo pieno e non può essere usato così com'è come prezzo.
4. **Il margine storico inganna.** Oggi GLS paga i costi più una percentuale (open book): il margine di circa il 13% nasce dalla formula del contratto. Non dice se una tariffa fissa sarebbe in utile.
5. **La percentuale di consegna 2026 è 89,4%** (856.380 consegnate su 957.850 affidate, gennaio–novembre). È per uscita, non per spedizione unica.

---

## A. Come funziona il sito

È un gestionale web della flotta e dei costi, per due clienti tenuti separati: Amazon e GLS.

| Aspetto | Cosa usa |
|---|---|
| Linguaggio e framework | TypeScript, Next.js 15, React 19, Tailwind 3 |
| Database | PostgreSQL (Neon), con Prisma 6: 165 tabelle |
| Pubblicazione | Vercel |
| Excel | ExcelJS |
| Prove automatiche | Vitest |

**Il percorso del dato, per GLS:**

1. I file si caricano a mano: mandati, log e stampe di GLS, contabilità, paghe, presenze, fuel card, Telepass, Lista Targhe.
2. Il sito li controlla e li salva nel database.
3. Le regole di calcolo stanno in `src/domain/` (funzioni pure, con test). Le letture stanno in `src/lib/`. Le pagine in `src/app/`.
4. Il Conto economico mette insieme costi e ricavi del mese. Il costo per rotta li divide per le rotte dei mandati.

**Moduli GLS principali**

|Modulo|Dove|Cosa fa|
|---|---|---|
|Mandati|`src/domain/gls/mandato.ts`, `src/lib/gls/mandati.ts`|Legge i mandati, li controlla, conta le rotte|
|Regola della rotta|`src/domain/gls/rotte.ts`|Dice quale riga è una rotta|
|Conto economico|`src/lib/conto/dati.ts`, `src/domain/conto/economico.ts`|Costi, ricavi e margine del mese|
|Costo per rotta|`src/domain/conto/perRotta.ts`, `src/lib/conto/perRotta.ts`|Divide i costi per le rotte|
|Costo per pacco|`src/domain/gls/perPacco.ts`, `src/lib/gls/perPacco.ts`|Divide i costi per i pacchi|
|Personale GLS|`src/domain/gls/costo.ts`|Stima busta, accantonamenti e somministrati|
|Contabilità|`src/domain/consuntivo/completo.ts`|Assegna ogni voce a un gruppo di costo|
|Noleggi|`src/domain/flotta/noleggio.ts`|Giorni a noleggio di ogni mezzo|
|Volumi per giorno e tipo di mezzo|`src/lib/gls/controllo.ts`, `src/domain/gls/controllo.ts`|Affidate, consegnate, ritiri, fermate|

**Pagine e scarichi**

|Pagina|Indirizzo|Scarico|
|---|---|---|
|Quanto costa una rotta|`/conto-economico/rotta?cliente=gls`|Excel dai grafici|
|Costo per pacco GLS|`/gls/pacco`|Excel|
|Quanto ci resta (conto economico)|`/conto-economico`|—|
|Com'è andata GLS|`/gls/controllo`|Excel|
|Cruscotto GLS e scheda autista|`/gls/cruscotto`|Excel con formule|
|Giornata tipo|`/gls/giornata`|Excel|
|Costo del personale GLS|`/costi/gls`|Excel del foglio costi e della fattura open book|
|Penali e mandati|`/costi/gls/mandati`|Excel|

---

## B. Come calcola il costo della rotta

### B.1 La regola

```
costo per rotta (mese) = Σ costi del mese ÷ rotte del mese
costo per rotta (periodo) = Σ costi dei mesi buoni ÷ Σ rotte degli stessi mesi
```

Un mese entra nella media solo se è «buono»: mandati di tutto il mese e nessuna voce di costo mancante.

### B.2 Da dove vengono i costi

Vale una scala: **prima la contabilità, poi la stima**.

| Mesi 2026 | Fonte dei costi | Ricavi |
|---|---|---|
| Gennaio–settembre | Consuntivo contabile, centro di costo 5565 | Contabilità |
| Ottobre | Paghe reali, somministrati stimati, canoni, fuel card, Telepass e forfait | Mancano |
| Novembre | Come ottobre, con busta stimata dalle presenze | Fattura open book stimata |
| Dicembre | Incompleto: fuori dalla media | Fattura stimata |

### B.3 Numeri mese per mese

|Mese 2026|Rotte|Personale €|Furgoni €|Carburante €|Elettricità €|Pedaggi e parcheggi €|Altri €|Totale costi €|Costo per rotta €|Ricavi €|Fonte costi|
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
|gennaio|1.208|367.938|67.455|13.453|1.250|1.640|12.104|463.839|383,97|532.347|contabilità|
|febbraio|1.452|368.824|108.114|14.600|1.713|0|8.105|501.356|345,29|575.952|contabilità|
|marzo|1.719|404.634|115.129|21.584|2.802|40|2.845|547.033|318,23|628.832|contabilità|
|aprile|1.369|446.390|128.930|27.766|0|73|15.140|618.299|451,64|714.505|contabilità|
|maggio|1.529|420.493|92.920|25.222|1.230|245|8.153|548.262|358,58|631.743|contabilità|
|giugno|1.559|378.870|130.479|26.793|1.230|28|16.090|553.491|355,03|642.505|contabilità|
|luglio|1.474|409.629|109.921|26.167|1.230|102|10.801|557.849|378,46|639.698|contabilità|
|agosto|927|369.118|91.210|17.781|1.230|43|11.620|491.003|529,67|563.071|contabilità|
|settembre|1.566|323.171|82.143|31.510|82|14|9.677|446.597|285,18|512.307|contabilità|
|ottobre|1.571|429.066|105.629|24.294|—|364|2.620|561.973|357,72|—|stima|
|novembre|1.727|445.318|117.302|27.329|—|283|2.620|592.852|343,28|659.058|stima|
|**Gennaio–novembre**|16.101|4.363.450|1.149.232|256.499|10.765|2.833|99.775|5.882.554|**365,35**|—|mista|

A ottobre e novembre l'elettricità non è separata: è un forfait dentro gli altri costi.

### B.4 Ogni voce, una per una

|Voce|C'è?|Da dove viene|Come si calcola|Reale o stimato|Attribuzione|Nel totale|Si può modificare|
|---|---|---|---|---|---|---|---|
|Costo autista|Sì, ma non per autista|Contabilità GLS (CDC 5565), tipologia CDL SIC|Somma del mese|Reale gen–set, stimato ott–nov|Ripartito su tutte le rotte|Sì|Ricaricando i file|
|Costo orario|Solo nelle stime|Costi delle persone (CDL), tariffe dell'agenzia (ADIT)|Ore × tariffa|Stimato|Non arriva alla rotta|Indirettamente|Sì, nei Parametri|
|Ore lavorate|Solo nelle stime|File presenze di Castel Maggiore|Straordinari, assenze e ore dei somministrati|Reale (dato), stimato (costo)|Non arriva alla rotta|Indirettamente|Nel file|
|Straordinari|Sì, dentro la busta|Busta paga; nelle stime ore × 18,05 € (tempo pieno) o 15,31 € (tempo parziale) × 1,4873|Somma|Reale / stimato|Ripartito|Sì|Parametri SIC_STR_FT e SIC_STR_PT|
|Contributi|Sì|Busta paga; nelle stime moltiplicatore 1,4873|Lordo × moltiplicatore|Reale / stimato|Ripartito|Sì|Parametro SIC_MOLT_ONERI|
|Ferie e permessi|Sì, come variazione del debito|Busta paga; nelle stime risparmio del CDL|Può essere negativa|Reale / stimato|Ripartito|Sì|Ricaricando i file|
|TFR|Sì|Busta paga, voce TFR|Somma|Reale|Ripartito|Sì|No|
|13ª e 14ª|Sì, come rateo mensile|Busta paga, voce ratei|Somma|Reale|Ripartito|Sì|No|
|Assenze e malattia|Sì|Busta paga; nelle stime −11,31 €/h, con carenza al 61,61%|Riducono o aumentano la busta|Reale / stimato|Ripartito|Sì|Parametri SIC_MALATTIA_H e SIC_CARENZA_PCT|
|Trasferte|Sì, dentro la busta|Busta paga; nelle stime 25 € al giorno|Giorni × 25 €|Reale / stimato|Ripartito|Sì|Tariffa TRASFERTA_GLS|
|Somministrati|Sì|Fatture dell'agenzia (INTERNAL TEMPS); nelle stime ore × tariffe ADIT|Somma|Reale / stimato|Ripartito|Sì|Ricaricando i file|
|Buoni pasto, note spese|Sì|Contabilità|Somma|Reale; assenti nelle stime|Ripartito|Sì|No|
|Staff|No|Contabilità, voci «- STAFF»|Escluso per regola|—|—|**No**|No|
|Noleggio del mezzo|Sì|Contabilità (AUTOMEZZI); nelle stime canoni delle schede mezzo|Canone × giorni ÷ giorni del mese|Reale / stimato|Ripartito|Sì|Canone nella scheda del mezzo|
|Tipo di veicolo|Solo per i volumi|Scheda del mezzo e log giornaliero|—|—|Il costo non si divide per tipo|No|Sì, nella scheda|
|Contratto lungo, medio o breve|Solo in anagrafica|Scheda del mezzo|—|—|Nessun effetto sul costo per rotta|Tramite il canone|Sì|
|Assicurazione|Non come voce propria|Se è nel canone è compresa; altrimenti non si vede|—|Da verificare nei contratti|—|Non verificabile|No|
|Manutenzione|Non come voce propria|Fatture di officine tra gli AUTOMEZZI, quando ci sono|Somma|Reale; assente nelle stime|Ripartito|Sì, se fatturata|No|
|Pneumatici|Sì|Contabilità (PNEUMATICI)|Somma|Reale; assente nelle stime|Ripartito|Sì, nei furgoni|No|
|Danni e multe|Sì|Contabilità; nelle stime forfait di 4.050 € al mese|Somma o forfait|Reale / forfait|Ripartito|Sì, nei furgoni|Sì, in Costi GLS|
|Carburante|Sì|Contabilità; nelle stime elaborazione delle fuel card Q8|Somma senza IVA|Reale|Ripartito; versione «solo rotte non elettriche» a parte|Sì|Ricaricando i file|
|Ricariche elettriche|Sì|Contabilità, fornitore dell'energia; nelle stime 1.500 € dentro gli altri costi|Somma|Reale, a salti / forfait|Ripartito; versione «solo rotte elettriche» a parte|Sì|Sì, in Costi GLS|
|Pedaggi e ZTL|Sì|Contabilità; nelle stime Telepass|Somma|Reale|Ripartito|Sì|Ricaricando i file|
|Chilometri|No, nel costo|Telematica (da settembre, meno di metà delle uscite); il log ha il contachilometri, non i km fatti|—|—|—|No|No|
|Materiali, DPI, telefoni, alberghi, visite, software|Sì|Contabilità, gruppo «altri costi»|Somma|Reale; nelle stime solo telefoni e PC a forfait|Ripartito|Sì|Sì, in Costi GLS|
|Penali di GLS|In minima parte|Contabilità (PENALI): 1.064,38 €. Nei mandati sono 20.406,50 €|Somma|Reale, incompleto|Ripartito|Solo quelle contabilizzate|No|
|Costi generali e overhead|No|Solo nella formula della fattura: 7%|—|—|—|**No**|No, è nel codice|

### B.5 Di cosa è fatto il personale

Sono le uniche due paghe recenti GLS caricate voce per voce. Per gennaio–marzo ci sono anche; da aprile ad agosto e novembre no.

|Componente della busta GLS|Paga di settembre 2026 €|Paga di ottobre 2026 €|
|---|---:|---:|
|Paga base|186.936|187.083|
|Indennità fisse|1.700|1.700|
|Straordinari, supplementari e maggiorazioni (forfait compresi)|4.718|5.852|
|Trasferte|20.925|35.750|
|Festività|8.659|0|
|Assenze (malattia e altre, in detrazione)|-32.498|-29.092|
|Carenza e integrazione malattia|13.116|14.366|
|Altre voci|19.846|15.333|
|Ratei di 13ª e 14ª|41.410|41.879|
|Ratei ferie e permessi (variazione)|-57.617|8.713|
|Contributi e oneri|68.035|74.171|
|TFR|16.403|16.396|
|**Totale**|291.633|372.152|

La somma di settembre coincide con la voce «CDL SIC» della contabilità (291.639 €).

### B.6 Le formule del sito

|Calcolo|Formula|Unità|Origine dei dati|File e funzione|Valori predefiniti e note|
|---|---|---|---|---|---|
|Rotta|Riga del mandato con GG > 0, società 91 o 94, palmare diverso da 0 e non 770, 775, 780|numero|Mandato GLS|`src/domain/gls/rotte.ts` → `eRotta`; conteggio in `src/lib/gls/mandati.ts` → `rotteGls`|GG 0,5 vale 1|
|Personale del mese (contabilità)|Personale SIC + STD + buoni pasto|€|Consuntivo contabile|`src/lib/conto/dati.ts` → `contoEconomico`; `src/domain/consuntivo/completo.ts` → `gruppoGls`|Costo = accantonato + effettivo|
|Personale del mese (stima)|busta − accantonamenti del mese prima + accantonamenti del mese + somministrati|€|Costi GLS salvati|`src/domain/conto/economico.ts` → `lavoroGls`|Se il mese prima manca, la sottrazione è 0|
|Busta stimata|CDL + trasferte + straordinari + festività + malattia + altre assenze − ferie godute|€|Presenze, CDL, Parametri|`src/domain/gls/costo.ts` → `bustaGls`|Trasferta 25 €; oneri 1,4873|
|Somministrati (stima)|Σ ore × tariffa per tipo di ora|€|Presenze, tariffe ADIT|`src/domain/gls/costo.ts` → `stimaStdGls`|Tariffe ADIT dell'ultimo mese|
|Canoni del mese|Σ canone × giorni a noleggio ÷ giorni del mese|€|Schede dei mezzi|`src/domain/conto/economico.ts` → `canoniMese`; `src/domain/flotta/noleggio.ts` → `periodiNoleggio`|Sostitutivi esclusi; la fattura del noleggiatore, se c'è, vince|
|Furgoni del mese|Contabilità: automezzi + pneumatici + danni + multe − energia. Stima: canoni + danni|€|Contabilità o canoni|`src/lib/conto/perRotta.ts` → `costiPerRotta`|Danni a forfait 4.050 €|
|Costo di una voce per rotta|voce del mese ÷ rotte del mese|€/rotta|Come sopra|`src/domain/conto/perRotta.ts` → `perRotta`|—|
|Costo totale per rotta|Σ voci ÷ rotte|€/rotta|Come sopra|`perRotta`, `totaleCosti`|Se manca una voce il totale non si dà|
|Costo per rotta del periodo|Σ costi ÷ Σ rotte dei mesi «buoni»|€/rotta|Come sopra|`periodo`, `meseBuono`|Mai la media delle medie|
|Carburante per rotta non elettrica|carburante ÷ rotte non elettriche|€/rotta|Log e schede mezzo|`periodo`|Solo mesi con almeno il 90% di rotte con targa|
|Elettricità per rotta elettrica|elettricità ÷ rotte elettriche|€/rotta|Log e schede mezzo|`periodo`|Come sopra|
|Costo per spedizione affidata|Σ costi ÷ affidate|€|Mandato|`src/domain/gls/perPacco.ts` → `cinqueDelPeriodo`|Ritiri esclusi dal divisore|
|Costo per consegna riuscita|Σ costi ÷ (consegnate + GLS Point)|€|Mandato|`cinqueDelPeriodo`|Ritiri esclusi dal divisore|
|Consegnato %|(cons_fatte + cons_shop) ÷ cons_affid|%|Mandato|`src/lib/gls/controllo.ts` → `totaliMandato`; `src/domain/gls/perPacco.ts`|—|
|Ricavo del mese|Contabilità; se manca, fattura open book stimata|€|Contabilità o stima|`contoEconomico`, `fatturaOpenBook`|—|
|Fattura open book stimata|(lavoro, mezzi e carburante del mese prima + pedaggi di due mesi prima + persone attive × 166,67) × 1,07 × 1,065|€|Costi GLS salvati|`src/domain/conto/economico.ts` → `fatturaOpenBook`|129,25 € accessori + 37,42 € attrezzature a persona; 7% struttura; 6,5% margine: scritti nel codice|
|Ricavo e margine per rotta|ricavi ÷ rotte; ricavo − costo|€/rotta|Come sopra|`perRotta`, `periodo`|Il margine è costruito dal contratto, non dal mercato|

### B.7 Costi medi, reali o standard?

- **Non sono costi giornalieri.** Sono totali del mese ripartiti in parti uguali.
- **Furgone da 1.000 € al mese**: nelle stime il sito conta 1.000 € × giorni a noleggio ÷ giorni del mese, somma tutti i mezzi e divide per tutte le rotte. Nei mesi con la contabilità conta la fattura registrata. Non usa chilometri né uscite di quel mezzo.
- **Personale**: stesso criterio. Tutta la busta del mese divisa per tutte le rotte.
- **Mezzi fermi e persone non produttive**: il loro costo resta nel totale, quindi pesa sulle rotte fatte. A novembre c'erano circa 106 mezzi a noleggio per 75 rotte al giorno: ne usciva circa il 71%.
- **Giorni senza rotte**: non hanno un costo proprio. Agosto lo mostra: 927 rotte e 529,67 € l'una.

### B.8 Formule che proporrei (non esistono nel sito)

- Costo pieno per rotta = (costi diretti + staff + costi generali + penali) ÷ rotte.
- Costo del mezzo per rotta = canone mensile del mezzo ÷ sue uscite del mese.
- Costo per fermata = costi ÷ (fermate di consegna + fermate di ritiro).
- Costo per tipo di mezzo = canoni del tipo ÷ rotte del tipo + personale per rotta + carburante del tipo.

---

## C. Dati disponibili

### C.1 Volumi 2026

|Mese 2026|Affidate|Consegnate|di cui al GLS Point|Non consegnate|Consegnato %|Ritiri fatti|Ritiri non fatti|Fermate consegna|Fermate ritiro|
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
|gennaio|70.203|62.098|5.024|8.105|88,5|8.851|2.402|53.303|10.592|
|febbraio|86.516|77.178|5.162|9.338|89,2|8.791|1.853|65.310|10.060|
|marzo|97.721|87.771|6.990|9.950|89,8|11.047|3.744|75.539|13.531|
|aprile|82.064|72.583|5.943|9.481|88,4|10.866|5.179|63.259|14.830|
|maggio|85.446|78.597|6.158|6.849|92,0|10.043|1.629|68.148|10.807|
|giugno|91.699|84.003|6.713|7.696|91,6|10.454|1.558|72.389|11.108|
|luglio|91.217|79.943|6.417|11.274|87,6|11.320|2.173|72.175|12.430|
|agosto|53.738|44.340|3.905|9.398|82,5|4.896|1.476|43.337|5.909|
|settembre|98.218|87.639|7.335|10.579|89,2|11.290|1.541|77.048|11.931|
|ottobre|94.629|84.950|7.846|9.679|89,8|11.101|1.536|73.874|11.603|
|novembre|106.399|97.278|8.868|9.121|91,4|10.996|1.634|82.235|11.699|
|**Gennaio–novembre**|957.850|856.380|70.361|101.470|**89,4**|109.655|24.725|746.617|124.500|
|dicembre (fino al 22)|96.864|89.159|8.151|7.705|92,0|8.177|1.172|74.096|8.557|

**Controlli fatti:** nessuna riga doppia per giorno, società e palmare; affidate = consegnate + GLS Point + non consegnate in tutte le righe; a novembre le stampe giornaliere danno le stesse 97.278 consegnate dei mandati.

**Le definizioni.** «Consegnato» nel sito comprende il GLS Point. Senza, la percentuale è 82,1%. Il sito calcola anche una terza misura, la «resa del contratto», che conta pure la merce rimasta in deposito ed è più bassa (a novembre 83,1% contro 91,4%). Vanno tenute distinte.

### C.2 Costi unitari

|Mese 2026|€ per rotta|€ per giornata GG|€ per affidata|€ per consegnata|€ per servizio|Ricavi ÷ costi|
|---|---:|---:|---:|---:|---:|---:|
|gennaio|383,97|406,70|6,61|7,47|6,51|1,148|
|febbraio|345,29|375,97|5,79|6,50|5,81|1,149|
|marzo|318,23|354,18|5,60|6,23|5,52|1,150|
|aprile|451,64|483,80|7,53|8,52|7,38|1,156|
|maggio|358,58|394,72|6,42|6,98|6,15|1,152|
|giugno|355,03|356,98|6,04|6,59|5,83|1,161|
|luglio|378,46|415,22|6,12|6,98|6,09|1,147|
|agosto|529,67|585,57|9,14|11,07|9,92|1,147|
|settembre|285,18|306,10|4,55|5,10|4,50|1,147|
|ottobre|357,72|396,03|5,94|6,62|5,83|—|
|novembre|343,28|387,48|5,57|6,09|5,45|1,112|
|**Gennaio–novembre**|**365,35**|396,77|6,14|6,87|6,06|—|

«Servizio» = consegnate + GLS Point + ritiri fatti + ritiri al GLS Point (campo «Totale Servizi» del mandato). Le colonne GG e servizio sono elaborazioni di questa analisi. «Contabilità» vuol dire costi effettivi più accantonamenti.

### C.3 Quanto è diversa una rotta dall'altra

| Per rotta, gennaio–novembre | 10% più basso | Metà | 10% più alto |
|---|---:|---:|---:|
| Affidate | 16 | 67 | 83 |
| Consegnate | 14 | 59 | 78 |
| Ritiri fatti | 0 | 5 | 15 |
| Fermate totali | 19 | 59 | 76 |

### C.4 Per tipo di mezzo (novembre 2026)

Elaborazione di questa analisi: canoni e rotte sono dati del sito, la divisione dell'uno per l'altro no.

|Tipo di mezzo, novembre 2026|Rotte|Mezzi a noleggio (equivalenti a mese pieno)|Canoni €|Canone per rotta €|Affidate per rotta|Consegnato %|Ritiri fatti per rotta|
|---|---:|---:|---:|---:|---:|---:|---:|
|VAN|1.127|75,7|62.314|55,29|67,9|90,3|3,9|
|CASSONATO|395|20,0|28.535|72,24|67,8|94,6|13,5|
|SPONDA|109|6,0|9.694|88,93|17,0|89,0|5,5|
|MOTRICE|60|3,0|7.500|125,00|20,7|97,4|11,2|

### C.5 Campi operativi

|Informazione|Campo|Disponibile|Note|
|---|---|---|---|
|Data della rotta|`MandatoRiga.data`|Gennaio–22 dicembre 2026|—|
|Codice rotta|`MandatoRiga.pda`|Sì|È il palmare, non un codice di percorso|
|Station|—|Una sola: filiale E3|—|
|Autista|`GlsLogGiro.persona`|Da metà marzo|Codice interno; dato personale, escluso da questi file|
|Mezzo|`GlsLogGiro.targa`, `Vehicle.tipoMezzo`|Da metà marzo; oltre il 97% delle rotte da settembre|—|
|Chilometri|`TelematicaGiorno.km`|Da settembre, meno di metà delle rotte|`GlsLogGiro.km` è il contachilometri|
|Ore|`GlsLogGiro.e1`, `u1`, `e2`, `u2`|Da aprile|Arrivo, partenza, rientro, fine: non ore pagate|
|Affidate|`cons_affid`|Tutto il 2026|—|
|Consegne tentate|—|Non come campo|Si avvicinano alle affidate meno i motivi «non uscite»|
|Riuscite|`cons_fatte` + `cons_shop`|Tutto il 2026|—|
|Non riuscite|`cons_non_fatte`|Tutto il 2026|Motivi in `GlsConsegneGiorno.motivi`|
|Ritiri|`rit_fatti`, `rit_non_fatti`, `rit_shop`|Tutto il 2026|Le stampe giornaliere contano i ritiri in modo diverso|
|Colli e chili|`cons_col_aff`, `cons_kg_aff`|Tutto il 2026|1.109.531 colli e 8.100 tonnellate gennaio–novembre|
|Ricavi, costi, margine per rotta|—|**No**|Solo per mese|

Gli importi dentro i mandati sono sempre a zero: il mandato dà i volumi, non i prezzi.

---

## D. Esempio di costificazione

Rotta reale del **16 settembre 2026**, furgone diesel, giornata intera. Identificativo anonimizzato: ROTTA-A.

| Dato operativo | Valore |
|---|---:|
| Affidate | 65 |
| Consegnate | 64, di cui 5 al GLS Point |
| Non consegnate | 1 |
| Ritiri fatti / non fatti | 9 / 1 |
| Fermate di consegna / di ritiro | 57 / 10 |
| Chilometri (telematica) | 93 |
| Dall'arrivo in sede alla fine | 8 ore e 8 minuti |

**Costo secondo il sito**

|Voce|Totale settembre 2026|÷ rotte|Costo attribuito alla rotta|
|---|---|---|---|
|Personale|323.170,91 €|1.566|206,37 €|
|Furgoni|82.142,82 €|1.566|52,45 €|
|Carburante|31.509,58 €|1.566|20,12 €|
|Elettricità|81,96 €|1.566|0,05 €|
|Pedaggi|14,30 €|1.566|0,01 €|
|Parcheggi|0,00 €|1.566|0,00 €|
|Altri|9.677,15 €|1.566|6,18 €|
|**Totale costi**|**446.596,72 €**|1.566|**285,18 €**|
|Ricavo|512.307,40 €|1.566|327,14 €|
|Margine|65.710,68 €|1.566|41,96 €|

Lo stesso giorno una rotta con metà dei pacchi avrebbe avuto lo stesso identico costo.

**Cosa si può dire in più sul mezzo** (elaborazione, non è nel sito): il canone è 640 € al mese e il contratto parte dal 3 settembre, quindi 28 giorni su 30: 597,33 €. Nel log il furgone risulta uscito 16 giorni: 37,33 € per uscita, contro i 52,45 € medi. Personale e carburante di quella rotta non si possono ricostruire senza dati personali o consumi per targa.

---

## E. Criticità

Nessuna è stata corretta: sono segnalazioni.

|N.|Cosa|Prova|Impatto possibile|Gravità|
|---|---|---|---|---|
|1|Il costo della singola rotta non esiste: ogni rotta dello stesso mese costa uguale|`perRotta` divide i totali del mese per le rotte|Un furgone con 80 pacchi e una motrice con 20 hanno lo stesso costo. Una tariffa unica può essere in perdita su alcune rotte senza che si veda|Alta|
|2|Il margine passato non misura la redditività: il ricavo nasce dai costi|Ricavi ÷ costi tra 1,147 e 1,161 in tutti i mesi con la contabilità (gennaio–settembre)|Oggi un costo in più si recupera in fattura. Con una tariffa fissa diventa a carico nostro|Alta|
|3|Mancano i costi generali (7%) e lo staff|`gruppoGls` esclude lo staff; il 7% di struttura compare solo nella formula della fattura|Il 7% vale circa 25,57 € per rotta. Lo staff accantonato in contabilità da aprile a settembre è 13.252 €|Alta|
|4|Il personale di ottobre è probabilmente troppo alto|`lavoroGls` dovrebbe togliere gli accantonamenti del mese prima, ma settembre non è salvato in Costi GLS: la sottrazione vale zero|Non quantificabile con certezza. Ordine di grandezza: gli accantonamenti di ottobre sono 30.756 €, circa 20 € per rotta|Media|
|5|Due regole diverse per il personale nello stesso anno|Gennaio–settembre: buste pagate nel mese. Ottobre–novembre: competenza, con accantonamenti|I mesi non sono del tutto confrontabili tra loro|Media|
|6|La busta del mese contiene le variabili del mese prima|Trasferte, straordinari, assenze e ferie del mese M sono nella busta di M+1. A settembre la variazione ferie vale −57.617 €|Settembre risulta più basso del vero (285 €) e agosto più alto (530 €). Il singolo mese non va usato: vale il periodo|Media|
|7|Le stime usano forfait per danni, telefoni, energia|Ottobre e novembre: altri costi 2.620 € al mese; danni 4.050 € fissi|La media degli altri costi da gennaio a settembre è 10.504 €: circa 8.000 € in meno al mese, 5 € per rotta|Media|
|8|Canoni di scheda e contabilità non coincidono|Settembre: canoni calcolati dal sito 105.112 €; furgoni in contabilità 82.143 €, danni e multe compresi|Se la differenza fosse tutta un eccesso di stima, ottobre e novembre sarebbero troppo alti di circa 23.000 € al mese, 14 € per rotta. Può dipendere anche da fatture registrate in un altro mese|Media|
|9|Una mezza giornata vale una rotta intera|2.550 rotte su 16.101 hanno GG 0,5; portano in media 25 spedizioni contro 66|Per rotta 365,35 €; per giornata GG 396,77 €: l'8,6% in più. Se GLS paga a GG, la tariffa va fatta su GG|Alta|
|10|Le penali di GLS sono quasi assenti dai costi|Mandati gennaio–novembre: 20.406,50 €. In contabilità: 1.064,38 €, solo agosto e settembre|1,20 € per rotta in media. Non è chiaro se le altre siano state trattenute altrove|Bassa oggi, alta con una tariffa a risultato|
|11|La fattura stimata dal sito non segue il foglio Excel dell'open book|`mezziGls` comprende i danni; il foglio li esclude (P67) e comprende l'energia elettrica (P63)|Ricavo stimato più alto di circa 2.900 € al mese (novembre e dicembre)|Bassa|
|12|Ricavi di ottobre assenti|La stima richiede i costi di settembre salvati in Costi GLS, che non ci sono, anche se la contabilità di settembre c'è|Il margine annuo si legge su 10 mesi|Bassa|
|13|L'elettricità è registrata a salti|Aprile 0 €; maggio–agosto 1.229,52 € fissi; settembre 81,96 €|Il costo per rotta elettrica (3,67 €) è poco affidabile|Bassa|
|14|Classificazioni imperfette|Auto a noleggio (tipologia AUTO, circa 1.000 € al mese) e penali stanno negli altri costi; i danni accantonati (fornitore «DANNI») stanno nei furgoni|Il totale non cambia, cambia la composizione|Bassa|
|15|Le spedizioni affidate non sono spedizioni uniche|Tra i motivi c'è «assente, secondo passaggio» (8.189 righe): lo stesso pacco conta ogni giorno in cui esce|La percentuale è per uscita, non per spedizione. In un contratto a consegnato va deciso quale si usa|Alta per il Piano C|
|16|I costi coprono consegne e ritiri insieme|Il costo per consegnata divide tutto per le consegne|Sommare una tariffa per consegna piena e una per ritiro farebbe pagare due volte lo stesso costo|Alta per il Piano B|
|17|I volumi contano anche le righe fuori perimetro|`totaliMandato` prende tutti i palmari; le rotte solo quelli nostri|157 spedizioni su 957.850 (solo marzo): trascurabile|Nulla|
|18|Arrotondamenti|Ogni voce si arrotonda al centesimo dopo la divisione|Al massimo qualche centesimo per rotta|Nulla|

**Costi fissi e variabili.** Il sito non li distingue. Dividendo tutto per le rotte tratta come variabili anche i fissi: buste, canoni, telefoni. Nei fatti solo carburante, trasferte, straordinari e una parte dei somministrati seguono le rotte.

**Costi doppi.** Non ne ho trovati nel totale GLS: i pedaggi della contabilità e quelli di Telepass non si sommano mai.

---

## F. Integrazione con il modello tariffario

### Piano A: tariffa per rotta

| Dato | Disponibile? | Valore o limite |
|---|---|---|
| Costo medio per rotta | Sì | 365,35 € (gennaio–novembre) |
| Costo medio per giornata GG | Sì, ricavabile | 396,77 € |
| Mese più basso e più alto | Sì, ma influenzati dalle buste | settembre 285,18 €, agosto 529,67 € |
| Costo minimo di una rotta | **No** | Il sito non ha costi diversi da rotta a rotta |
| Distribuzione dei costi tra rotte | **No** per i costi, sì per i volumi | Affidate per rotta: 10% sotto 16, metà sotto 67, 10% sopra 83 |
| Costo per tipo di mezzo | Solo canoni e volumi | Il personale per tipo non c'è |
| Costo per station | Una sola | Castel Maggiore (filiale E3) |
| Costo per periodo | Sì, mese per mese | 11 mesi del 2026 |

**Come usarli.** Partire da 365,35 € (o 396,77 € se GLS paga a giornata), aggiungere costi generali, staff, penali attese e margine. Fissare un minimo di rotte al mese, perché agosto mostra cosa succede quando le rotte calano e i costi no.

### Piano B: tariffa per spedizione e modello misto

| Dato | Disponibile? | Valore o limite |
|---|---|---|
| Costo per spedizione affidata | Sì | 6,14 €, ma comprende tutto il costo dei ritiri |
| Costo per servizio (consegnate + ritiri fatti, GLS Point compreso) | Sì, ricavabile | 6,06 € su 970.243 servizi |
| Costo per ritiro | **No** | Nessuna divisione dei costi tra consegne e ritiri |
| Base per dividere consegne e ritiri | Sì | Fermate: 746.617 di consegna (85,7%) e 124.500 di ritiro (14,3%) |
| Relazione tra volumi e costi | Debole | Correlazione tra costi e spedizioni 0,37; tra costi e rotte 0,40, su 11 mesi |
| Quota fissa e variabile | Da decidere, non da calcolare | Undici punti così dispersi non bastano per una stima statistica |

**Come usarli.** Non sommare il costo pieno per consegna e un costo pieno per ritiro. Dividere prima i costi con le fermate. Con questa ipotesi: 6,75 € a fermata, cioè 5,26 € per spedizione affidata e 7,67 € per ritiro fatto. **È un'elaborazione di questa analisi, non un numero del sito**: presuppone che ogni fermata costi uguale.

### Piano C: tariffa sul consegnato

| Dato | Disponibile? | Valore o limite |
|---|---|---|
| Percentuale di consegna 2026 | Sì | 89,4% da gennaio a novembre |
| Solo a mano, senza GLS Point | Sì | 82,1% |
| Costo per consegna riuscita | Sì | 6,87 €, ritiri compresi nel costo |
| Impatto delle non riuscite | Sì, in quantità | 101.470 uscite senza consegna |
| Perché non riescono | Sì, dalle stampe giornaliere | Soprattutto assenti |
| Percentuale per spedizione unica | **No** | Servono i numeri di spedizione di tutto l'anno |

**Sensibilità.** La tariffa di pareggio è il costo totale diviso le consegne riuscite. A costi e affidate uguali, ogni punto di consegnato in meno vale 9.578 consegne in 11 mesi: alla tariffa di pareggio di 6,87 € sono 65.796 € di ricavo, l'1,1% del totale. Con 82,5%, il valore di agosto, il ricavo sarebbe più basso del 7,7%.

---

## G. Informazioni mancanti

1. **Regole del nuovo contratto**: si paga a rotta o a giornata GG? Una mezza giornata quanto vale? La consegna al GLS Point è una consegna riuscita?
2. **Costi generali reali** (staff, sede, amministrazione, assicurazioni): il 7% è una percentuale di contratto, non un costo misurato.
3. **Costo di ottobre–dicembre dalla contabilità**: oggi arriva fino a settembre.
4. **Ricavi di ottobre** e fatture vere: in contabilità sono quasi tutte «da emettere».
5. **Dove sono finite le penali** dei mandati che non risultano in contabilità.
6. **Cosa coprono i canoni** (assicurazione, manutenzione, gomme, franchigie) per ogni noleggiatore.
7. **Costo del personale per tipo di mezzo** e quota di chi non guida (coordinatori, dispatcher).
8. **Chilometri di tutte le rotte**: la telematica ne vede meno di metà.
9. **Spedizioni uniche e secondi passaggi** su tutto l'anno.
10. **Volumi garantiti da GLS** e previsioni 2027.
11. **Magazzino**: i mandati hanno anche arrivi e partenze del deposito. Va confermato che costi e ricavi del magazzino non siano nel CDC 5565.
12. **Aumenti attesi nel 2027**: contratto di lavoro, canoni, carburante.

---

## Conclusione

Il sito è affidabile per **volumi, rotte e costo medio del periodo**. Non può dire quanto costa una rotta precisa, un ritiro o un tipo di mezzo.

Per la tariffa: usare il periodo gennaio–novembre e non un mese solo; aggiungere i costi che oggi non ci sono; scegliere prima se il divisore è la rotta, la giornata GG o l'uscita; ricordare che con una tariffa fissa il rischio dei volumi passa da GLS a Professional Solutions.
