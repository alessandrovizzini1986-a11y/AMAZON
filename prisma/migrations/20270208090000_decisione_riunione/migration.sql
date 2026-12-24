CREATE TABLE "DecisioneRiunione" (
    "id" TEXT NOT NULL,
    "appalto" TEXT NOT NULL,
    "settimana" TEXT NOT NULL,
    "testo" TEXT NOT NULL,
    "chi" TEXT,
    "entro" TEXT,
    "stato" TEXT NOT NULL DEFAULT 'APERTA',
    "nota" TEXT,
    "creatoDa" TEXT,
    "creatoDaId" TEXT,
    "chiusaIl" TIMESTAMP(3),
    "chiusaDa" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "DecisioneRiunione_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "DecisioneRiunione_stato_settimana_idx" ON "DecisioneRiunione"("stato", "settimana");
