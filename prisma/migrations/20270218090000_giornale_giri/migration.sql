-- Fogli dei giri delle station (foglio GDB): giorno, furgone, km, tessera e Telepass. Solo aggiunte.
CREATE TABLE "GiornaleGiro" (
    "station" TEXT NOT NULL,
    "giorno" TEXT NOT NULL,
    "n" INTEGER NOT NULL,
    "targa" TEXT NOT NULL,
    "kmDa" INTEGER,
    "kmA" INTEGER,
    "pan" TEXT NOT NULL DEFAULT '',
    "telepass" TEXT NOT NULL DEFAULT '',
    "autista" TEXT NOT NULL DEFAULT '',
    "caricatoIl" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GiornaleGiro_pkey" PRIMARY KEY ("station","giorno","n")
);
CREATE INDEX "GiornaleGiro_pan_giorno_idx" ON "GiornaleGiro"("pan", "giorno");
CREATE INDEX "GiornaleGiro_targa_giorno_idx" ON "GiornaleGiro"("targa", "giorno");
