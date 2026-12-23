-- Costo dei furgoni per noleggiatore: dal 23/12/2026 il canone conta in proporzione ai giorni a noleggio nel mese.
-- Due conteggi in più per dirlo in pagina. Solo aggiunte.
ALTER TABLE "FlottaCostoMese" ADD COLUMN "parziali" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "FlottaCostoMese" ADD COLUMN "senzaCanone" INTEGER NOT NULL DEFAULT 0;
