-- Soste durante il giro dei furgoni (richiesta n. 13 del sito): solo aggiunte
ALTER TABLE "GlsLogGiro" ADD COLUMN "persona" TEXT;
ALTER TABLE "GlsLogGiro" ADD COLUMN "autistaIgnoto" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE "SostaGiro" (
    "id" TEXT NOT NULL,
    "giorno" TEXT NOT NULL,
    "station" TEXT NOT NULL,
    "targa" TEXT NOT NULL,
    "dalle" TEXT NOT NULL,
    "alle" TEXT NOT NULL,
    "minuti" INTEGER NOT NULL,
    "luogo" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "persona" TEXT,
    "nome" TEXT,
    "autistaIgnoto" BOOLEAN NOT NULL DEFAULT false,
    "metri" INTEGER,
    "stato" TEXT NOT NULL DEFAULT 'DA_VERIFICARE',
    "nota" TEXT,
    "aggiornatoDa" TEXT,
    "creatoIl" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SostaGiro_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "SostaGiro_giorno_targa_dalle_key" ON "SostaGiro"("giorno", "targa", "dalle");
CREATE INDEX "SostaGiro_station_giorno_idx" ON "SostaGiro"("station", "giorno");
CREATE INDEX "SostaGiro_persona_idx" ON "SostaGiro"("persona");

CREATE TABLE "SostaGiroGiorno" (
    "giorno" TEXT NOT NULL,
    "station" TEXT NOT NULL,
    "viste" INTEGER NOT NULL,
    "conCasa" INTEGER NOT NULL,
    "calcolatoIl" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SostaGiroGiorno_pkey" PRIMARY KEY ("giorno","station")
);
