-- CreateTable
CREATE TABLE "ConsuntivoRiga" (
    "id" TEXT NOT NULL,
    "anno" INTEGER NOT NULL,
    "mese" INTEGER NOT NULL,
    "cdc" TEXT NOT NULL,
    "ds" TEXT NOT NULL,
    "categoria" TEXT NOT NULL,
    "tipologia" TEXT NOT NULL,
    "rapporto" TEXT NOT NULL,
    "fornitore" TEXT NOT NULL,
    "accantonato" DECIMAL(14,2) NOT NULL,
    "effettivo" DECIMAL(14,2) NOT NULL,
    "fatturato" DECIMAL(14,2) NOT NULL,
    "fonte" TEXT NOT NULL,
    "caricatoIl" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ConsuntivoRiga_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ConsuntivoRiga_anno_mese_cdc_idx" ON "ConsuntivoRiga"("anno", "mese", "cdc");

