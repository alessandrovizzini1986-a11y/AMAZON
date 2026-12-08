-- CreateTable
CREATE TABLE "ControlloCaso" (
    "controllo" TEXT NOT NULL,
    "chiave" TEXT NOT NULL,
    "titolo" TEXT NOT NULL,
    "stato" TEXT NOT NULL DEFAULT 'APERTO',
    "nota" TEXT,
    "vistoIl" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "gestitoDa" TEXT,
    "gestitoIl" TIMESTAMP(3),

    CONSTRAINT "ControlloCaso_pkey" PRIMARY KEY ("controllo","chiave")
);

-- CreateIndex
CREATE INDEX "ControlloCaso_vistoIl_idx" ON "ControlloCaso"("vistoIl");

