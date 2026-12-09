# Kit "Costo per pacco" per FleetDSP — v1 (9/12/2026)

Pacchetto per far costruire a Claude Code, dentro FleetDSP, il calcolo del **costo per pacco Amazon** per stazione e driver,
per mese di calendario, settimana ISO e settimana Amazon.

## Come si usa (Alessandro)
1. Scompatta il kit nella root del repo FleetDSP come cartella `kit-costo-pacco/`.
2. Apri Claude Code nel repo e incolla il contenuto di `PROMPT_CLAUDE_CODE.md`.
3. Quando Claude Code lo chiede, dagli il file `amazon_portale_PROF_2026-01-01_2026-12-08.json` che trovi nei tuoi Download
   (contiene i nomi dei driver: non va nel repo).

## Contenuto
| Percorso | Cosa |
|---|---|
| `PROMPT_CLAUDE_CODE.md` | prompt pronto, a passi, con punti di controllo |
| `docs/SPEC_MODULO.md` | pagine, ruoli, criteri di accettazione |
| `docs/REGOLE_CALCOLO.md` | periodi, ripartizione costi, denominatore, driver, margine |
| `docs/SCHEMA_EXPORT.md` | formato del file del portale |
| `docs/STRESS_TEST.md` | stress test sui dati reali 2026 + cosa deve mostrare il pannello |
| `docs/INVENTARIO_PORTALE.md` | cosa c'e' nel portale Amazon e quanto storico |
| `prisma/costo_pacco.prisma` | modelli da aggiungere |
| `src/lib/costo-pacco/` | libreria di calcolo (TypeScript, senza dipendenze) |
| `tests/` + `fixtures/` | 21 test vitest (passano) su dati finti |
| `dati/` | volumi reali per stazione 2026 (mese, settimana ISO, settimana Amazon) per il collaudo; nessun dato personale |
| `estrattore/` | script per scaricare i dati dal portale (console, preferito del browser) |

## Aggiornare i dati (ogni settimana, 2 minuti)
1. Accedi a logistics.amazon.it.
2. Clicca il preferito "Estrattore FleetDSP" (crealo una volta: nuovo preferito, come URL incolla il contenuto di
   `estrattore/bookmarklet.txt`), oppure F12 > Console e incolla `estrattore/estrai_portale_amazon.js`.
3. Date: dalle ultime 4 settimane a ieri (DNR e RTS si consolidano dopo ~2 settimane). Avvia, aspetta il download.
4. FleetDSP > Costo per pacco > Importa.

Finestre del portale: rotte ~92 giorni, driver ~53 settimane. Se passano piu' di 60 giorni tra due estrazioni si perdono rotte.

Per avviare i test nel kit: `npm i && npx vitest run`.
