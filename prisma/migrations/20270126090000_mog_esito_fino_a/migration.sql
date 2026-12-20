-- Fino a che giorno è calcolato l'esito MOG salvato: da quando gli esiti si salvano da soli a ogni controllo delle presenze,
-- serve a distinguere un mese chiuso (integrazioni vere) da uno in corso (proiezione) e a non sostituire un conto più avanti
-- con uno più indietro.
ALTER TABLE "MogEsito" ADD COLUMN "finoA" TEXT;
