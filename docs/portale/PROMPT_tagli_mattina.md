# Tagli della mattina (rotte annullate in ritardo da Amazon)

Richiesta del titolare, 17/12/2026: «considerato che quando ho le fatture ho il dato completo, posso poi avere un file
scaricabile che giorno per giorno, pivottabile poi settimana per settimana, mi indica quando e quante volte tagliano la
mattina? il giorno più frequente, la settimana e il mese peggiore? fatti un prompt da analista, fatti una ragionata e procedi».

## Prompt da analista

Sei l'analista di un'azienda di consegne che lavora per Amazon in 7 station. Amazon ogni giorno conferma un numero di
rotte; a volte la mattina stessa ne toglie alcune («taglia»). Una rotta tagliata in ritardo non si fa, ma Amazon la paga
con una voce a parte, più bassa della rotta. Il titolare vuole capire **quando** succede, per organizzare persone e
furgoni: non gli serve un numero solo, gli serve la forma del fenomeno.

Rispondi, con i soli dati delle fatture (il dato ufficiale), a queste domande:

1. Quante rotte sono state tagliate, in quanti giorni e in quante station?
2. In quale **giorno della settimana** tagliano di più?
3. Qual è stata la **settimana peggiore**? E il **mese peggiore**?
4. Quale station subisce più tagli?
5. Quanto pesa: le rotte tagliate sul totale delle rotte previste, e quanto Amazon ha pagato per i tagli.

Regole di metodo:

- Un dato per riga, giorno e station, così chi apre il file può farsi le sue tabelle pivot (per settimana, mese, giorno
  della settimana, station) senza chiedere altro.
- Ogni numero di sintesi deve tornare con il dettaglio (la «prova del 9»): i recap sono formule sulle righe.
- Un giorno senza tagli è uno zero vero solo se quel giorno è in fattura; un giorno non ancora fatturato non c'è.
- «Peggiore» va detto con il criterio: qui è chi ha **più rotte tagliate**; accanto c'è sempre la percentuale sulle rotte
  previste, perché una settimana con tante rotte ha anche più tagli.
- Niente cause inventate: i dati dicono quando e quanto, non perché.

## La ragionata

**Dove sta il dato.** In fattura i tagli sono le righe «AMZL Late Cancel - weekday / weekend» (e le correzioni
«Modifiche - <rotta> - AMZL Late Cancel»): il sito le classifica già `EXTRA_ABORT` (`src/domain/fatture/classifica.ts`).
Ogni riga ha giorno, station e quantità. Controllato su Neon il 17/12/2026: 3.295 righe da fine dicembre 2024, tutte
«Late Cancel», nessuna quantità negativa, nessun giorno e station presente due volte tra lo storico e le fatture con
numero. Quindi la quantità di quelle righe **è** il numero di rotte tagliate, senza correzioni.

**Harmony non basta.** Harmony dice gli annullamenti del giorno dopo (colonna «Annullamento AMZL in ritardo»), ma solo
per le settimane che il giro ha letto. Le fatture coprono due anni e sono il dato ufficiale: l'analisi usa le fatture.
Per le ultime due settimane, non ancora fatturate, c'è Harmony in Dati Amazon → Rotte e km pagati.

**Il denominatore.** «Quante volte» da solo inganna: a dicembre si fanno molte più rotte. Accanto alle rotte tagliate
metto le **rotte fatturate** dello stesso giorno e station, contate con la regola di Fatturato (`contaRotte`: cargo bike
mezza rotta, same day A + il maggiore tra B e C). Rotte previste = fatturate + tagliate; % tagliate = tagliate ÷ previste.

**Due modi di contare «quante volte».** Le *rotte tagliate* (quanto) e le *volte* = giorni × station con almeno un
taglio (quanto spesso). Sono due domande diverse e il file le tiene tutte e due.

**Settimana.** La settimana di Amazon, da domenica a sabato, come in fattura e nel resto del sito.

**Cosa non si può dire.** La fattura non dice quale tipo di rotta è stata tagliata (lo si intuisce solo dal prezzo) né
a che ora. Il «ricavo perso» (tariffa della rotta meno il Late Cancel) richiederebbe un'ipotesi sul tipo di rotta: non
lo calcolo finché il titolare non lo chiede.

## Cosa è stato fatto

- Regole pure: `src/domain/fatture/tagli.ts` (`righeTagli`, `raggruppa`, `peggiore`), con test su dati inventati.
- Lettura: `src/lib/fatture/tagli.ts` (somme fatte dal database per giorno, station e classe; in cache).
- Pagina: Soldi → Amazon → Fatture → **Tagli della mattina** (`/fatture-amazon/tagli`, chi ha `fatturato.view`; chi ha
  una station vede la sua): numeri di sintesi, giorno della settimana, mese, settimane peggiori, station, e l'anno da scegliere.
- Excel: `/api/fatture-amazon/tagli` (`src/lib/fatture/tagliExcel.ts`): foglio «Dati» (una riga per giorno e station,
  pronta per le pivot), fogli «Recap», «Per mese», «Per settimana», «Per station» fatti di formule sul foglio «Dati»,
  con i grafici di Excel per giorno della settimana e per mese.
