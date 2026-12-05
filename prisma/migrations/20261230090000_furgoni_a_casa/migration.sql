-- CreateTable
CREATE TABLE "CasaLavoratore" (
    "id" TEXT NOT NULL,
    "station" TEXT NOT NULL,
    "chiave" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "luogo" TEXT NOT NULL,
    "fonte" TEXT NOT NULL,
    "aggiornatoIl" TIMESTAMP(3) NOT NULL,
    "cessatoIl" TIMESTAMP(3),

    CONSTRAINT "CasaLavoratore_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NotteFuoriBase" (
    "id" TEXT NOT NULL,
    "giorno" TEXT NOT NULL,
    "station" TEXT NOT NULL,
    "targa" TEXT NOT NULL,
    "luogo" TEXT NOT NULL,
    "persona" TEXT NOT NULL,
    "autista" TEXT,
    "dalle" TEXT,
    "alle" TEXT,
    "stato" TEXT NOT NULL DEFAULT 'DA_VERIFICARE',
    "nota" TEXT,
    "aggiornatoDa" TEXT,
    "creatoIl" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "NotteFuoriBase_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CasaLavoratore_station_idx" ON "CasaLavoratore"("station");

-- CreateIndex
CREATE UNIQUE INDEX "CasaLavoratore_station_chiave_key" ON "CasaLavoratore"("station", "chiave");

-- CreateIndex
CREATE INDEX "NotteFuoriBase_station_giorno_idx" ON "NotteFuoriBase"("station", "giorno");

-- CreateIndex
CREATE INDEX "NotteFuoriBase_persona_idx" ON "NotteFuoriBase"("persona");

-- CreateIndex
CREATE UNIQUE INDEX "NotteFuoriBase_giorno_targa_key" ON "NotteFuoriBase"("giorno", "targa");

