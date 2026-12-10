# Velocità del sito

Richiesta del titolare (10/12/2026): «capisco che ci sono molti dati, ma la sua lentezza è inaccettabile».

## Obiettivo

Ogni pagina usabile in fretta, da computer e da telefono, con i dati veri:

| Misura | Soglia |
|---|---|
| Risposta del server (prima risposta HTML) | sotto 1 s per le pagine pesanti, sotto 400 ms per le altre |
| Pagina pronta da usare su telefono (rete 4G, processore rallentato ×4) | sotto 3 s |
| Peso dei dati mandati al browser | sotto 500 kB per pagina |
| Clic su un filtro o su una scheda | risposta visibile sotto 300 ms (subito un segno che sta caricando) |

## Come si lavora

1. **Misura prima di toccare.** Per ogni pagina del menu, sulla copia locale con i volumi veri dove possibile (e sul database pubblicato per i tempi delle query): tempo del server, query più lente, peso dell'HTML e dei dati React, tempo di blocco del telefono. Verbale in `docs/ux-guida/VELOCITA_<data>.md`, dalla pagina più lenta, senza nomi né importi.
2. **Trova la causa, pagina per pagina.** Le cause tipiche, nell'ordine in cui si controllano:
   - lo stesso conto pesante rifatto più volte nella stessa richiesta o in pagine diverse (Conto economico, Cruscotto, Costo per pacco, controlli, semafori);
   - query che leggono tabelle intere quando basta un mese o un aggregato;
   - query in fila che potevano partire insieme;
   - righe mandate al browser in forma completa quando basta un riassunto;
   - componenti pesanti caricati anche quando la loro scheda è chiusa.
3. **Rimedi, nell'ordine:**
   - **un conto, una volta:** i calcoli pesanti si fanno una volta e si tengono in cache sul server (`unstable_cache` con etichette), e la cache si svuota quando arriva un file nuovo che li cambia (caricamenti, import, salvataggi);
   - query solo sul periodo che serve, aggregati nel database, indici dove mancano;
   - query in parallelo;
   - nel browser solo quello che si vede: righe compatte, dettagli caricati quando si apre la scheda;
   - pagina che appare subito con lo scheletro (`loading.tsx` / `Suspense`) mentre arrivano i numeri pesanti.
4. **Rimisura** con lo stesso metodo e scrivi prima/dopo nel verbale.

## Regole

- Nessun numero deve cambiare: la cache restituisce lo stesso conto (si confrontano i totali prima e dopo).
- Quando un dato in cache può essere vecchio, la pagina dice di quando è il conto (come il Cruscotto: «conti fatti alle …») e si rinfresca da sola dopo un caricamento.
- Niente spazio o banda in più su Vercel e Neon oltre il necessario (indicazione del titolare).
- Una pull request per gruppo di rimedi, test e build verdi, con i tempi prima e dopo nella descrizione (senza importi).
