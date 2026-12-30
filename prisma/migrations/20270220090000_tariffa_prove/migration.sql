CREATE TABLE "TariffaProva" (
  "id" TEXT NOT NULL,
  "nome" TEXT NOT NULL,
  "anno" INTEGER NOT NULL,
  "mosse" JSONB NOT NULL,
  "esito" JSONB NOT NULL,
  "salvataDa" TEXT NOT NULL,
  "salvataIl" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "toltaIl" TIMESTAMP(3),
  "sostituita" BOOLEAN NOT NULL DEFAULT false,
  CONSTRAINT "TariffaProva_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "TariffaProva_toltaIl_salvataIl_idx" ON "TariffaProva"("toltaIl", "salvataIl");
