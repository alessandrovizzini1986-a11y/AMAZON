-- Giorni del tracking SIC per persona (una lettera per giorno), mandati dal browser quando legge i file per un controllo
-- delle presenze: servono al confronto giorno per giorno con i certificati di malattia.
CREATE TABLE "TrackingGiorni" (
    "mese" TEXT NOT NULL,
    "station" TEXT NOT NULL,
    "hash" TEXT NOT NULL,
    "nomeFile" TEXT NOT NULL,
    "finoAl" TEXT,
    "persone" JSONB NOT NULL,
    "senzaCf" INTEGER NOT NULL DEFAULT 0,
    "aggiornatoDa" TEXT NOT NULL,
    "aggiornatoIl" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TrackingGiorni_pkey" PRIMARY KEY ("mese","station")
);
