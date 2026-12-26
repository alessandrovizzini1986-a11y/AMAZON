CREATE TABLE "GlsPenaleTrovata" (
    "chiave" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "mandato" TEXT NOT NULL,
    "giorno" TEXT,
    "pda" INTEGER,
    "zona" TEXT,
    "fatto" BOOLEAN,
    "motivo" TEXT,
    "ora" INTEGER,
    "ultimo" TEXT,
    "ultimoFatto" BOOLEAN,
    "ultimaOra" INTEGER,
    "volte" INTEGER NOT NULL DEFAULT 0,
    "cercataIl" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "GlsPenaleTrovata_pkey" PRIMARY KEY ("chiave")
);
