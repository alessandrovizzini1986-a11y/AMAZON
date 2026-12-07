-- CreateTable
CREATE TABLE "OrganicoScheda" (
    "versione" TEXT NOT NULL,
    "cf" TEXT NOT NULL,
    "matricola" TEXT NOT NULL DEFAULT '',
    "cognome" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "station" TEXT NOT NULL DEFAULT '',
    "dati" JSONB NOT NULL,
    "caricatoIl" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OrganicoScheda_pkey" PRIMARY KEY ("versione","cf")
);

-- CreateIndex
CREATE INDEX "OrganicoScheda_versione_station_idx" ON "OrganicoScheda"("versione", "station");

