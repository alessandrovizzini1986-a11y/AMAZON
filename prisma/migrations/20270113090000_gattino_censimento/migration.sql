-- CreateTable
CREATE TABLE "GattinoCensimento" (
    "userId" TEXT NOT NULL,
    "nome" TEXT,
    "giro" TEXT NOT NULL,
    "ultimoPasto" TIMESTAMP(3) NOT NULL,
    "durataOre" INTEGER NOT NULL DEFAULT 168,
    "scadenza" TIMESTAMP(3) NOT NULL,
    "rianimazioni" INTEGER NOT NULL DEFAULT 0,
    "vintoGiro" TEXT,
    "adottato" BOOLEAN NOT NULL DEFAULT false,
    "pasti" INTEGER NOT NULL DEFAULT 0,
    "aggiornamenti" INTEGER NOT NULL DEFAULT 0,
    "pausaDal" TIMESTAMP(3),
    "pausaSec" INTEGER NOT NULL DEFAULT 0,
    "avvisoFameIl" TIMESTAMP(3),
    "avanzamento" DOUBLE PRECISION,
    "prova" BOOLEAN NOT NULL DEFAULT false,
    "creatoIl" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "aggiornatoIl" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GattinoCensimento_pkey" PRIMARY KEY ("userId")
);
