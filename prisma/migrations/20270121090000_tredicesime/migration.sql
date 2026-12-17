-- Tredicesime: cedolini a parte, fuori da BustaCedolino
CREATE TABLE "TredicesimaCedolino" (
    "id" TEXT NOT NULL,
    "anno" INTEGER NOT NULL,
    "gruppo" TEXT NOT NULL,
    "station" TEXT NOT NULL,
    "codice" TEXT NOT NULL,
    "cf" TEXT NOT NULL DEFAULT '',
    "nome" TEXT NOT NULL,
    "qualifica" TEXT NOT NULL DEFAULT '',
    "tipo" TEXT NOT NULL DEFAULT '',
    "livello" TEXT NOT NULL DEFAULT '',
    "cdc" TEXT NOT NULL DEFAULT '',
    "dataAssunzione" TEXT,
    "dataCessazione" TEXT,
    "mesi" DOUBLE PRECISION,
    "lordo" DOUBLE PRECISION,
    "totCompetenze" DOUBLE PRECISION,
    "totTrattenute" DOUBLE PRECISION,
    "netto" DOUBLE PRECISION,
    "voci" JSONB NOT NULL,
    "totali" JSONB NOT NULL,
    "daControllare" BOOLEAN NOT NULL DEFAULT false,
    "caricatoIl" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TredicesimaCedolino_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "TredicesimaCedolino_anno_gruppo_station_codice_key" ON "TredicesimaCedolino"("anno", "gruppo", "station", "codice");
CREATE INDEX "TredicesimaCedolino_anno_station_idx" ON "TredicesimaCedolino"("anno", "station");
