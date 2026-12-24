# Soste durante il giro, furgoni GLS (richiesta n. 13 del sito, 23/12/2026)

## Cosa ha chiesto il titolare
Allargare «A casa» (oggi solo la sera) alle soste durante il giro dei furgoni GLS: (1) soste vicino alla casa dell'autista del
giorno; (2) soste lunghe che non sono consegne né deposito, con inizio, fine, durata, via, autista, targa; (3) elenco per giorno
con filtri e collegamento alla Giornata; (4) riepilogo del mese per autista (soste a casa, minuti, giorni); (5) risultati salvati,
perché le tappe si cancellano dopo 120 giorni, e autisti non riconosciuti segnalati; (6) attivabile poi per Amazon.
Le soglie le propone la sessione dai dati veri, configurabili.

## Analisi sui dati veri (24/12/2026)
Settembre–dicembre 2026, 2.215 giornate di furgoni GLS con il GPS, 57.982 soste durante il giro.
- **La telematica non dice mai chi guida** (0 righe su 6.235). L'autista viene dal log giornaliero di GLS (giorno, targa, nome).
- Durata delle soste: metà sotto i 4 minuti, il 90% sotto i 18, il 98% sotto i 47, il 99% sotto i 63.
- La sosta più lunga della giornata: metà delle giornate sotto i 42 minuti, il 90% sotto gli 87 (è di solito la pausa: comincia
  quasi sempre tra le 12 e le 15).
- Soste nella via di casa di chi guida: 247 da almeno 10 minuti, 203 da almeno 20 (15 autisti, 196 giornate), 169 da almeno 30.
  Soste di chi passa nella via di casa di un ALTRO autista (consegne normali): 894 da 10 minuti, 310 da 20.
- Vie vicine (entro 100 m) già sulla mappa: 13 soste da almeno 20 minuti; tra 100 e 500 m quasi niente.
- Soste lunghe fuori dal deposito: 7 al giorno da 60 minuti, 4 da 75, 2 da 90.
- **Copertura**: il GPS vede il 39% delle uscite di novembre e il 44% di dicembre. Una casa nota c'è solo per i dipendenti.

## Soglie proposte (Configurazione, modificabili)
Casa: almeno 20 minuti, entro 100 m (lo stesso raggio della sera). Sosta lunga: almeno 75 minuti.

## Regole
- Il confronto è solo con la casa di chi guidava quel furgone quel giorno, mai con quella degli altri.
- È un segnale, non una colpa: a metà giornata può essere la pausa. La pagina lo dice e mostra l'ora.
- Solo super admin, come «A casa». Nessun avviso automatico.
- Del log si salva solo la chiave della persona riconosciuta (SIC:/STD:), mai il nome scritto nel file.

## Fatto (24/12/2026)
- Regole pure: `src/domain/telematicaSoste.ts` (soste, chi guidava, tipo, ricalcolo, numeri) e `src/domain/gls/autisti.ts` (nome del
  log → chiave della persona, solo sul server). Letture: `src/lib/telematica/soste.ts`. Pagina: `/telematica/soste`. Prove:
  `tests/telematicaSoste.test.ts`.
- Dopo la migrazione `20270206090000_soste_giro`, dalla sessione, in quest'ordine: `scripts/abbina-autisti-gls-neon.mts` (chi
  guidava, per il log già in archivio) e `scripts/registra-soste-neon.mts` (tutti i giorni con i percorsi); prima la prova, poi
  `applica`.
