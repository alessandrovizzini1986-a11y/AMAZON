CREATE TABLE "GlsRigaAperta" (
    "data" TEXT NOT NULL,
    "genere" TEXT NOT NULL,
    "riga" INTEGER NOT NULL,
    "chiave" TEXT NOT NULL,
    "pda" INTEGER,
    "zona" TEXT,
    "motivo" TEXT NOT NULL,
    "giacenza" BOOLEAN NOT NULL DEFAULT false,
    "ora" INTEGER,
    "rivista" TEXT,
    "rivistaFatto" BOOLEAN,
    "fileId" TEXT NOT NULL,

    CONSTRAINT "GlsRigaAperta_pkey" PRIMARY KEY ("data","genere","riga")
);
CREATE INDEX "GlsRigaAperta_genere_rivista_data_idx" ON "GlsRigaAperta"("genere", "rivista", "data");
CREATE TABLE "GlsGiornata" (
    "data" TEXT NOT NULL,
    "cause" TEXT[],
    "nota" TEXT NOT NULL DEFAULT '',
    "azione" TEXT NOT NULL DEFAULT '',
    "ticket" TEXT NOT NULL DEFAULT '',
    "senzaTicket" BOOLEAN NOT NULL DEFAULT false,
    "tempo" INTEGER,
    "fatti" JSONB NOT NULL DEFAULT '{}',
    "chiusaDa" TEXT,
    "chiusaIl" TIMESTAMP(3),
    "foto" JSONB,
    "aggiornataDa" TEXT NOT NULL,
    "aggiornataIl" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GlsGiornata_pkey" PRIMARY KEY ("data")
);
