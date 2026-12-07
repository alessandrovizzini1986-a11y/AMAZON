# Prompt: archivio completo delle buste paga nel sito

**Obiettivo.** Il titolare carica le buste (LUL) una volta sola. Il sito archivia **tutti i dati e tutte le voci di ogni cedolino**, persona per persona e mese per mese, e li mostra solo a lui (super admin). Nelle sessioni future i dati si leggono dal database: i PDF non vanno ricaricati.

**Cosa archiviare, per ogni cedolino (SIC e STD, tutte le station, gennaio–novembre 2026 e poi ogni mese)**
1. Testata: mese della busta, station, gruppo, matricola, nome, qualifica, livello, part-time, date di assunzione e cessazione.
2. Tutte le righe: codice e descrizione della voce, quantità (ore o giorni), base, competenza, trattenuta.
3. Totali: competenze, trattenute, netto, imponibili, IRPEF, contributi, TFR, ratei di ferie, ROL ed ex festività.
4. Calendario del mese di lavoro: codice e ore di ogni giorno.
5. Non archiviare: IBAN e indirizzo di casa (dell'indirizzo restano solo via e comune dove già previsto per la telematica).

**Cosa farne**
- Pagina "Archivio buste" (solo super admin): scegli mese, station e persona e vedi il cedolino intero; ricerca per nome o matricola; totali per voce; Excel.
- Riempire quello che mancava: `BustaCostoPersona` (costo per rotta per lavoratore), giorni lavorati ed eventi di malattia di tutti i SIC, case dei lavoratori DER2.
- Controlli a ogni caricamento: somma delle righe = totali del cedolino; teste per station = quelle già nel sito; straordinari pagati a chi ha il forfait.

**Vincoli.** PDF, testi estratti e file con nomi restano fuori dal repo. Nel repo solo codice e test con dati inventati. Dati personali visibili solo al super admin. Scrivere quali cedolini non si sono letti bene, senza inventare.
