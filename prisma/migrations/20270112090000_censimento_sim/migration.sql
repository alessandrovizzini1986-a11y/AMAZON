-- CreateTable
CREATE TABLE "SimCensimento" (
    "numero" TEXT NOT NULL,
    "station" TEXT,
    "uso" TEXT,
    "assegnatoA" TEXT,
    "ruolo" TEXT,
    "note" TEXT,
    "compilatoDa" TEXT,
    "altre" TEXT,
    "caricatoIl" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "caricatoDa" TEXT NOT NULL,
    "fase" TEXT,
    "faseIl" TIMESTAMP(3),
    "faseDa" TEXT,
    "faseNota" TEXT,

    CONSTRAINT "SimCensimento_pkey" PRIMARY KEY ("numero")
);
