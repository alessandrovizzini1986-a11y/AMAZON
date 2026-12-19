-- Ramp down dei furgoni: piano delle riconsegne ai noleggiatori (giorno, station, noleggiatore) e loro esito
CREATE TABLE "RiconsegnaPrevista" (
    "id" TEXT NOT NULL,
    "giorno" TEXT NOT NULL,
    "station" TEXT NOT NULL,
    "noleggiatore" TEXT NOT NULL,
    "contratto" TEXT,
    "quantita" INTEGER NOT NULL,
    "tipo" TEXT NOT NULL DEFAULT 'RESTITUZIONE',
    "dove" TEXT,
    "nota" TEXT,
    "targhe" TEXT[],
    "stato" TEXT NOT NULL DEFAULT 'DA_FARE',
    "fatti" INTEGER,
    "esitoNota" TEXT,
    "esitoDa" TEXT,
    "esitoIl" TIMESTAMP(3),
    "ordine" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RiconsegnaPrevista_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "RiconsegnaPrevista_giorno_idx" ON "RiconsegnaPrevista"("giorno");
