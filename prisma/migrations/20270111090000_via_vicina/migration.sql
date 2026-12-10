-- AlterTable
ALTER TABLE "NotteFuoriBase" ADD COLUMN "metri" INTEGER;

-- CreateTable
CREATE TABLE "LuogoMappa" (
    "chiave" TEXT NOT NULL,
    "luogo" TEXT NOT NULL,
    "pezzi" JSONB,
    "trovato" BOOLEAN NOT NULL DEFAULT false,
    "cercatoIl" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LuogoMappa_pkey" PRIMARY KEY ("chiave")
);
