# Prompt: carburante, km e fatturato per station, allineati al giorno delle fatture

**Obiettivo.** Ogni mese il titolare deve vedere, station per station, se il rimborso carburante di Amazon (riga "FuelAllowance" in fattura: km riconosciuti × circa 0,216 €/km) copre la spesa Q8, quanto costa un km, quanto fatturiamo, e perché una station perde.

**Regola chiave: stesso periodo.** Le fatture arrivano a settimane Amazon (domenica–sabato): a fine mese possono fermarsi, per esempio, al 21. La spesa Q8 va confrontata **fino all'ultimo giorno fatturato per quella station**, non fino a fine mese. Oggi il riepilogo mensile di Fatture Amazon → Rimborsi confronta il Q8 del mese intero con le fatture arrivate: a mese aperto fa sembrare il carburante in perdita.

**Cosa fare**
1. Calcolo puro (`src/domain/fatture/carburanteKm.ts`, con test):
   - taglio per station = ultimo giorno delle righe FuelAllowance del mese;
   - per station: km pagati (quantità), rimborso, €/km pagato; Q8 € (IVA esclusa) e litri fino al taglio, €/litro; differenza; Q8 €/km pagato; litri ogni 100 km pagati; consumo di pareggio (€/km pagato ÷ €/litro);
   - telematica dove c'è: furgoni con telematica / flotta, km, consumo reale (litri riforniti ÷ km), fermo a motore acceso;
   - fatturato fino al taglio: totale, rotte (righe "Block of", senza training), numero rotte, premi e incentivi, cancellazioni, altro; fatturato per km e per rotta; carburante per rotta;
   - settimana per settimana.
2. Pagina Fatture Amazon → **Carburante e km**: mese, taglio per station scritto in chiaro, tabella per station, settimane, spiegazione dei motivi (consumo sopra il pareggio, prezzo al litro, km non verificabili senza telematica), Excel.
3. Rimborsi: il costo carburante del riepilogo mensile si prende dalle transazioni Q8 fino al taglio, con la nota "Q8 fino al <giorno>".

**Vincoli.** Permessi come Rimborsi (fatturato.view, filtro station del responsabile). Nessun dato personale. Test, build, prova nel browser, PR.
