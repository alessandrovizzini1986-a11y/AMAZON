-- CreateTable
CREATE TABLE "StdContratto" (
    "versione" TEXT NOT NULL,
    "matricola" TEXT NOT NULL,
    "contratto" TEXT NOT NULL,
    "cognome" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "cliente" TEXT NOT NULL,
    "station" TEXT,
    "stationFile" TEXT,
    "mansione" TEXT,
    "qualifica" TEXT,
    "livello" TEXT,
    "ftPt" TEXT,
    "pctPt" DOUBLE PRECISION,
    "oreSettimana" DOUBLE PRECISION,
    "dataInizio" TEXT,
    "primaFine" TEXT,
    "fineProroga" TEXT,
    "dataRealeFine" TEXT,
    "numProroghe" INTEGER,
    "numContratti" INTEGER,
    "motivoCessazione" TEXT,
    "tipoContratto" TEXT,
    "ccnl" TEXT,
    "tariffa" DOUBLE PRECISION,
    "costoOrario" DOUBLE PRECISION,
    "retribuzioneOraria" DOUBLE PRECISION,
    "caricatoIl" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StdContratto_pkey" PRIMARY KEY ("versione","matricola","contratto")
);

-- CreateIndex
CREATE INDEX "StdContratto_versione_station_idx" ON "StdContratto"("versione", "station");

