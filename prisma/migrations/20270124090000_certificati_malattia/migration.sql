-- Registro dei certificati di malattia: solo le righe delle nostre station, e i file caricati
CREATE TABLE "CertificatoMalattia" (
    "numero" TEXT NOT NULL,
    "cf" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "matricola" TEXT NOT NULL DEFAULT '',
    "station" TEXT NOT NULL,
    "inizio" TEXT NOT NULL,
    "fine" TEXT,
    "rilascio" TEXT,
    "prognosiClinica" TEXT,
    "tipo" TEXT NOT NULL DEFAULT '',
    "file" TEXT NOT NULL,
    "caricatoIl" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CertificatoMalattia_pkey" PRIMARY KEY ("numero")
);

CREATE INDEX "CertificatoMalattia_cf_inizio_idx" ON "CertificatoMalattia"("cf", "inizio");

CREATE INDEX "CertificatoMalattia_station_inizio_idx" ON "CertificatoMalattia"("station", "inizio");

CREATE TABLE "CertificatiImport" (
    "id" TEXT NOT NULL,
    "nomeFile" TEXT NOT NULL,
    "rilascioDa" TEXT NOT NULL,
    "rilascioA" TEXT NOT NULL,
    "righe" INTEGER NOT NULL,
    "nuovi" INTEGER NOT NULL,
    "caricatoDa" TEXT NOT NULL,
    "caricatoIl" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CertificatiImport_pkey" PRIMARY KEY ("id")
);
