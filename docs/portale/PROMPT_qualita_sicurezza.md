# Prompt: qualità e sicurezza di Amazon collegate a una pagina

Titolare, 16/12/2026, dopo la ricognizione sui dati collegati (`PROMPT_dati_collegati_rotte.md`): il giro del portale scarica
ogni settimana qualità e sicurezza per station e per driver, ma nessuna pagina li mostrava («salvato, recap in arrivo»).
Decisione: «qualità e sicurezza collegali a una pagina».

## Cosa c'è nei dati (letti su Neon il 16/12/2026)
`PortaleDatoGrezzo`, righe così come le dà Amazon:
- `qualita_stazione_settimana`: punteggio della scorecard (`dsp_metric`, 0–100) e giudizio (`dsp_final_tier`), punteggi di
  qualità e di sicurezza, DCR, DNR DPMO, DSC DPMO, CDF DPMO, Customer Escalation, POD, Contact Compliance, ognuno con il suo
  giudizio (Fantastic, Great, Fair, Poor);
- `sicurezza_stazione_settimana`: DVIC e VSA (percentuale e giudizio);
- `qualita_driver_settimana`: le stesse metriche di qualità per driver (chiave = ID del driver, senza nome).
Da fine 2025; la qualità esce una settimana dopo la sicurezza.

## Cosa fare
- Pagina Soldi → Amazon → **Qualità e sicurezza** (`/qualita-amazon`, chi fa il giro: super admin e `portale.utenti`):
  punteggio della settimana per station con il giudizio e l'andamento; tabella delle metriche station per station con il colore
  del giudizio di Amazon e la freccia dalla settimana prima; andamento del punteggio nelle ultime 8 settimane.
- I driver (dati individuali) solo per il super admin: per la station scelta, ordinabili, con il nome del portale
  (`TransporterAmazon`) e il rimando a Costo per pacco → Driver.
- **Niente numeri inventati**: punteggi e giudizi sono quelli di Amazon, il sito non li ricalcola e non mette soglie sue; un
  valore che manca è «—», mai zero; una sigla di cui non si sa il significato preciso (DSC) si mostra com'è e lo si dice.
- Dal database escono solo i campi che servono (non tutto il JSON di Amazon).
- Collegata dal menu, da Dati Amazon (recap e «Cosa c'è nel sito») e dal glossario (DCR, DPMO, CDF, POD, DVIC, VSA).

## Da chiedere al titolare
- Cosa vuol dire DSC nella scorecard (il sito mostra il valore, non la spiegazione).
- I pacchi per driver e per station **per settimana** (`driver_settimana`, `stazione_settimana`) restano senza pagina: sono gli
  stessi pacchi che il sito ha già giorno per giorno. Smettere di scaricarli?
- Un semaforo «station con scorecard Poor» e l'evidenza sui driver (oggi: rosso il DNR DPMO di chi ha 3 o più DNR) sono proposte.
