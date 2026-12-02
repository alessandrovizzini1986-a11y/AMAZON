-- Permessi ZTL Rimini/Cesena letti dal file TARGHE_ZTL: l'ultimo file caricato sostituisce il precedente.
CREATE TABLE "ZtlPermesso" (
    "id" TEXT NOT NULL,
    "ztl" TEXT NOT NULL DEFAULT '',
    "targa" TEXT NOT NULL,
    "richiesta" TEXT,
    "dal" TEXT,
    "al" TEXT,
    "importo" DECIMAL(10,2),
    "nomeFile" TEXT NOT NULL,
    "caricatoDa" TEXT NOT NULL,
    "caricatoIl" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ZtlPermesso_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "ZtlPermesso_richiesta_idx" ON "ZtlPermesso"("richiesta");
