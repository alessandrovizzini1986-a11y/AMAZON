-- La foto di ogni giorno, station per station: furgoni e persone (solo conteggi)
CREATE TABLE "FotoStation" (
    "giorno" TEXT NOT NULL,
    "ds" TEXT NOT NULL,
    "attivi" INTEGER NOT NULL,
    "officina" INTEGER NOT NULL,
    "sostitutivi" INTEGER NOT NULL,
    "disponibili" INTEGER NOT NULL,
    "sic" INTEGER NOT NULL,
    "std" INTEGER NOT NULL,
    "scattataIl" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FotoStation_pkey" PRIMARY KEY ("giorno","ds")
);
