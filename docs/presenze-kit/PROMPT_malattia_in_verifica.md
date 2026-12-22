# Malattia e certificati dentro la Verifica tracking

Titolare, 22/12/2026: «il sito che ha tutti questi file malattie è così intelligente da usarli nel controllo dei tracking?
Magari mettiamo ferie o a lavoro gente che è in malattia» → «aggiungile alla Verifica degli operations e dell'ufficio e manda
una notifica a tutti e spiega loro come leggere queste verifiche» → «indicami sempre fino a che giorno arrivano le malattie,
settimanalmente caricherò un file nuovo».

## Cosa c'era

Il confronto giorno per giorno tra tracking dei dipendenti e certificati (`controlloGiorni`) esisteva dal 20/12/2026, ma lo
vedeva solo il titolare (pagina dei certificati, riquadro di Fine mese, semaforo). Chi il tracking lo corregge non riceveva niente.

## Cosa fare

1. Le tre liste del confronto diventano **righe della Verifica**, come gli altri errori, con stato e nota:
   - ore di lavoro in un giorno coperto da un certificato;
   - ferie, ROL, permesso o non retribuita in un giorno coperto da un certificato;
   - malattia nel tracking senza un certificato (solo per i giorni di cui i certificati sono già arrivati).
2. **Le calcola il sito, mai il browser**: i certificati non arrivano al computer di chi fa la verifica. Una riga dice il
   giorno e cosa non torna, niente del certificato.
3. Un operations vede e crea solo le righe delle sue station; i giorni del tracking che manda valgono solo per le persone
   che il sito conosce nelle sue station.
4. Una riga sparisce da sola quando il tracking è corretto. Se il confronto non si può fare, le righe salvate non si toccano.
5. **Sempre in vista fino a che giorno sono arrivati i certificati**, prima e dopo la verifica.
6. Una spiegazione nella pagina, scritta per chi il file lo corregge e per l'ufficio, e un avviso a tutti quelli che usano
   la Verifica.

## Cosa non fare

- Niente conti nuovi: stesso confronto della pagina dei certificati.
- Niente somministrati (non sono nel registro) e niente GLS.
- Il riquadro con i numeri del mese e la pagina dei certificati restano del solo titolare.
- Nessun nome di persona e nessun altro cliente nel repo; le prove usano dati inventati.
