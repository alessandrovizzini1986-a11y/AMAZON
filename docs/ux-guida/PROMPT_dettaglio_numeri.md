# Ogni numero si apre: dal riepilogo al dettaglio

Richiesta del titolare (9/12/2026), con un esempio: in Anagrafica HR la tessera «A termine: 1» non si apriva, mentre doveva portare al nome della persona e alla data in cui scade il contratto. «Il sito deve essere smart, intelligente e connesso: se vedo qualcosa e voglio saperne di più devo poterne sapere di più, cliccandoci o passandoci sopra col dito.»

## La regola

Ogni numero di sintesi del sito (tessere, totali, conteggi, semafori, celle di riepilogo, badge «N casi») deve portare al suo dettaglio:

1. **Con un clic o un tocco:** il numero è un collegamento all'elenco delle righe che lo compongono, già filtrato (per esempio l'elenco delle persone a termine, ordinato per scadenza). Se le righe stanno nella stessa pagina, il clic filtra la pagina; se stanno in un'altra, ci porta con i filtri già messi.
2. **Passandoci sopra (o tenendo premuto da telefono), quando le righe sono poche:** l'anteprima delle righe (fino a 10–15: nome e il dato che conta, per esempio la scadenza), con il collegamento «vedi tutti».
3. **Dal dettaglio alla fonte:** ogni riga del dettaglio porta al documento o alla scheda (persona, busta, fattura, targa, file).
4. **Il dettaglio dice cosa sta mostrando:** titolo con il filtro attivo («A termine — 1 persona») e il modo per toglierlo.

Un numero che non porta da nessuna parte è un difetto, come un numero sbagliato.

## Come si lavora

1. **Inventario.** Per ogni pagina del menu (e ogni scheda), l'elenco dei numeri di sintesi con: dove sono, cosa contano, se oggi portano al dettaglio (sì / no / solo «i»), dove dovrebbero portare. Si cerca nel codice: tessere (`KpiCard`, `Tessera`, riquadri con numeri grandi), totali di tabelle, conteggi nei titoli, badge, semafori. Il verbale va in `docs/ux-guida/DETTAGLIO_NUMERI_<data>.md`, senza nomi né importi.
2. **Un componente comune.** `NumeroDettaglio` (in `src/components`): numero cliccabile verso l'elenco filtrato più, se le righe sono poche, l'anteprima al passaggio del mouse o al tocco. Riusa `Suggerimento` per l'anteprima e i filtri che le pagine hanno già (parametri nell'indirizzo).
3. **Correzioni per pagina,** dalle più usate dal titolare: Anagrafica HR, Buste paga, Controlli, Cruscotto, Situazione per stazione, Mezzi, Costo della malattia, Costo per rotta, Telematica, Caricamenti. Ogni pagina toccata: tutte le tessere cliccabili, il dettaglio filtrato con il titolo che dice il filtro.
4. **Prova.** Per ogni numero corretto si controlla che il numero e le righe del dettaglio coincidano (stesso conto) e che il tocco da telefono funzioni.

## Regole

- Gli indirizzi delle pagine non cambiano; i filtri si aggiungono come parametri.
- Il dettaglio usa la stessa funzione che fa il numero (regola «il sito è collegato»): mai un secondo conto.
- Riservatezza come in `CLAUDE.md`: il dettaglio con nomi resta visibile solo a chi vede già quei nomi.
- Una pull request per gruppo di pagine, con test e build verdi.
- Alla fine si dice al titolare quali numeri ora si aprono e quali restano senza dettaglio e perché.
