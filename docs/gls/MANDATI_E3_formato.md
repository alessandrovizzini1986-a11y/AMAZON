# Mandati GLS E3 (`E3_AL_ddmmyy.txt`): come leggerli e salvarli sul sito

> **Aggiornamento del 23/12/2026** (provato su 12 file: gennaio–novembre 2026 più il giornaliero del 22/12).
> - Da novembre 2026 nel riepilogo della società l'etichetta `Totale Imponibile` è stampata come `Totale`: il parser accetta tutte e due.
> - Esiste anche il mandato di **un solo giorno**, con nome `E3_A_GGMMAA.txt` (senza la L): stesso formato, periodo dal giorno al giorno stesso.
> - Regola delle rotte confermata da Alessandro con la sua tabella mensile (9 mesi su 9): `gg > 0`, PDA diverso da 0, società Professional Solutions; dedicati 900/950 e taskforce dentro, motrici di terzi fuori. Vedi `SPECIFICA.md`, punto 5.1.
> - Dove questo documento parla di "9 file", i file provati oggi sono 12; i numeri delle tabelle del capitolo sui valori di controllo restano validi per i 9 file elencati. Per tutti e 12 vedi `riferimento/valori_controllo.json`.


Versione del 21/12/2026. Scritta e provata su 9 mandati reali del 2026:
- gennaio, marzo, aprile, maggio, giugno, luglio, agosto e settembre completi;
- ottobre fino al 27/10.

Il file `mandato_parser.py` che accompagna questo documento è il **riferimento eseguibile**. Il sito può usare un altro linguaggio, ma deve:
- dare gli stessi numeri;
- passare gli stessi controlli (sezione 8);
- riprodurre la tabella dei valori di controllo (sezione 9 e `valori_controllo.json`).

---

## 0. Principi (da rispettare sempre)

1. **Salvare tutto, così com'è.** Ogni colonna, ogni riga (anche quelle a zero), ogni società, le sanzioni e la parte magazzino.
   - In import non si applica nessuna regola di business: niente esclusione di PDA, niente "consegnate = fatte + shop".
   - Le regole si applicano dopo, nelle viste (sezione 11).
2. **Un file sbagliato non entra.** Se un controllo bloccante fallisce (sezione 8), l'import si ferma e non scrive niente: si registra l'errore con il numero di riga del file.
3. **Import ripetibile.** Ricaricare lo stesso file non cambia niente. Lo si riconosce dallo SHA-256.
4. **Versione più recente per giorno.** Lo stesso mese arriva più volte, con periodi sempre più lunghi, e un giorno può stare in due file (sezione 10.3).
5. **Colonne lette dall'intestazione e verificate.** Se GLS cambia il tracciato, il parser si deve fermare, non leggere colonne sbagliate.

---

## 1. Il file

| Aspetto | Valore osservato | Cosa fare |
|---|---|---|
| Nome | `E3_AL_ddmmyy.txt`, es. `E3_AL_300926.txt` | Il nome **non** è affidabile: `E3_AL_310726.txt` contiene il periodo 01/07–**01/08**/2026. Usare sempre la riga `Periodo dal … al …` dentro il file. |
| Dove arriva | SharePoint `IT_AmazonLastMile` …/`01bis_GLS/Analisi_gls/Mandati` | Per ora caricamento manuale sul sito (scegli o trascina il file). |
| Aggiornamento | Il file del mese viene riemesso durante il mese con il periodo allungato (es. 271026 → 311026) | Il file nuovo sostituisce i giorni del vecchio (sezione 10.3). |
| Stato | Sempre `**PREVENTIVO**` nei 9 file | Salvarlo: in futuro può arrivare un altro stato (es. definitivo). |
| Codifica | Nasce in Windows-1252. Il file di marzo è stato risalvato in UTF-8 e ha `lunedì` diventato `luned` + carattere di sostituzione (EF BF BD) in una nota di sanzione | Prova UTF-8 (togliendo l'eventuale BOM); se fallisce, cp1252. Non correggere i caratteri. |
| Fine riga | CRLF (`\r\n`) | Normalizzare a `\n`. |
| Salto pagina | Carattere `\x0c` (form feed) **all'inizio** della riga del titolo di ogni pagina | Toglierlo prima di leggere la riga. |
| Larghezza | Righe distribuzione 437 caratteri; righe magazzino 297 | Colonne fisse, numeri allineati a destra. |
| Dimensione | 1,5–2,5 MB, 4.000–6.600 righe di testo | — |

---

## 2. Struttura del file

```
[per ogni SOCIETA' presente nel file]          <- quasi sempre solo 91 PROFESSIONAL SOLUTIONS SRL
   [per ogni BLOCCO AUTISTA]                   <- il primo blocco di ogni società è "Autista: 0"
       intestazione pagina (5 righe)
       intestazione colonne (2 righe) + riga di trattini a gruppi
       una riga per giorno (anche giorni a zero)  -> RIGHE GIORNALIERE
       riga di trattini continua
       riga totale del blocco                     -> TOTALE BLOCCO
       righe "Per Consegne" e "Per Ritiri"        -> importi del blocco (a zero nel preventivo), in fondo a destra
       [solo blocco "Autista: 0"] tabella SANZIONI con totale
   TOTALE SOCIETA' <nome> + intestazione colonne + riga totale  -> TOTALE SOCIETA'
   righe "Per Consegne" / "Per Ritiri" (importi della società)
   "Totale Sanzioni" e "Totale Imponibile" della società
MANDATO DI PAGAMENTO MAGAZZINO                  <- una volta, alla fine
   intestazione + una riga per giorno + riga totale (con celle vuote)
   TOTALE COOPERATIVA + riga totale
   "Imponibile Handling", "Totale Sanzioni", "Totale Imponibile"
```

### 2.1 Esempio reale (settembre, blocco del PDA 200, righe tagliate a 120 caratteri)

```
 MANDATO DI PAGAMENTO DISTRIBUZIONE **PREVENTIVO**
 Periodo dal 01/09/2026 al 30/09/2026
                               Filiale di  E3
        Societa': 91       PROFESSIONAL SOLUTIONS SRL
        Autista:  200      200

               Tipo                       Quota                         Cons.   Cons.     Cons.  Cons.  Cons.       Cons.
      Data  Tariffa     GG       Nolo  Presenza   Special       Altro  Affid.   Fatte Non Fatte   Shop    SDS     Kg.Aff.
---------- -------- ------ ---------- --------- --------- ----------- ------- ------- --------- ------ ------ -----------
01/09/2026 Servizio    1,0       0,00      0,00      0,00        0,00      42      30        12      0      0       532,0
03/09/2026 Servizio    0,5       0,00      0,00      0,00        0,00      46      26        18      2      0       277,4
05/09/2026 Servizio    0,0       0,00      0,00      0,00        0,00       0       0         0      0      0         0,0
...
--------------------------------------------------------------------------------------------------------------------------
                      17,0       0,00      0,00      0,00        0,00   1.067     773       275     19      0     9.194,8
```

### 2.2 Società trovate

| Codice | Nome | Dove |
|---|---|---|
| 91 | PROFESSIONAL SOLUTIONS SRL | In tutti i file (è E3) |
| 92 | SIC EUROPE SRL | Marzo (motrici di terzi PDA 770 e 775) |
| 93 | FT SERVICE | Marzo (motrice di terzi PDA 780) |
| 94 | TASKFORCE2026 | Giugno (solo il blocco "Autista: 0", a zero) |

Ogni società ha:
- il suo blocco `Autista: 0`;
- il suo `TOTALE SOCIETA'`;
- i suoi `Totale Sanzioni` e `Totale Imponibile`.

La chiave di una riga è quindi **(data, società, PDA)**, non (data, PDA): il PDA 0 compare una volta per società (in marzo 3 volte, in giugno 2).

---

## 3. Come riconoscere ogni riga

Togliere prima `\x0c`. Le regole vanno provate in quest'ordine (come nel parser).

| # | Tipo riga | Regola (regex sulla riga) | Cosa fare |
|---|---|---|---|
| 1 | Vuota | `^\s*$` | Ignorare |
| 2 | Titolo sezione | `MANDATO DI PAGAMENTO (\S+) \*\*(\S+)\*\*` | Gruppo 1 = sezione (`DISTRIBUZIONE` o `MAGAZZINO`); gruppo 2 = stato (`PREVENTIVO`). Azzera il blocco corrente. |
| 3 | Periodo | `Periodo dal (dd)/(mm)/(yyyy) al (dd)/(mm)/(yyyy)` | Uguale in tutto il file; se cambia → errore |
| 4 | Filiale | `^\s*Filiale di\s+(\S+)\s*$` | `E3` |
| 5 | Società | `^\s*Societa':\s+(\d+)\s+(.*?)\s*$` | Nuova società se il codice cambia |
| 6 | Cooperativa (magazzino) | `^\s*Cooperativa':\s+(\d+)\s+(.*?)\s*$` | Es. `7 PROFESSIONAL SOLUTIONS SRL` |
| 7 | Contratto magazzino | `^\s*Contratto Magazzino:\s*(\S+)` | Es. `0` |
| 8 | Autista | `^\s*Autista:\s+(-?\d+)\s*(.*?)\s*$` | Gruppo 1 = **PDA** (intero); gruppo 2 = descrizione (vedi 12.2). Apre un blocco. |
| 9 | Totale società | `^\s*TOTALE SOCIETA' (.*?)\s*$` | Il nome deve essere quello della società corrente. La prossima riga numerica dopo l'intestazione è il totale della società. |
| 10 | Totale cooperativa | `^\s*TOTALE COOPERATIVA (.*?)\s*$` | Totale magazzino ripetuto |
| 11 | Intestazione colonne | La riga **seguente** è trattini a gruppi `^-+( +-+)+\s*$` | Riga 2 con `Tariffa` → distribuzione; con `Partenze` → magazzino; con `Causale` → sanzioni. La riga 1 è quella precedente. Validare i nomi (sezione 4). |
| 12 | Trattini continui | `^-{50,}\s*$` | La prossima riga numerica è un **totale** (del blocco o del magazzino) |
| 13 | Riga giornaliera distribuzione | `^(\d{2})/(\d{2})/(\d{4}) (\S+)\s` | 44 campi separati da spazi (sezione 4) |
| 14 | Riga giornaliera magazzino | `^(\d{2})/(\d{2})/(\d{4})\s` (dentro la sezione magazzino) | 30 campi (sezione 7) |
| 15 | Riga sanzione | `^(\d{2})/(\d{2})/(\d{2}) ` — **anno a 2 cifre** | Colonne fisse (sezione 6) |
| 16 | Importi | `^\s*(Per Consegne\|Per Ritiri)\s+(-?[\d.]+,\d+)\s*$` | Dentro un blocco: importi del blocco; dopo `TOTALE SOCIETA'`: della società |
| 17 | Riepilogo | `^\s*(Totale Sanzioni\|Totale Imponibile\|Imponibile Handling)\s+(-?[\d.]+,\d+)\s*$` | Della società, o del magazzino se si è nella sezione magazzino |
| 18 | Riga totale | Solo cifre, punti, virgole, meno e spazi (`^[\s\d.,-]+$`), subito dopo il punto 12 o 9 | Leggere **per posizione** (sezione 4.2) |
| 19 | `Importo` | Prima riga dell'intestazione sanzioni | Ignorare |
| — | Altro | — | **Avviso**: un file con avvisi non entra (C8) |

---

## 4. Tabella distribuzione: le 44 colonne

### 4.1 Elenco

Indice = posizione del campo quando la riga giornaliera si divide sugli spazi (da 0). Posizioni = caratteri, da 0, estremi compresi.

| # | Intestazione (riga 1 + 2) | Posizioni | Nome campo | Tipo | Significato / note |
|---|---|---|---|---|---|
| 0 | Data | 0–9 | `data` | data gg/mm/aaaa | Giorno |
| 1 | Tipo Tariffa | 11–18 | `tipo_tariffa` | testo | `Servizio` (autisti) o `Giornata` (blocco 0 e motrici di terzi 770/775/780). Se compare un valore nuovo: avviso |
| 2 | GG | 20–25 | `gg` | dec 1 | Giornata fatturata: 0,0 / 0,5 / 1,0 |
| 3 | Nolo | 27–36 | `imp_nolo` | € 2 dec | Sempre 0 nei 9 file |
| 4 | Quota Presenza | 38–46 | `imp_quota_presenza` | € | Sempre 0 |
| 5 | Special | 48–56 | `imp_special` | € | Sempre 0 |
| 6 | Altro | 58–68 | `imp_altro` | € | Sempre 0 |
| 7 | Cons. Affid. | 70–76 | `cons_affid` | intero | **Spedizioni** affidate in consegna |
| 8 | Cons. Fatte | 78–84 | `cons_fatte` | intero | Consegnate dall'autista |
| 9 | Cons. Non Fatte | 86–94 | `cons_non_fatte` | intero | Non consegnate |
| 10 | Cons. Shop | 96–101 | `cons_shop` | intero | Lasciate allo shop / GLS Point |
| 11 | Cons. SDS | 103–108 | `cons_sds` | intero | Sempre 0 |
| 12 | Cons. Kg.Aff. | 110–120 | `cons_kg_aff` | kg 1 dec | Kg (tassabili) affidati |
| 13 | Cons. Kg.Fatti | 122–132 | `cons_kg_fatti` | kg | |
| 14 | Cons. Kg.Non | 134–144 | `cons_kg_non` | kg | |
| 15 | Cons. Kg.Shop | 146–156 | `cons_kg_shop` | kg | |
| 16 | Cons. Kg.SDS | 158–168 | `cons_kg_sds` | kg | Sempre 0 |
| 17 | Cons. Col.Aff. | 170–177 | `cons_col_aff` | intero | Colli affidati |
| 18 | Cons. Col.Fatti | 179–187 | `cons_col_fatti` | intero | |
| 19 | Cons. Col.Non | 189–195 | `cons_col_non` | intero | |
| 20 | Cons. Col.Shop | 197–204 | `cons_col_shop` | intero | |
| 21 | Cons. Col.SDS | 206–212 | `cons_col_sds` | intero | Sempre 0 |
| 22 | Cons. Stop TOT | 214–221 | `cons_stop_tot` | intero | Fermate di consegna |
| 23 | Cons. Stop Shop | 223–231 | `cons_stop_shop` | intero | ⚠ vedi 4.2 |
| 24 | Cons. Stop SDS | 233–240 | `cons_stop_sds` | intero | ⚠ vedi 4.2; sempre 0 |
| 25 | Per Consegne | 242–251 | `imp_per_consegne` | € | Sempre 0 |
| 26 | Ritiri Fatti | 253–258 | `rit_fatti` | intero | Ritiri fatti (passaggi dal cliente) |
| 27 | Ritiri Non Fatti | 260–268 | `rit_non_fatti` | intero | |
| 28 | Ritiri Shop | 270–275 | `rit_shop` | intero | |
| 29 | Ritiri Sped TOT | 277–285 | `rit_sped_tot` | intero | Spedizioni caricate nei ritiri |
| 30 | Ritiri Sped Shop | 287–295 | `rit_sped_shop` | intero | |
| 31 | Ritiri Kg TOT | 297–307 | `rit_kg_tot` | kg | |
| 32 | Ritiri Kg Shop | 309–319 | `rit_kg_shop` | kg | |
| 33 | Ritiri Col. TOT | 321–329 | `rit_col_tot` | intero | |
| 34 | Ritiri Col. Shop | 331–339 | `rit_col_shop` | intero | |
| 35 | Ritiri Stop TOT | 341–348 | `rit_stop_tot` | intero | Fermate di ritiro |
| 36 | Ritiri Stop Shop | 350–358 | `rit_stop_shop` | intero | |
| 37 | Per Ritiri | 360–369 | `imp_per_ritiri` | € | Sempre 0 |
| 38 | Altro Variabile | 371–380 | `imp_altro_variabile` | € | Sempre 0 |
| 39 | Totale Servizi | 382–388 | `totale_servizi` | intero | **Conteggio**, non importo: = 8 + 10 + 26 + 28 (verificato) |
| 40 | Totale | 390–400 | `imp_totale` | € | Sempre 0 |
| 41 | Bonus Malus | 402–412 | `imp_bonus_malus` | € | Sempre 0 |
| 42 | Immagine | 414–424 | `imp_immagine` | € | Sempre 0 |
| 43 | Fuel Surcharge | 426–436 | `imp_fuel_surcharge` | € | Sempre 0 |

"Sempre 0" vale per i 9 file. Le colonne vanno salvate comunque: un mandato definitivo potrebbe valorizzarle.

### 4.2 Due trappole del tracciato

1. **La riga di trattini ha 43 gruppi, non 44.** Il gruppo 24 (posizioni 223–240, 18 trattini) copre **due** colonne: `Stop Shop` e `Stop SDS`.
   - Chi ricava le colonne dai trattini deve dividerlo in 223–231 e 233–240.
   - Il parser verifica che il gruppo sia largo esattamente 18 e che tutte le 44 intestazioni siano quelle attese. Se no, si ferma.
2. **Le righe totale vanno lette per posizione.**
   - Le righe giornaliere hanno sempre 44 campi separati da spazi: si possono dividere sugli spazi. Il parser le legge anche per posizione e controlla che i due modi diano lo stesso risultato: su 32.430 righe, 0 differenze.
   - Le righe totale **non** hanno data né tipo tariffa (prime due colonne vuote).
   - La riga totale del magazzino ha **celle vuote** in mezzo. Dividendo sugli spazi i valori finiscono nella colonna sbagliata: leggere sempre per posizione.

### 4.3 Riga totale del blocco e della società

Stesse colonne 2–43, senza data e tipo. Esempi:
- blocco del PDA 200 a settembre: `17,0 … 1.067 773 275 19 0 9.194,8 …`;
- `TOTALE SOCIETA'` di settembre: GG `1459,0`, affidate `98.218`.

---

## 5. Numeri

Formato italiano: `.` separa le migliaia, `,` i decimali, meno davanti.

| Testo | Valore | Errore tipico da evitare |
|---|---|---|
| `1.067` | 1067 | Leggerlo come 1,067 |
| `9.194,8` | 9194.8 | — |
| `-2.171,25` | -2171.25 | — |
| `0,0` | 0.0 | — |
| `1459,0` | 1459.0 | — |

Regex di validazione: `^-?\d{1,3}(\.\d{3})+(,\d+)?$|^-?\d+(,\d+)?$`. Un valore che non la rispetta è un errore, non uno zero.

Come salvarli:
- interi come INTEGER;
- kg come DECIMAL(12,1);
- € come DECIMAL(12,2);
- GG come DECIMAL(3,1);
- costi del magazzino come DECIMAL(10,3).

---

## 6. Tabella sanzioni

Si trova solo nel blocco `Autista: 0` di una società, dopo la sua riga totale. Intestazione:

```
                                                     Importo
Data     Causale                        Quantita'   Unitario     Totale Note
-------- ------------------------------ --------- ---------- ---------- --------------------------------------------------
01/09/26 EXCHANGE NON EFFETTUATO                1    -100,00    -100,00 sped M1 260465958
01/09/26 EXPRESS 12 NON EFFETTUATO              2     -30,00     -60,00 sped AL 6 660611797 e AL 660617423
02/03/26 BACKLOG POSR LUNEDI'                   1  -2.171,25  -2.171,25 backlog post luned� Gennaio 2026
                                                             ----------
                                                                -525,00
```

| Campo | Posizioni | Nome | Note |
|---|---|---|---|
| Data | 0–7 | `data` | **gg/mm/aa** (anno a 2 cifre → 20aa) |
| Causale | 9–38 | `causale` | Testo libero. Ci sono maiuscole e minuscole miste (`Ritiro non Fatto`, `errata esitazione ritiro`) |
| Quantità | 40–48 | `quantita` | Intero |
| Unitario | 50–59 | `unitario` | € negativo |
| Totale | 61–70 | `totale` | € negativo = quantità × unitario |
| Note | 72–121 | `note` | **Tagliata a 50 caratteri** nel file. Contiene sede mittente + numero spedizione o ritiro (es. `M1 260465958`). Va salvata intera così com'è. |

Dopo le righe: una riga di trattini corta e il totale del blocco sanzioni (non serve salvarlo: si ricalcola).

Il `Totale Sanzioni` della società vale la somma delle righe (controllo C6).

Causali trovate nei 9 file:
- EXCHANGE NON EFFETTUATO
- EXPRESS 12 NON EFFETTUATO
- ROD NON ESEGUITO
- NAP SENZA FIRMA
- Ritiro non Fatto
- NAP INCONGRUENTE
- errata esitazione ritiro
- entro le 12 non effettuato
- NAP NON PUBBLICATO
- SATURDAY SERVICE
- PRATICHE OPS
- Ritiro senza esito
- RESA MANCATA
- BACKLOG POSR LUNEDI'

---

## 7. Sezione magazzino

Una volta per file, alla fine. Contiene:
- `Cooperativa': 7 PROFESSIONAL SOLUTIONS SRL`;
- `Contratto Magazzino: 0`;
- una riga per giorno con 30 campi.

| # | Intestazione | Posizioni | Nome campo | Tipo |
|---|---|---|---|---|
| 0 | Data | 0–9 | `data` | data (nella riga totale = **numero di giorni**) |
| 1 | N. Sped. Partenze | 11–18 | `part_sped` | intero |
| 2 | Peso Partenze | 20–29 | `part_peso` | kg 1 dec |
| 3 | N. Colli Partenze | 31–38 | `part_colli` | intero |
| 4–6 | Costo Sped. / Kg / Collo | 40–47, 49–56, 58–65 | `part_costo_sped`, `part_costo_kg`, `part_costo_collo` | 3 dec |
| 7–9 | Lim.Costo Sped. / Kg / Collo | 67–75, 77–85, 87–95 | `part_lim_costo_*` | |
| 10–12 | Sup.Costo Sped. / Kg / Collo | 97–105, 107–115, 117–125 | `part_sup_costo_*` | |
| 13 | Importo Partenze | 127–136 | `part_importo` | € |
| 14 | N. Sped Arrivi | 138–145 | `arr_sped` | intero |
| 15 | Peso Arrivi | 147–156 | `arr_peso` | kg |
| 16 | N. Colli Arrivi | 158–165 | `arr_colli` | intero |
| 17–19 | Costo Sped. / Kg / Collo | 167–174, 176–183, 185–192 | `arr_costo_*` | |
| 20–22 | Lim.Costo | 194–202, 204–212, 214–222 | `arr_lim_costo_*` | |
| 23–25 | Sup.Costo | 224–232, 234–242, 244–252 | `arr_sup_costo_*` | |
| 26 | Importo Arrivi | 254–263 | `arr_importo` | € |
| 27 | Quota Fissa | 265–274 | `quota_fissa` | € |
| 28 | Importo Varie | 276–285 | `importo_varie` | € |
| 29 | Totale | 287–296 | `totale` | € |

- Riga totale: celle vuote (leggere per posizione); la prima cella è il **numero di giorni** (es. `25`).
- Il sabato ha righe a zero o quasi (es. arrivi 1 o 2 spedizioni).
- Segni nel riepilogo magazzino: `Totale Sanzioni 225,00` è **positivo** e `Totale Imponibile -225,00` negativo. Nella distribuzione sono negativi tutti e due. Salvare i valori come sono.
- Le sanzioni del magazzino non hanno righe di dettaglio, solo il totale.

---

## 8. Controlli (tutti bloccanti, prima di scrivere sul database)

| Codice | Controllo | Tolleranza |
|---|---|---|
| C0 | Intestazioni di distribuzione e magazzino = quelle attese (nome per nome). Ogni riga giornaliera ha 44 campi (magazzino 30). La lettura per posizione dà gli stessi valori della lettura per campi. | Nessuna |
| C1 | Per ogni blocco: somma delle righe giornaliere = riga totale del blocco, colonna per colonna | Interi: uguali. Decimali: ≤ 0,05 × righe sommate |
| C2 | Per ogni società: somma delle sue righe = `TOTALE SOCIETA'` | Come C1 |
| C3 | Ogni riga: `cons_affid = cons_fatte + cons_non_fatte + cons_shop + cons_sds` | Nessuna (0 eccezioni su 32.430) |
| C4 | Nessun doppione (data, società, PDA) nel file | 0 |
| C5 | Tutte le date dentro `Periodo dal … al …` | 0 |
| C6 | Per ogni società: somma delle sanzioni = `Totale Sanzioni` | 0,005 € |
| C7 | Magazzino: righe = numero di giorni della riga totale; somme = riga totale | Come C1 |
| C8 | Nessuna riga non riconosciuta | 0 |

La tolleranza sui decimali serve perché GLS calcola i totali sui valori non arrotondati. Esempio: magazzino di marzo, peso arrivi 774.471,3 sommando le righe contro 774.471,1 nel totale, su 26 righe.

Risultato sui 9 file: **tutti i controlli passati**, 0 avvisi.

Controlli in più consigliati (non bloccanti, da mostrare nel registro import):
- il periodo del file nuovo si sovrappone a giorni già caricati da un file con periodo più lungo → l'import non tocca quei giorni (10.3);
- spedizioni affidate del giorno molto diverse dal giorno precedente o successivo (es. 29/09: 10 non consegnate contro 454 e 417 nei giorni vicini; affidate probabilmente basse di circa 630).

---

## 9. Valori di controllo (il sito deve ottenere esattamente questi)

`righe` = tutte le righe giornaliere, comprese quelle a zero e i blocchi `Autista: 0`. `righe_attive` = righe con almeno un valore diverso da 0. `giorni` = date distinte.

| file | periodo | società | blocchi | righe | righe attive | giorni | cons_affid | cons_fatte | cons_non_fatte | cons_shop | cons_kg_aff | rit_fatti | rit_non_fatti | rit_shop | rit_sped_tot | totale_servizi | GG | n. sanzioni | tot. sanzioni € | giorni mag. | mag. sped. partenze |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| E3_AL_310126 | 01/01–31/01 | 91 | 108 | 2.700 | 1.478 | 25 | 70.203 | 57.074 | 8.105 | 5.024 | 552.412,3 | 8.851 | 2.402 | 352 | 65.100 | 71.301 | 1.140,5 | 7 | -455,00 | 24 | 74.823 |
| E3_AL_310326 | 01/03–31/03 | 91+92+93 | 129 | 3.312 | 1.820 | 26 | 97.721 | 80.781 | 9.950 | 6.990 | 850.468,4 | 11.047 | 3.744 | 372 | 74.922 | 99.190 | 1.553,5 | 18 | -3.181,25 | 26 | 81.390 |
| E3_AL_300426 | 01/04–30/04 | 91 | 131 | 3.107 | 1.709 | 25 | 82.064 | 66.640 | 9.481 | 5.943 | 675.599,0 | 10.866 | 5.179 | 321 | 55.405 | 83.770 | 1.278,0 | 18 | -1.120,00 | 25 | 69.516 |
| E3_AL_300526 | 01/05–30/05 | 91 | 131 | 3.275 | 1.608 | 25 | 85.446 | 72.439 | 6.849 | 6.158 | 705.012,4 | 10.043 | 1.629 | 519 | 70.112 | 89.159 | 1.389,0 | 7 | -465,00 | 25 | 75.016 |
| E3_AL_300626 | 01/06–30/06 | 91+94 | 160 | 3.977 | 1.641 | 25 | 91.699 | 77.290 | 7.696 | 6.713 | 747.845,7 | 10.454 | 1.558 | 435 | 72.556 | 94.892 | 1.550,5 | 18 | -900,00 | 25 | 77.522 |
| E3_AL_310726 | 01/07–**01/08** | 91 | 159 | 4.452 | 1.638 | 28 | 91.573 | 73.775 | 11.354 | 6.444 | 763.253,0 | 11.320 | 2.173 | 328 | 74.086 | 91.867 | 1.351,0 | 20 | -971,00 | 28 | 79.286 |
| E3_AL_310826 | 01/08–31/08 | 91 | 159 | 3.975 | 982 | 25 | 53.738 | 40.435 | 9.398 | 3.905 | 432.410,7 | 4.896 | 1.476 | 257 | 40.102 | 49.493 | 838,5 | 18 | -930,00 | 25 | 43.826 |
| E3_AL_300926 | 01/09–30/09 | 91 | 159 | 3.975 | 1.631 | 25 | 98.218 | 80.304 | 10.579 | 7.335 | 924.388,7 | 11.290 | 1.541 | 346 | 72.765 | 99.275 | 1.459,0 | 12 | -525,00 | 25 | 78.800 |
| E3_AL_271026 | 01/10–27/10 | 91 | 159 | 3.657 | 1.437 | 23 | 83.808 | 68.087 | 8.768 | 6.953 | 761.870,1 | 10.046 | 1.383 | 378 | 68.508 | 85.464 | 1.264,5 | 0 | 0,00 | 23 | 73.015 |

Gli stessi valori, più gli arrivi del magazzino, sono in `valori_controllo.json`. Febbraio non c'è tra i file provati.

---

## 10. Salvataggio sul sito

### 10.1 Tabelle (SQL generico: adattare i tipi al database del sito)

```sql
-- un record per file caricato
CREATE TABLE mandati_file (
  id              INTEGER PRIMARY KEY,
  nome_file       TEXT NOT NULL,
  sha256          CHAR(64) NOT NULL UNIQUE,     -- stesso file = stesso hash: non si ricarica
  stato           TEXT NOT NULL,                -- PREVENTIVO
  filiale         TEXT NOT NULL,                -- E3
  periodo_dal     DATE NOT NULL,
  periodo_al      DATE NOT NULL,
  codifica        TEXT NOT NULL,                -- utf-8 | cp1252
  caricato_il     TIMESTAMP NOT NULL,
  caricato_da     TEXT,
  esito           TEXT NOT NULL,                -- OK | ERRORE
  dettaglio_esito TEXT,                         -- controlli C0-C8, avvisi, giorni sostituiti o saltati
  testo_originale BLOB                          -- o percorso del file archiviato: serve a ricaricare tutto se cambia il parser
);

CREATE TABLE mandati_societa (                  -- una riga per societa' per file
  file_id INTEGER NOT NULL REFERENCES mandati_file(id),
  societa_cod INTEGER NOT NULL, societa_nome TEXT NOT NULL,
  per_consegne DECIMAL(12,2), per_ritiri DECIMAL(12,2),
  totale_sanzioni DECIMAL(12,2), totale_imponibile DECIMAL(12,2),
  PRIMARY KEY (file_id, societa_cod)
);

-- il dato vero: una riga per giorno, societa' e PDA (TUTTE le 42 colonne numeriche, anche se oggi valgono 0)
CREATE TABLE mandati_righe (
  data DATE NOT NULL, societa_cod INTEGER NOT NULL, pda INTEGER NOT NULL,
  descrizione TEXT NOT NULL,                    -- testo dopo il PDA in "Autista:" (es. '200,Sponda P', 'TKS 13')
  tipo_tariffa TEXT NOT NULL,                   -- Servizio | Giornata
  gg DECIMAL(3,1) NOT NULL,
  imp_nolo DECIMAL(12,2), imp_quota_presenza DECIMAL(12,2), imp_special DECIMAL(12,2), imp_altro DECIMAL(12,2),
  cons_affid INTEGER, cons_fatte INTEGER, cons_non_fatte INTEGER, cons_shop INTEGER, cons_sds INTEGER,
  cons_kg_aff DECIMAL(12,1), cons_kg_fatti DECIMAL(12,1), cons_kg_non DECIMAL(12,1), cons_kg_shop DECIMAL(12,1), cons_kg_sds DECIMAL(12,1),
  cons_col_aff INTEGER, cons_col_fatti INTEGER, cons_col_non INTEGER, cons_col_shop INTEGER, cons_col_sds INTEGER,
  cons_stop_tot INTEGER, cons_stop_shop INTEGER, cons_stop_sds INTEGER, imp_per_consegne DECIMAL(12,2),
  rit_fatti INTEGER, rit_non_fatti INTEGER, rit_shop INTEGER, rit_sped_tot INTEGER, rit_sped_shop INTEGER,
  rit_kg_tot DECIMAL(12,1), rit_kg_shop DECIMAL(12,1), rit_col_tot INTEGER, rit_col_shop INTEGER,
  rit_stop_tot INTEGER, rit_stop_shop INTEGER, imp_per_ritiri DECIMAL(12,2),
  imp_altro_variabile DECIMAL(12,2), totale_servizi INTEGER, imp_totale DECIMAL(12,2),
  imp_bonus_malus DECIMAL(12,2), imp_immagine DECIMAL(12,2), imp_fuel_surcharge DECIMAL(12,2),
  file_id INTEGER NOT NULL REFERENCES mandati_file(id),
  riga_file INTEGER NOT NULL,                   -- numero di riga nel txt: per ritrovare il dato
  PRIMARY KEY (data, societa_cod, pda)
);

-- totali dei blocchi: servono solo per i controlli e per ricostruire il file
CREATE TABLE mandati_blocchi (
  file_id INTEGER NOT NULL, societa_cod INTEGER NOT NULL, pda INTEGER NOT NULL, descrizione TEXT,
  riga_file INTEGER NOT NULL, n_righe INTEGER NOT NULL,
  per_consegne DECIMAL(12,2), per_ritiri DECIMAL(12,2),
  totale_json TEXT NOT NULL,                    -- le 42 colonne della riga totale
  PRIMARY KEY (file_id, riga_file)
);

CREATE TABLE mandati_sanzioni (
  id INTEGER PRIMARY KEY,
  data DATE NOT NULL, societa_cod INTEGER NOT NULL, causale TEXT NOT NULL,
  quantita INTEGER NOT NULL, unitario DECIMAL(12,2) NOT NULL, totale DECIMAL(12,2) NOT NULL,
  note TEXT, file_id INTEGER NOT NULL, riga_file INTEGER NOT NULL
);

CREATE TABLE mandati_magazzino (
  data DATE NOT NULL PRIMARY KEY,
  part_sped INTEGER, part_peso DECIMAL(12,1), part_colli INTEGER,
  part_costo_sped DECIMAL(10,3), part_costo_kg DECIMAL(10,3), part_costo_collo DECIMAL(10,3),
  part_lim_costo_sped INTEGER, part_lim_costo_kg DECIMAL(12,1), part_lim_costo_collo INTEGER,
  part_sup_costo_sped DECIMAL(10,3), part_sup_costo_kg DECIMAL(10,3), part_sup_costo_collo DECIMAL(10,3),
  part_importo DECIMAL(12,2),
  arr_sped INTEGER, arr_peso DECIMAL(12,1), arr_colli INTEGER,
  arr_costo_sped DECIMAL(10,3), arr_costo_kg DECIMAL(10,3), arr_costo_collo DECIMAL(10,3),
  arr_lim_costo_sped INTEGER, arr_lim_costo_kg DECIMAL(12,1), arr_lim_costo_collo INTEGER,
  arr_sup_costo_sped DECIMAL(10,3), arr_sup_costo_kg DECIMAL(10,3), arr_sup_costo_collo DECIMAL(10,3),
  arr_importo DECIMAL(12,2), quota_fissa DECIMAL(12,2), importo_varie DECIMAL(12,2), totale DECIMAL(12,2),
  file_id INTEGER NOT NULL, riga_file INTEGER NOT NULL
);
-- riepilogo magazzino (imponibile_handling, totale_sanzioni, totale_imponibile, n_giorni, cooperativa): colonne in mandati_file o tabella a parte
```

I tipi delle colonne "Lim.Costo" e "Sup.Costo" del magazzino sono a zero in tutti i file: usare DECIMAL se in dubbio.

### 10.2 Flusso di import

1. Ricevere il file e calcolare lo SHA-256. Se c'è già in `mandati_file` con esito OK → "già caricato", fine.
2. Leggere il file (sezioni 1–7) e fare tutti i controlli (sezione 8).
   - Se uno fallisce: salvare in `mandati_file` con esito ERRORE, dettaglio e riga del file. Nessun dato scritto.
3. Tutto dentro **una transazione**:
   - inserire il file;
   - per ogni giorno del file applicare la regola 10.3;
   - inserire società, blocchi, righe, sanzioni e magazzino dei giorni accettati.
4. Mostrare il riepilogo:
   - periodo;
   - righe e giorni caricati;
   - giorni sostituiti e saltati;
   - totali principali, da confrontare a occhio con la sezione 9.
5. Conservare il file originale: se il parser cambia, si ricarica tutto dai file.

### 10.3 Quale versione vale per un giorno

Lo stesso giorno può arrivare più volte:
- nelle riemissioni del mese (271026, poi 311026);
- a cavallo di due mesi (01/08 è sia nel file di luglio sia in quello di agosto: identico in tutti e due, 0 differenze su 159 righe).

Regola, **giorno per giorno**:
- se il giorno D è già nel database da un file con `periodo_al` **più recente** del file che si sta caricando → il giorno D **non si tocca** (lo si scrive nel dettaglio dell'import);
- altrimenti → si cancellano **tutte** le righe del giorno D (tutte le società e tutti i PDA, comprese sanzioni e magazzino di D) e si inseriscono quelle del file nuovo;
- a parità di `periodo_al` vince il caricamento più recente.

La sostituzione è per giorno intero, non per riga. Così, se un PDA sparisce dalla versione nuova, non resta un dato vecchio.

---

## 11. Relazioni verificate e definizioni per dopo (NON applicarle in import)

### 11.1 Relazioni sempre vere nei 9 file (32.430 righe)

| Relazione | Eccezioni |
|---|---|
| `cons_affid = cons_fatte + cons_non_fatte + cons_shop + cons_sds` | 0 |
| `cons_kg_aff = cons_kg_fatti + cons_kg_non + cons_kg_shop + cons_kg_sds` (±0,2 kg) | 0 |
| `cons_col_aff = cons_col_fatti + cons_col_non + cons_col_shop + cons_col_sds` | 0 |
| `cons_col_aff ≥ cons_affid` (colli ≥ spedizioni) | 0 |
| `cons_stop_tot ≤ cons_affid` | 0 |
| `totale_servizi = cons_fatte + cons_shop + rit_fatti + rit_shop` | 0 |
| `rit_stop_tot ≤ rit_fatti + rit_non_fatti + rit_shop` | 0 |
| `rit_sped_shop ≤ rit_sped_tot` | 0 |

Utili come controlli di qualità non bloccanti.

### 11.2 Definizioni già usate nelle analisi E3

| Misura | Formula |
|---|---|
| Spedizioni affidate | `cons_affid` |
| Consegnate | `cons_fatte + cons_shop` (lo shop / GLS Point conta come consegnato) |
| Non consegnate | `cons_non_fatte` |
| Resa | `(cons_fatte + cons_shop) / cons_affid` |
| Ritiri affidati | `rit_fatti + rit_non_fatti` (il mandato non ha una colonna "ritiri affidati") — vedi domanda 14.1 su `rit_shop` |
| % ritiri fatti | `rit_fatti / (rit_fatti + rit_non_fatti)` |
| Fermate (stop) totali | `cons_stop_tot + rit_stop_tot` (non usare `totale_servizi`) |
| Fermate per costo motrici | `cons_fatte + rit_fatti` |
| Giornata / rotta | Riga con `gg > 0`. `gg = 0,5` è solo una regola di fatturazione GLS: internamente vale 1 rotta |
| Kg | Peso tassabile dichiarato, per autista e giorno (somma dei giri), non pesato |
| Unità | Il mandato conta **spedizioni**, non colli (i colli sono nelle colonne `*_col_*`) |

### 11.3 Perimetro (filtri da applicare nelle viste)

| PDA | Cosa sono | Regola |
|---|---|---|
| 0 | Riga della società (sanzioni, tariffa Giornata) | Fuori dalle metriche autista. Nei 9 file le sue righe sono sempre tutte a zero |
| 770, 775, 780 | Motrici di terzi (SIC EUROPE, FT SERVICE), tariffa Giornata | Non contano come rotte E3 |
| 970–997 (`TKS n`) | Taskforce Professional Solutions da altri appalti | Contano come rotte |
| 900, 950 | Dedicati clienti Spandex e Top Paraf | Dentro i volumi (nei file hanno solo `rit_sped_tot`) |
| 628 | Ordini di ritiro annullati | Fuori dai mancati ritiri (non compare in questi 9 file) |
| 9002 | Backlog | Fuori da volumi e mezzi |
| 1000, 280, 8900, altri 9xxx | Non autisti | Fuori dalle metriche autista |
| 8500 (`CITY DEPOT 1`) | Autista vero | Dentro |
| 8510 (`CITY DEPOT 2`) | Da verificare | Da decidere |

---

## 12. Casi particolari osservati

1. **Righe a zero**: 18.486 righe su 32.430 (57%) sono tutte a zero.
   - Ogni blocco ha una riga per ogni giorno del periodo in cui qualcuno ha lavorato, anche se quel PDA non ha lavorato.
   - Vanno salvate: sono poche e rendono il confronto con i totali immediato.
   - Per "chi ha lavorato" usare `gg > 0` o volumi diversi da 0.
2. **Descrizione del PDA**: di solito è il codice stesso (`200`). A volte contiene altro:
   - mezzo: `200,Sponda P`, `216 Sponda P`, `330,Motrice`, `420,Motrice`, `816,Motrice`, `832,Motrice`;
   - motrici di terzi: `SIC EUROPE MOTRICE`;
   - dedicati: `900 Dedicato Cliente Spandex`;
   - taskforce: `TKS 13`;
   - city depot: `8500,CITY DEPOT 1`.

   Può cambiare da un mese all'altro: salvarla riga per riga e non usarla come anagrafica. Il **nome dell'autista non c'è** nel mandato.
3. **GG = 0 con volumi**: 1.175 righe.
   - Quasi tutte con solo `rit_sped_tot` (spedizioni di ritiro attribuite al PDA in un giorno senza giornata). Solo 16 hanno spedizioni affidate (3 del PDA 8500, 2 del 280, il resto sparso).
   - Non c'è mai GG > 0 senza volumi.
4. **Giorni**: da lunedì a sabato, mai la domenica. I sabati sono nei file, ma non tutti i sabati lavorati ci sono: il 12/09 è nel log e nel report giornaliero ma non nel mandato.
5. **Giorni di sciopero** con volumi bassi, non buchi di dato: 20/01, 29/01, 30/01, 02/02, 05/02, 09–15/04, 07/10.
6. **Codifica**: un solo carattere sbagliato in tutto (marzo, nota di una sanzione). Non bloccare l'import per questo.
7. **Stesso PDA in più società**: solo il PDA 0.

---

## 13. Cosa il mandato NON contiene (servono altri file)

| Dato | Dove si trova |
|---|---|
| Nome dell'autista | Anagrafica PDA → nome (`Debrief_Autisti_GLS_MacroReady.xlsm`, foglio `Anagrafica Autisti`) |
| Targa e tipo di mezzo | `GLS_Log_Giornaliero.xlsx` (PDA ↔ targa per giorno) + `GLS-Stato parco auto.xlsx` (tipo) |
| Zona | Log giornaliero / Analisi Sede |
| Singola spedizione, esiti, orari | Stampe consegne PDX, pannello e orario ritiri |
| Peso reale | Nessuno: i kg sono tassabili dichiarati |
| Importi € (in PREVENTIVO) | Tutti a zero: servono le fatture o un mandato definitivo |

---

## 14. Domande aperte (non bloccano l'import)

1. **`rit_shop`** (ritiri shop, 2.064 righe diverse da 0) va negli affidati? Oggi gli affidati sono `rit_fatti + rit_non_fatti`, come nel master.
2. Il mandato **definitivo** (se esiste) ha lo stesso tracciato con gli importi valorizzati? Al primo arrivo: controllare l'intestazione (il parser si ferma se cambia) e confrontare con il preventivo dello stesso mese.
3. Il file di **febbraio** non è stato provato.
