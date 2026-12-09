-- Fattura mensile dei noleggiatori come costo vero del mese
CREATE TABLE "NoleggioFatturaRiga" (
    "id" TEXT NOT NULL,
    "mese" TEXT NOT NULL,
    "fornitore" TEXT NOT NULL,
    "fattura" TEXT NOT NULL,
    "targa" TEXT NOT NULL,
    "appalto" TEXT NOT NULL,
    "station" TEXT,
    "importo" DECIMAL(12,2) NOT NULL,
    "caricatoIl" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "NoleggioFatturaRiga_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "NoleggioFatturaRiga_mese_fornitore_idx" ON "NoleggioFatturaRiga"("mese", "fornitore");
