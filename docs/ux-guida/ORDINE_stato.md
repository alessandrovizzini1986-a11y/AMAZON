# Ordine del sito: a che punto è il lavoro

*Questo file serve a chi riprende il lavoro (la stessa sessione dopo una pausa, o una sessione di riserva). Si aggiorna a ogni
passo. Il prompt di lavoro è `PROMPT_ordine_sito.md`; il verbale finale sarà `ORDINE_2026-12-23.md`.*

## Chi lavora

Una sessione sola alla volta. Prima di toccare qualcosa:

```
NEON_URL=… node scripts/battito-sessione-neon.mjs ordine-sito leggi
```

- ultima riga `FINITO` → non c'è niente da fare;
- ultima riga con meno di 180 minuti → qualcuno sta lavorando: non fare niente;
- ultima riga `PRESO_IN_CARICO` scritta da un'altra sessione → il lavoro è suo: non fare niente;
- altrimenti prendi in carico (`scrivi <chi> PRESO_IN_CARICO "…"`) e poi scrivi un battito `IN_CORSO` a ogni passo.

Il titolare ha chiesto (23/12/2026) che il lavoro riparta da solo dopo ogni limite fino alle 13:00 del 24/12/2026 (ora
italiana) e che, se la sessione principale resta ferma, continui una sessione di riserva. Dopo le 13:00 non si riparte più da
soli.

## Passi

| # | Passo | Stato |
|---|---|---|
| 1 | Prompt di lavoro (`PROMPT_ordine_sito.md`) | fatto |
| 2 | Misura di tutte le pagine (telefono e computer) e uso vero di dicembre | fatto (numeri nel verbale) |
| 3 | Studio: una scheda per pagina, cinque letture di traverso, proposte, verifica avversaria, piano | fatto il 24/12 alle 00:26 |
| 4 | Verbale `ORDINE_2026-12-23.md` e piano `ordine/piano.json` nel repo | fatto |
| 5 | Correzioni del gruppo «si fa subito», un pacchetto alla volta, ognuno provato e pubblicato | fatto il 24/12: quattro ondate più la rilettura finale |
| 6 | Risposta al titolare: cosa è cambiato, cosa decide lui | da fare |

## Come si fa il passo 3, se va rifatto da capo

Un workflow con: dieci lettori per area (Oggi; Amazon fatture; Amazon dati; GLS; Soldi; Persone; Presenze; Mezzi; Controlli e
archivio; Aiuto), ognuno con la scheda di ogni pagina della sua area; cinque lettori di traverso (menu e nomi; tutti i
caricamenti; lo stesso numero in più pagine; i lavori che si ripetono; avvisi, semafori e «cosa manca»); tre sintesi per
principio e un elenco solo; verifica avversaria a gruppi; un critico che dice cosa manca; un piano a pacchetti. Tutti in sola
lettura.

## Come si fa il passo 5

- Solo le proposte con cestino «subito» e verdetto «sì» o «con correzioni» (applicando le correzioni). Quelle «titolare» restano
  domande per lui: non si fanno.
- Un pacchetto alla volta: modifica, `npx tsc --noEmit -p .`, `npx vitest run`, prova in locale su computer (1280) e telefono
  (390): nessuno scorrimento di lato, nessun errore di pagina. Poi commit e `scripts/pubblica-pr.sh "titolo" corpo.md`.
- Se un test non passa e non è chiaro perché, o c'è un dubbio su un numero o su chi vede cosa: non si pubblica. Si lascia il
  ramo com'è e si scrive qui cosa è successo.
- Dopo ogni pacchetto: una riga qui sotto e un battito.

## Diario

- 23/12/2026 sera: prompt scritto, 114 pagine misurate, studio lanciato.
- 24/12/2026, 00:26: studio finito (125 schede, 160 proposte, 18 pacchetti da fare subito, 12 decisioni per il titolare).
- I pacchetti si fanno a ondate, ognuno in una copia di lavoro sua, poi si uniscono e si pubblicano insieme: prima ondata 1, 6, 8, 12, 16; seconda 3, 4, 9, 10, 15; terza 5, 7, 11, 14, 17; quarta 2, 13, 18.
- 24/12/2026, 01:05: prima ondata unita e provata (pacchetti 1, 6, 8, 12, 16): 114 pagine aperte senza fallire, telefono da 555 a 509 schermate; corretto per tutte l'errore di accensione delle tabelle lunghe. In pubblicazione. Seconda ondata in corso nelle copie `/home/user/wt/p03…p15`.
- 24/12/2026, 01:26: seconda ondata unita e provata (3, 4, 9, 10, 15): 0 errori e nessuno scorrimento di lato su 114 pagine, telefono da 555 a 471 schermate; con la data finta del 5 gennaio 2027 le pagine per anno si aprono sul 2026 e lo dicono. Terza ondata (5, 7, 11, 14, 17) in corso.
- 24/12/2026, 01:55: terza ondata unita e provata (5, 7, 11, 14, 17): 0 errori su 114 pagine, telefono da 555 a 443 schermate. Quarta e ultima ondata in corso (2, 13, 18 e il 19: difetti trovati per strada).
- 24/12/2026, 02:25: quarta ondata unita e provata (2, 13, 18, 19). Prima di pubblicare: confronto dei numeri sui dati veri e rilettura finale di tutta la notte.
- 24/12/2026, 03:20: rilettura finale di tutto l'insieme da cinque punti di vista (accessi, numeri, frasi, collegamenti, prova nel browser), ogni difetto riverificato: 23 segnalazioni, 21 confermate e corrette (alcune contate due volte, sei c'erano già prima), 2 non erano difetti. Nessun dato mostrato a chi non deve. Prove rifatte: 114 pagine senza errori, telefono da 555 a 449 schermate, computer da 261 a 236.
- 24/12/2026: il titolare ha risposto alle 12 decisioni (tabella nel verbale). In lavoro i pacchetti 21–25, poi 26 e 27; per P09, P10, P11, P16 e P21 prima si misurano i numeri.
- 24/12/2026, 07:20: primo gruppo di decisioni (pacchetti 21–25) unito e provato: 2.138 test, 114 pagine senza errori, telefono da 555 a 439 schermate, computer da 261 a 233. Sui dati veri, a parità di dati, cambiano solo i numeri che dovevano cambiare: rotte previste della Giornata (ora uguali a Dati Amazon in tutte le station), volumi GLS di marzo (i pacchi dei terzi), una voce nuova nelle Decisioni (file GLS), consuntivo contabile non più «da guardare» (la scadenza è fine dicembre). Rimborsi identico. In lavoro: 26, 27, 28 (richiesta n. 13), 29.
- 24/12/2026, 07:30: primo gruppo online (PR 464). Soste del giro GLS (pacchetto 28, richiesta n. 13) unite: migrazione applicata, autisti abbinati e soste scritte sul database vero prima della pubblicazione. In lavoro 26, 27 e 29.
- 24/12/2026: secondo gruppo (26, 27, 29) unito. Rilettura dell'insieme: 11 difetti nei punti di contatto, verificati, corretti in due copie e riletti di nuovo (altri 3, corretti).
- 24/12/2026: secondo gruppo provato: 2.273 test, 114 pagine senza errori, telefono 442 schermate, computer 234. Sui dati veri cambiano solo i numeri decisi dal titolare e quelli che ne derivano (costo per pacco, margini di ottobre–dicembre, anomalie dei furgoni).
