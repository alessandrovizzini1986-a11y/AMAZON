-- Controllo giornaliero GLS E3: archivio dei file caricati e dati letti (forecast, report, log, consegne, ritiri). Solo aggiunte.
-- CreateTable
CREATE TABLE "GlsFile" (
    "id" TEXT NOT NULL,
    "sha256" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "dal" TEXT,
    "al" TEXT,
    "giorni" TEXT[],
    "stato" TEXT NOT NULL,
    "dimensione" INTEGER NOT NULL,
    "size" INTEGER NOT NULL,
    "righe" INTEGER NOT NULL DEFAULT 0,
    "dettaglio" JSONB,
    "caricatoDa" TEXT NOT NULL,
    "caricatoDaId" TEXT,
    "caricatoIl" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GlsFile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GlsFileParte" (
    "fileId" TEXT NOT NULL,
    "n" INTEGER NOT NULL,
    "dati" BYTEA NOT NULL,

    CONSTRAINT "GlsFileParte_pkey" PRIMARY KEY ("fileId","n")
);

-- CreateTable
CREATE TABLE "GlsForecastGiorno" (
    "data" TEXT NOT NULL,
    "fcast" INTEGER NOT NULL,
    "fileId" TEXT,
    "caricatoIl" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GlsForecastGiorno_pkey" PRIMARY KEY ("data")
);

-- CreateTable
CREATE TABLE "GlsReportGiorno" (
    "data" TEXT NOT NULL,
    "giri_report" INTEGER,
    "aut_indeterminati" INTEGER,
    "aut_determinati" INTEGER,
    "malattie" INTEGER,
    "ferie" INTEGER,
    "permessi" INTEGER,
    "altro" INTEGER,
    "tot_autisti" INTEGER,
    "mezzi_van" INTEGER,
    "mezzi_cassonati" INTEGER,
    "mezzi_sponda" INTEGER,
    "mezzi_motrici" INTEGER,
    "tot_mezzi" INTEGER,
    "merce_van" INTEGER,
    "merce_cassonati" INTEGER,
    "merce_sponda" INTEGER,
    "merce_motrici" INTEGER,
    "tot_merce_uscita" INTEGER,
    "backlog_9002" INTEGER,
    "uscita" INTEGER,
    "rientri" INTEGER,
    "mancanze" TEXT,
    "note" TEXT,
    "fileId" TEXT NOT NULL,
    "caricatoIl" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GlsReportGiorno_pkey" PRIMARY KEY ("data")
);

-- CreateTable
CREATE TABLE "GlsLogGiro" (
    "data" TEXT NOT NULL,
    "n" INTEGER NOT NULL,
    "pda" INTEGER NOT NULL,
    "giro" INTEGER NOT NULL,
    "targa" TEXT,
    "zona" TEXT,
    "e1" INTEGER,
    "u1" INTEGER,
    "e2" INTEGER,
    "u2" INTEGER,
    "km" INTEGER,
    "fileId" TEXT NOT NULL,

    CONSTRAINT "GlsLogGiro_pkey" PRIMARY KEY ("data","n")
);

-- CreateTable
CREATE TABLE "GlsConsegneGiorno" (
    "data" TEXT NOT NULL,
    "pda" INTEGER NOT NULL,
    "esiti" INTEGER NOT NULL,
    "consegnate" INTEGER NOT NULL,
    "conOra" INTEGER NOT NULL,
    "prima" INTEGER,
    "meta" INTEGER,
    "fine95" INTEGER,
    "fasce" JSONB NOT NULL,
    "fileId" TEXT NOT NULL,

    CONSTRAINT "GlsConsegneGiorno_pkey" PRIMARY KEY ("data","pda")
);

-- CreateTable
CREATE TABLE "GlsRitiriZona" (
    "data" TEXT NOT NULL,
    "zona" TEXT NOT NULL,
    "ritiri" INTEGER NOT NULL,
    "fatti" INTEGER NOT NULL,
    "ore" INTEGER[],
    "fileId" TEXT NOT NULL,

    CONSTRAINT "GlsRitiriZona_pkey" PRIMARY KEY ("data","zona")
);

-- CreateTable
CREATE TABLE "GlsPannelloGiorno" (
    "data" TEXT NOT NULL,
    "n" INTEGER NOT NULL,
    "pda" INTEGER,
    "zona" TEXT NOT NULL,
    "rit" INTEGER,
    "eff" INTEGER,
    "non" INTEGER,
    "fileId" TEXT NOT NULL,

    CONSTRAINT "GlsPannelloGiorno_pkey" PRIMARY KEY ("data","n")
);

-- CreateIndex
CREATE INDEX "GlsFile_sha256_idx" ON "GlsFile"("sha256");

-- CreateIndex
CREATE INDEX "GlsFile_tipo_stato_idx" ON "GlsFile"("tipo", "stato");

-- CreateIndex
CREATE INDEX "GlsLogGiro_data_pda_idx" ON "GlsLogGiro"("data", "pda");

-- CreateIndex
CREATE INDEX "GlsPannelloGiorno_data_zona_idx" ON "GlsPannelloGiorno"("data", "zona");

-- AddForeignKey
ALTER TABLE "GlsFileParte" ADD CONSTRAINT "GlsFileParte_fileId_fkey" FOREIGN KEY ("fileId") REFERENCES "GlsFile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

