# Pacchetto GLS per FleetDSP

Preparato il 23/12/2026. È quello che serve a Claude Code per portare sul sito il controllo giornaliero GLS E3.

## Come si usa

1. Copia la cartella `pacchetto_gls_fleetdsp` dentro il progetto del sito.
2. Apri `PROMPT_PER_CLAUDE_CODE.md` e incolla in Claude Code il testo sotto la riga.
3. Quando la pagina di caricamento è pronta, trascinaci dentro le cartelle CONSEGNE e RITIRI del 2026, i 12 mandati, il log e il report: lo storico si carica da lì.

## Che cosa c'è

| File o cartella | A che cosa serve |
|---|---|
| `PROMPT_PER_CLAUDE_CODE.md` | il prompt da incollare |
| `SPECIFICA.md` | la pagina, le regole di calcolo, il caricamento guidato, l'archivio, il confronto con l'anno prima |
| `MANDATI_E3_formato.md` | il formato del mandato colonna per colonna |
| `riferimento/mandato_parser.py` | lettore dei mandati |
| `riferimento/lettori_txt.py` | lettori di consegne, ritiri orario, ritiri pannello |
| `riferimento/lettori_xlsx.py` | lettori di log giornaliero, report giornaliero, stato parco, forecast GLS |
| `riferimento/calcolo.py` | rotte, medie, divisione per mezzo, tendenza, previsione, giornata tipo |
| `riferimento/prova.py` | prova tutto sui file di esempio; deve finire con `TUTTO OK` |
| `riferimento/valori_controllo.json` | i numeri attesi |
| `dati_2026/forecast_e3.csv` | forecast E3 di 234 giorni del 2026, preso dal master file |
| `dati_2026/controllo_giornaliero_2026.csv` | la pagina calcolata per ogni giorno del 2026 |
| `dati_2026/controllo_giornaliero_per_mezzo_2026.csv` | lo stesso, diviso per gruppo di mezzo |
| `dati_2026/rotte_per_mese_2026.csv` | rotte e giorni operativi per mese, con accanto la tabella di Alessandro |
| `dati_2026/giornata_tipo_2026.json` | giornata tipo per mese e per l'anno |
| `dati_2026/mezzo_per_pda_giorno_2026.csv` | per ogni rotta: targa, tipo, da dove viene l'abbinamento |
| `dati_2026/parco_tipi.csv` | targa e tipo dei 102 mezzi di oggi (senza PIN e altri dati del file Stato parco) |
| `dati_2026/targhe_da_classificare.csv` | 100 targhe usate nel 2026 che non sono nel parco di oggi |
| `esempi/` | file veri del 22/12 e di novembre per le prove |
| `esempi/casi_difficili/` | cinque file con i casi anomali trovati |

I CSV usano il punto e virgola come separatore e il punto per i decimali.

## Che cosa non c'è

- Lo storico completo dei file consegne e ritiri (227 MB): lo hai tu, si carica dal sito.
- Il file `GLS-Stato parco auto.xlsx`: contiene i PIN delle carte carburante. Al sito basta `parco_tipi.csv`, o meglio la sua anagrafica mezzi.
- Il mandato mensile di dicembre 2026.
