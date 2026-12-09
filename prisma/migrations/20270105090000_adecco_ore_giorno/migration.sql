-- Ore pagate da Adecco per persona e giorno (Report ore lavorate)
CREATE TABLE "AdeccoOreGiorno" (
    "cf" TEXT NOT NULL,
    "giorno" TEXT NOT NULL,
    "mese" TEXT NOT NULL,
    "station" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "lavoro" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "straord" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "suppl" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "ferie" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "permessi" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "malattia" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "infortunio" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "nonRetribuite" DOUBLE PRECISION NOT NULL DEFAULT 0,
    CONSTRAINT "AdeccoOreGiorno_pkey" PRIMARY KEY ("cf","giorno")
);
CREATE INDEX "AdeccoOreGiorno_mese_station_idx" ON "AdeccoOreGiorno"("mese", "station");
