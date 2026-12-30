# Prompt per aggiungere GLS al widget del telefono

Si incolla nell'app Claude sul telefono, nella chat del widget. Il connettore FleetDSP deve essere collegato.

---

Aggiungi GLS al mio widget FleetDSP. Tutto quello che c'è già su Amazon e sui furgoni resta com'è: stessi numeri, stessi colori, stessa posizione.

I dati vengono dallo strumento `stato_flotta` del connettore FleetDSP, campo `gls`. Leggi una volta la risposta vera prima di disegnare. Non aggiungere altre fonti.

Metti un interruttore in alto: **Amazon | GLS**. All'apertura resta su Amazon. Amazon e GLS non si sommano mai.

Nella vista GLS, dall'alto:

1. **Oggi.**
   - Se `gls.oggi.live` c'è: rotte, spedizioni affidate, consegnate finora, produttività, e «provvisorio, letto alle …» con l'ora di `alle`.
   - Se è null: scrivi «Oggi previste N spedizioni» con `gls.oggi.previste` e sotto, in piccolo, «Dati live non ancora collegati». Se le previste sono 0 scrivi «Oggi deposito chiuso». Se sono null scrivi «—».
2. **Ultimo giorno chiuso**, da `gls.ultimoGiorno`: la data scritta per esteso, rotte, affidate, consegnate con la percentuale, produttività.
3. **Questa settimana**, da `gls.settimana`: affidate in grande, poi rotte, consegnate % e produttività. Accanto la differenza con `stessiGiorniPrima`, in numero e in %. Scrivi «fino a …» con `finoAl`. Se `numeri` è null scrivi «Questa settimana non c'è ancora nessun mandato». Se `senzaMandato` non è vuoto scrivi quanti giorni mancano.
4. **Storico**: due grafici piccoli a barre, le spedizioni affidate degli ultimi giorni (`storico.giorni`) e delle ultime settimane (`storico.settimane`), con la produttività scritta sopra ogni barra. Una settimana con `completa` = false ha la barra più chiara.

Regole:

- Produttività = spedizioni affidate per rotta: è già pronta in `affidatePerRotta`, non ricalcolarla. Scrivi «56,7 per rotta».
- Colore solo su `consegnatePct`: rosso sotto `soglie.rosso`, giallo sotto `soglie.giallo`, altrimenti verde. Accanto al colore metti sempre una parola o un segno. Senza soglia, niente colore.
- null è un dato che manca: scrivi «—», mai zero.
- Numeri all'italiana: 5.768 e 56,7. Date come «mercoledì 23 dicembre».
- Se `gls` è null o non c'è, scrivi «GLS non si legge adesso» e lascia Amazon com'è.
- Tutto deve stare nello schermo senza scorrere di lato.

Quando hai finito mostrami il widget e scrivimi i numeri che hai letto, così li confronto con il sito.
