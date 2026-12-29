-- Pagina «Tariffa» di GLS: archivio dei file e appunti, solo del titolare. Solo aggiunte.
CREATE TABLE "TariffaFile" (
    "id" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "sha256" TEXT NOT NULL,
    "categoria" TEXT NOT NULL,
    "nota" TEXT NOT NULL DEFAULT '',
    "dimensione" INTEGER NOT NULL,
    "pronto" BOOLEAN NOT NULL DEFAULT false,
    "sostituitoIl" TIMESTAMP(3),
    "toltoIl" TIMESTAMP(3),
    "caricatoDa" TEXT NOT NULL,
    "caricatoIl" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TariffaFile_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "TariffaFile_sha256_idx" ON "TariffaFile"("sha256");
CREATE TABLE "TariffaFileParte" (
    "fileId" TEXT NOT NULL,
    "n" INTEGER NOT NULL,
    "dati" BYTEA NOT NULL,

    CONSTRAINT "TariffaFileParte_pkey" PRIMARY KEY ("fileId","n")
);
ALTER TABLE "TariffaFileParte" ADD CONSTRAINT "TariffaFileParte_fileId_fkey" FOREIGN KEY ("fileId") REFERENCES "TariffaFile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
CREATE TABLE "TariffaNota" (
    "id" TEXT NOT NULL,
    "ordine" INTEGER NOT NULL,
    "titolo" TEXT NOT NULL,
    "sintesi" TEXT NOT NULL DEFAULT '',
    "testo" TEXT NOT NULL,
    "numeri" JSONB,
    "primaDi" TEXT,
    "toltaIl" TIMESTAMP(3),
    "scrittaDa" TEXT NOT NULL,
    "scrittaIl" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TariffaNota_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "TariffaNota_toltaIl_ordine_idx" ON "TariffaNota"("toltaIl", "ordine");
