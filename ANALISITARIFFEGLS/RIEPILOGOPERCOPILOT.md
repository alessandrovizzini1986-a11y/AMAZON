# Riepilogo per Copilot: costo delle rotte GLS

Documento autonomo. Descrive come l'applicazione web di Professional Solutions S.r.l. calcola il costo delle rotte GLS e quali dati offre per un nuovo modello tariffario.
Dati letti il 28 dicembre 2026. Euro senza IVA. Nessun dato personale.

## 1. Le cinque cose da sapere prima di usare i numeri

1. **Il costo per rotta è una media mensile**, non il costo di una rotta precisa: costi del mese ÷ rotte del mese.
2. **365,35 € per rotta** è il costo diretto medio di gennaio–novembre 2026. **Non comprende** costi generali, staff e quasi tutte le penali.
3. **Il contratto attuale è open book**: GLS rimborsa i costi più il 7% di struttura e il 6,5% di margine. I ricavi seguono i costi, quindi **il margine storico non è un indicatore di redditività**.
4. **Una mezza giornata conta come una rotta intera.** Per giornata fatturata (GG) il costo è 396,77 €.
5. **Il costo copre insieme consegne e ritiri.** Non sommare un costo pieno per consegna e uno per ritiro.

## 2. Il sistema

Gestionale web (Next.js, TypeScript, PostgreSQL) che riceve file caricati a mano e li trasforma in costi, ricavi e volumi. GLS ha una sola sede: Castel Maggiore, filiale E3.

**Fonti**

|Fonte|Cosa dà|Periodo 2026|
|---|---|---|
|Mandati GLS|Rotte, affidate, consegnate, ritiri, fermate, colli, chili, penali|1 gennaio – 22 dicembre|
|Contabilità, centro di costo 5565|Costi e ricavi reali|Gennaio–settembre|
|Paghe voce per voce|Composizione del costo del personale|Gennaio, febbraio, marzo, settembre, ottobre|
|Presenze, costi delle persone, tariffe agenzia|Stima del personale|Ottobre e novembre|
|Schede dei mezzi|Canoni, tipo, contratto|Canoni attuali e storia|
|Fuel card e Telepass|Carburante e pedaggi|Fino a novembre|
|Log giornaliero|Mezzo e orari di ogni rotta|Da metà marzo|
|Telematica|Chilometri|Da settembre, meno di metà delle rotte|

## 3. Logica e formule

```
costo per rotta (mese) = Σ costi del mese ÷ rotte del mese
costo per rotta (periodo) = Σ costi dei mesi buoni ÷ Σ rotte degli stessi mesi
```

- **Rotta** = riga del mandato con giornata GG maggiore di zero, della nostra società, escluse le motrici di terzi.
- **Personale** = buste pagate nel mese + somministrati + buoni pasto. Nelle stime: busta − accantonamenti del mese prima + accantonamenti del mese + somministrati.
- **Furgoni** = noleggi, pneumatici, danni e multe. Nelle stime: canone × giorni a noleggio ÷ giorni del mese, più 4.050 € al mese di danni.
- **Costo per affidata** = costi ÷ affidate. **Costo per consegnata** = costi ÷ (consegnate a mano + GLS Point).
- **Consegnato %** = (consegnate a mano + GLS Point) ÷ affidate.
- **Fattura open book stimata** = (lavoro, mezzi e carburante del mese prima + pedaggi di due mesi prima + persone attive × 166,67 €) × 1,07 × 1,065.

Mezzi fermi, assenze e personale che non guida restano nel totale e pesano sulle rotte fatte.

## 4. Costi 2026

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

**Composizione del costo per rotta, gennaio–novembre**

|Voce|€ per rotta|Peso|
|---|---:|---:|
|Personale|271,00|74,2%|
|Furgoni|71,38|19,5%|
|Carburante|15,93|4,4%|
|Elettricità (fino a settembre)|0,67|0,2%|
|Pedaggi|0,18|0,0%|
|Parcheggi|0,00|0,0%|
|Altri|6,20|1,7%|
|**Totale**|**365,35**|100%|

Solo i mesi con la contabilità (gennaio–settembre): 4.727.729 € ÷ 12.803 rotte = **369,27 €**; ricavi 5.440.959 €, cioè 424,98 € per rotta.

**Attenzione ai singoli mesi.** Agosto è alto perché ci sono poche rotte e costi fissi uguali. Settembre è basso perché la busta recupera le ferie. Usare il periodo.

## 5. Costi inclusi ed esclusi

| Inclusi | Esclusi o incompleti |
|---|---|
| Paga, contributi, TFR, 13ª e 14ª, ferie, straordinari, trasferte, malattia | Staff |
| Somministrati, buoni pasto | Costi generali e di struttura (il 7% è solo nella fattura) |
| Noleggi, pneumatici, danni, multe | Penali: 1.064 € in contabilità contro 20.407 € nei mandati |
| Carburante, energia elettrica, pedaggi | Assicurazione e manutenzione, se non sono nel canone |
| Telefoni, DPI, visite mediche, alberghi, materiali, software | Margine d'impresa |

## 6. Volumi 2026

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

**Costi unitari di gennaio–novembre**

|Base|Quantità|€ per unità|
|---|---:|---:|
|Rotta|16.101|365,35|
|Giornata GG|14.826,0|396,77|
|Spedizione affidata|957.850|6,14|
|Consegna riuscita (GLS Point compreso)|856.380|6,87|
|Servizio (consegne riuscite + ritiri)|970.243|6,06|
|Fermata (consegna + ritiro)|871.117|6,75|

Ogni riga divide **lo stesso costo totale**: sono alternative, non addendi. Giornata, servizio e fermata sono elaborazioni di questa analisi.

**Per tipo di mezzo (novembre)**

|Tipo di mezzo, novembre 2026|Rotte|Mezzi a noleggio (equivalenti a mese pieno)|Canoni €|Canone per rotta €|Affidate per rotta|Consegnato %|Ritiri fatti per rotta|
|---|---:|---:|---:|---:|---:|---:|---:|
|VAN|1.127|75,7|62.314|55,29|67,9|90,3|3,9|
|CASSONATO|395|20,0|28.535|72,24|67,8|94,6|13,5|
|SPONDA|109|6,0|9.694|88,93|17,0|89,0|5,5|
|MOTRICE|60|3,0|7.500|125,00|20,7|97,4|11,2|

## 7. Percentuale di consegna 2026

**89,4%** da gennaio a novembre: 856.380 su 957.850. Verificata: nessun doppione e nessuna riga che non torna.

- Senza GLS Point: 82,1%.
- Mese più basso: agosto 82,5%. Mese più alto: maggio 92,0%.
- **È per uscita.** Un pacco non consegnato che riesce il giorno dopo conta due volte tra le affidate. La percentuale per spedizione unica è più alta, ma non è disponibile.
- La «resa» del contratto GLS è un'altra misura, più bassa: conta anche la merce rimasta in deposito.
- Motivi principali delle mancate consegne nelle stampe: destinatario assente al primo passaggio 39.672, al secondo 8.189, indirizzo 8.398, chiuso 3.898, rifiutato 3.730. In 10.821 casi il motivo non c'è.

## 8. Criticità, dalla più importante

1. Costo uguale per tutte le rotte del mese: nessuna distinzione per mezzo, zona o volume.
2. Margine storico costruito dal contratto open book.
3. Costi generali e staff assenti. Il 7% vale circa 25,57 € per rotta.
4. Rotta e giornata GG non coincidono: 2.550 mezze giornate su 16.101 rotte.
5. Affidate contate per uscita, non per spedizione unica.
6. Ottobre e novembre sono stime. Ottobre è probabilmente troppo alto: non toglie gli accantonamenti di settembre, che nel sito non ci sono (ordine di grandezza 30.000 €).
7. Canoni stimati e contabilità non coincidono: a settembre 105.112 € contro 82.143 €.
8. Penali quasi assenti dai costi.
9. Relazione tra volumi e costi debole (correlazione 0,40 con le rotte, 11 mesi): non ricavare da qui una quota fissa e una variabile.

## 9. Uso nei tre piani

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

## 10. Informazioni mancanti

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

## 11. Istruzioni per chi costruisce il modello

- Usare **365,35 €** come costo diretto medio, dichiarandolo parziale. Mostrare a parte costi generali, staff, penali e margine, come ipotesi modificabili.
- Tenere separati **dati reali** (gennaio–settembre), **stime** (ottobre–novembre) e **ipotesi**.
- Non usare la media delle medie: sempre somma ÷ somma.
- Provare ogni piano su un mese pieno (novembre), un mese debole (agosto) e sul periodo intero.
- Confrontare i tre piani a parità di ricavo totale, così le differenze mostrano solo il rischio.
- Non inventare i dati del punto 10: chiederli.
