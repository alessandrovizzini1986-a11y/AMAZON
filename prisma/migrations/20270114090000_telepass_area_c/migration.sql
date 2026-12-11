-- AlterTable
ALTER TABLE "TelepassRun" ADD COLUMN "vociJson" JSONB;

-- CreateTable
CREATE TABLE "TelepassAreaCAccesso" (
    "idTransazione" TEXT NOT NULL,
    "mese" TEXT NOT NULL,
    "data" TEXT NOT NULL,
    "ora" TEXT NOT NULL DEFAULT '',
    "targa" TEXT NOT NULL,
    "station" TEXT NOT NULL DEFAULT 'DLO4',
    "importo" DECIMAL(8,2) NOT NULL,
    "importoFile" DECIMAL(8,2),
    "runId" TEXT,
    "caricatoIl" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TelepassAreaCAccesso_pkey" PRIMARY KEY ("idTransazione")
);

-- CreateIndex
CREATE INDEX "TelepassAreaCAccesso_mese_idx" ON "TelepassAreaCAccesso"("mese");

-- CreateIndex
CREATE INDEX "TelepassAreaCAccesso_targa_idx" ON "TelepassAreaCAccesso"("targa");
