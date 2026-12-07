-- CreateTable
CREATE TABLE "BustaCedolino" (
    "id" TEXT NOT NULL,
    "meseBusta" TEXT NOT NULL,
    "gruppo" TEXT NOT NULL,
    "station" TEXT NOT NULL,
    "codice" TEXT NOT NULL,
    "matricola" TEXT NOT NULL DEFAULT '',
    "cf" TEXT NOT NULL DEFAULT '',
    "nome" TEXT NOT NULL,
    "qualifica" TEXT NOT NULL DEFAULT '',
    "tipo" TEXT NOT NULL DEFAULT '',
    "livello" TEXT NOT NULL DEFAULT '',
    "cdc" TEXT NOT NULL DEFAULT '',
    "dataNascita" TEXT,
    "dataAssunzione" TEXT,
    "dataCessazione" TEXT,
    "meseLavoro" TEXT,
    "oreLav" DOUBLE PRECISION,
    "ggLav" DOUBLE PRECISION,
    "oreRetr" DOUBLE PRECISION,
    "ggRetr" DOUBLE PRECISION,
    "oreStr" DOUBLE PRECISION,
    "totCompetenze" DOUBLE PRECISION,
    "totTrattenute" DOUBLE PRECISION,
    "netto" DOUBLE PRECISION,
    "elementi" JSONB NOT NULL,
    "voci" JSONB NOT NULL,
    "totali" JSONB NOT NULL,
    "ratei" JSONB NOT NULL,
    "calendario" JSONB,
    "scartoComp" DOUBLE PRECISION,
    "scartoTratt" DOUBLE PRECISION,
    "daControllare" BOOLEAN NOT NULL DEFAULT false,
    "pagine" INTEGER NOT NULL DEFAULT 1,
    "caricatoIl" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BustaCedolino_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "BustaCedolino_meseBusta_gruppo_station_idx" ON "BustaCedolino"("meseBusta", "gruppo", "station");

-- CreateIndex
CREATE INDEX "BustaCedolino_cf_idx" ON "BustaCedolino"("cf");

-- CreateIndex
CREATE UNIQUE INDEX "BustaCedolino_meseBusta_gruppo_station_codice_key" ON "BustaCedolino"("meseBusta", "gruppo", "station", "codice");

