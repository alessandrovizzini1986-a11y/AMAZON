-- Incentivi Peak (kit del 16/12/2026): DS della fattura, stagione con le regole, CR a mano, correzioni delle rotte, stato dei ricorsi
-- AlterTable
ALTER TABLE "AmazonInvoice" ADD COLUMN     "dsFattura" TEXT;

-- CreateTable
CREATE TABLE "IncentivoStagione" (
    "id" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "regole" JSONB NOT NULL,
    "attiva" BOOLEAN NOT NULL DEFAULT true,
    "modificatoIl" TIMESTAMP(3) NOT NULL,
    "modificatoDa" TEXT,

    CONSTRAINT "IncentivoStagione_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "IncentivoStagioneStorico" (
    "id" TEXT NOT NULL,
    "stagioneId" TEXT NOT NULL,
    "regole" JSONB NOT NULL,
    "autore" TEXT NOT NULL,
    "creatoIl" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "IncentivoStagioneStorico_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CapacityReliabilityGiorno" (
    "id" TEXT NOT NULL,
    "data" TEXT NOT NULL,
    "ds" TEXT NOT NULL,
    "linea" TEXT NOT NULL,
    "cr100" BOOLEAN NOT NULL,
    "valore" DECIMAL(6,2),
    "fonte" TEXT NOT NULL DEFAULT 'manuale',
    "nota" TEXT NOT NULL DEFAULT '',
    "autore" TEXT NOT NULL,
    "creatoIl" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CapacityReliabilityGiorno_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RotteIncentivoCorrezione" (
    "id" TEXT NOT NULL,
    "data" TEXT NOT NULL,
    "ds" TEXT NOT NULL,
    "linea" TEXT NOT NULL,
    "rotte" INTEGER NOT NULL,
    "motivo" TEXT NOT NULL,
    "autore" TEXT NOT NULL,
    "creatoIl" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RotteIncentivoCorrezione_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "IncentivoVerificaStato" (
    "stagioneId" TEXT NOT NULL,
    "inizioSettimana" TEXT NOT NULL,
    "ds" TEXT NOT NULL,
    "stato" TEXT NOT NULL DEFAULT 'aperta',
    "importoContestato" DECIMAL(12,2),
    "importoRecuperato" DECIMAL(12,2),
    "note" TEXT NOT NULL DEFAULT '',
    "aggiornatoDa" TEXT,
    "aggiornatoIl" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "IncentivoVerificaStato_pkey" PRIMARY KEY ("stagioneId","inizioSettimana","ds")
);

-- CreateIndex
CREATE INDEX "IncentivoStagioneStorico_stagioneId_creatoIl_idx" ON "IncentivoStagioneStorico"("stagioneId", "creatoIl");

-- CreateIndex
CREATE INDEX "CapacityReliabilityGiorno_data_ds_linea_idx" ON "CapacityReliabilityGiorno"("data", "ds", "linea");

-- CreateIndex
CREATE INDEX "RotteIncentivoCorrezione_data_ds_linea_idx" ON "RotteIncentivoCorrezione"("data", "ds", "linea");

-- AddForeignKey
ALTER TABLE "IncentivoStagioneStorico" ADD CONSTRAINT "IncentivoStagioneStorico_stagioneId_fkey" FOREIGN KEY ("stagioneId") REFERENCES "IncentivoStagione"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

