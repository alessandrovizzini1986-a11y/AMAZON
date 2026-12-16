# Prompt: i dati sulle rotte sono collegati tra loro? Una sola verità per giorno e DS

Titolare, 16/12/2026, dopo l'accensione di Harmony nel giro:

> «Tutte queste informazioni che abbiamo nel sito sono connesse tra di loro? Altrimenti tutto è inutile e ridondante. Fatti un
> prompt ad hoc e cerchiamo di capire. Il numero di rotte dopo 2 settimane mi va a consuntivo con le fatture, perciò inutile fare
> questo lavoro di scaricamento [le 4 settimane indietro]: a me interessa solo per avere un dato live più veritiero possibile il
> giorno dopo il giro.»

## Cosa vuole il titolare
1. Niente dati scaricati «perché si può»: ogni dato deve servire a un numero che lui guarda, e lo stesso numero non deve avere
   due versioni in due pagine.
2. Le rotte hanno un ciclo di vita, e a ogni età del giorno c'è **una fonte sola che comanda**:
   - giorno futuro → forecast;
   - oggi → rotte assegnate lette dal giro (provvisorie);
   - da ieri fino alla fattura (circa due settimane) → il dato «il più veritiero possibile»: le rotte **pagate** di Harmony;
   - dopo la fattura → la fattura, e basta (consuntivo).
3. Harmony quindi serve solo nella finestra tra ieri e l'ultima settimana fatturata. Tornare più indietro è lavoro inutile.

## Com'è oggi (ricognizione del 16/12/2026 sul codice)

| Fonte | Cosa conta | Quando arriva | Chi la usa oggi |
|---|---|---|---|
| Fatture (`AmazonInvoiceLine`) | rotte pagate, definitive (`contaRotte`) | 1-2 settimane dopo | Fatturato, Conto economico, Cruscotto, Costo per pacco, Costo per rotta, Persone per le rotte, Anomalie, Forecast (backtest e «già fatturato»), Incentivi |
| Harmony (`HarmonyRotta`, `HarmonyGiorno`) | rotte e km che Amazon paga, per percorso | il giorno dopo | **solo** Incentivi Peak (dopo le fatture) e la sua tabella in Dati Amazon |
| Giro, rotte eseguite (`RottaGiorno`) | rotte fatte, contate «come le paga Amazon» con una regola (più di 10 pacchi, cargo 2 blocchi = 1, same day A + max(B, C)) | il giorno dopo | Rotte contro forecast (Dati Amazon, Cruscotto, widget e connettore), Incentivi (dopo Harmony), Qualità dei dati |
| Giro, rotte di oggi (`RottaLive`) | rotte assegnate oggi | oggi | Rotte contro forecast («oggi», provvisorio) |
| Forecast (`ForecastRoute`) | rotte previste | prima | Forecast, Cruscotto, Persone per le rotte, Rotte contro forecast, Incentivi (giorni futuri) |

Cosa non è collegato:
- **Il numero «live» che il titolare guarda** (Rotte contro forecast in Dati Amazon e nel Cruscotto, widget, connettore) non usa
  Harmony: usa le rotte eseguite del giro con una regola di conteggio che è un'approssimazione di quello che Amazon paga.
- **La stima del mese del Forecast** per le settimane passate ma non ancora fatturate usa ancora il forecast, anche quando
  Harmony sa già quante rotte Amazon paga.
- Solo Incentivi Peak ha la catena giusta (fattura > Harmony > giro > forecast, `rotteIncentivi` in
  `src/domain/incentivi/adattatori.ts`), ma è scritta per gli incentivi (linee ND e SD), non è riusata altrove.

Numeri della settimana del 13/12 (giorni 13, 14 e 15), giro contro Harmony:

| DS | Giro (regola) | Harmony (percorsi pagati) | Differenza |
|---|---|---|---|
| DER1 | 165 | 161 | −4 (MFN: 31 contro 28) |
| DER2 | 186 | 186 | 0 |
| DLO2 | 293 | 349 | +56 (same day: Harmony conta ogni ciclo, la regola A + max(B, C) no) |
| DLO4 | 184 | 202 | +18 (da capire: cargo bike a blocchi?) |
| DLO5 | 159 | 159 | 0 |
| DLZ2 | 172 | 172 | 0 |
| DVN1 | 227 | 242 | +15 (same day) |

Quindi: sul next day Harmony e la regola del giro coincidono (DER2, DLO5, DLZ2 uguali); dove ci sono same day, cargo e MFN
i due conti divergono perché contano cose diverse (percorsi contro «rotte come in fattura»). Per usare Harmony come dato live
va contato **per tipo di servizio con le stesse classi della fattura** (il tipo c'è in `HarmonyRotta.tipoServizio`), e la
verifica si fa sulla prima settimana che ha sia Harmony sia la fattura.

## Fatto subito
- Harmony nel giro legge solo la settimana in corso e le settimane **non ancora fatturate** (ultimo giorno fatturato per DS,
  stessa regola del Cruscotto): niente più 4 settimane indietro (`settimaneDaLeggere`, `fatturatoFinoAl`).

## Proposta (da decidere con il titolare prima di toccare i conti)
1. **Una funzione sola** `rotteDelGiorno(DS, giorno)` con la catena fattura > Harmony > giro > forecast, che dice anche la fonte
   e lo stato (definitivo, pagato da confermare, eseguito, previsto). La usano: Rotte contro forecast (Dati Amazon, Cruscotto,
   widget, connettore), la stima del mese del Forecast, Incentivi Peak (che oggi ha la sua copia).
2. **Harmony contato come la fattura**: per tipo di servizio, con le classi di `contaRotte` (next day, same day, MFN, cargo a
   blocchi), verificato sulla prima settimana con Harmony e fattura insieme; finché non torna, Harmony non sostituisce il giro
   nei same day e nel cargo.
3. **Raccordo in Controlli → Totali a confronto**: per ogni settimana fatturata, rotte Harmony contro rotte in fattura, per DS:
   è il controllo che dice se Amazon paga quello che Harmony mostrava (e prepara le contestazioni).
4. **Cosa si smette di scaricare o si declassa**: da decidere dopo il punto 2. Candidati: le rotte eseguite del giro restano per
   pacchi, durata e qualità, ma non comandano più il conteggio delle rotte dei giorni chiusi; i dati settimanali «salvati,
   recap in arrivo» (qualità e sicurezza) restano senza pagina: o si collegano o si smette di leggerli.

## Decisioni del titolare (16/12/2026): «sì a tutto, qualità e sicurezza collegali a una pagina»
Fatto lo stesso giorno:
- Harmony contato come la fattura: Harmony usa gli stessi nomi della fattura (tipo di servizio + durata = voce di fattura), quindi
  si classifica con `classifica` e si conta con le regole di `contaRotte` (`src/domain/harmonyRotte.ts`). Sugli ZIP veri i conti
  ora tornano con il giro a meno di poche rotte (DLO2 next 185 contro 190, same 109 contro 103; DER1 MFN 28 contro 31: sono le
  SWA eseguite e non ancora pagate).
- Rotte contro forecast (Dati Amazon, Cruscotto, widget, connettore): Harmony dove c'è, giro dove manca, con la fonte scritta.
- Stima del mese del Forecast: Harmony al posto del forecast nei giorni passati non ancora in fattura.
- Controlli → Totali a confronto → «Rotte: Harmony contro fattura».
- Qualità e sicurezza: pagina dedicata (vedi `PROMPT_qualita_sicurezza.md`).

## Domande al titolare (chiuse)
- Il numero live deve essere «rotte pagate secondo Harmony» anche per same day e cargo, o lì resta la regola della fattura?
- Va bene che la stima del mese usi Harmony per le settimane passate non ancora fatturate (rotte Harmony × tariffe in vigore)?
- I dati settimanali di qualità e sicurezza: collegarli a una pagina, o smettere di scaricarli?
