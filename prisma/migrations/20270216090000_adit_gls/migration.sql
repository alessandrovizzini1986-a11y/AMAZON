-- La parte GLS Bologna della fattura ADIT, in una tabella sua: solo aggiunte.
CREATE TABLE "AditGlsRiga" (
    "id" TEXT NOT NULL,
    "meseFattura" TEXT NOT NULL,
    "meseCompetenza" TEXT NOT NULL,
    "cf" TEXT NOT NULL,
    "cognome" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "voceAdit" TEXT NOT NULL,
    "voce" TEXT NOT NULL,
    "quantita" DECIMAL(12,2) NOT NULL,
    "costo" DECIMAL(14,2) NOT NULL,
    "residuo" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "AditGlsRiga_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "AditGlsRiga_meseFattura_idx" ON "AditGlsRiga"("meseFattura");
