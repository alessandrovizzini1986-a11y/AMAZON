-- Rapporti di mancato pagamento pedaggio (file RMPP del mese): ricaricare un mese sostituisce le sue righe.
CREATE TABLE "RmppRiga" (
    "id" TEXT NOT NULL,
    "mese" TEXT NOT NULL,
    "ordine" INTEGER NOT NULL,
    "data" TEXT,
    "rapporto" TEXT NOT NULL DEFAULT '',
    "targa" TEXT NOT NULL,
    "dsFile" TEXT NOT NULL DEFAULT '',
    "station" TEXT,
    "classe" TEXT NOT NULL DEFAULT '',
    "entrata" TEXT NOT NULL DEFAULT '',
    "oraEntrata" TEXT NOT NULL DEFAULT '',
    "uscita" TEXT NOT NULL DEFAULT '',
    "oraUscita" TEXT NOT NULL DEFAULT '',
    "importo" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "versato" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "speseFisse" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "speseVisura" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "dovuto" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "progressivo" TEXT NOT NULL DEFAULT '',
    "nomeFile" TEXT NOT NULL,
    "caricatoDa" TEXT NOT NULL,
    "caricatoIl" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "RmppRiga_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "RmppRiga_mese_idx" ON "RmppRiga"("mese");
