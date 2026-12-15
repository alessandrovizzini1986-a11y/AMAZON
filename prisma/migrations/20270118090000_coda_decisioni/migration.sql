-- Coda delle decisioni (Da fare): cosa il titolare ha deciso su ogni voce
CREATE TABLE "DecisioneCoda" (
    "id" TEXT NOT NULL,
    "chiave" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "azione" TEXT NOT NULL,
    "motivo" TEXT NOT NULL DEFAULT '',
    "finoAl" TIMESTAMP(3),
    "impronta" TEXT NOT NULL DEFAULT '',
    "utente" TEXT NOT NULL,
    "creataIl" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "DecisioneCoda_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "DecisioneCoda_chiave_creataIl_idx" ON "DecisioneCoda"("chiave", "creataIl");
CREATE INDEX "DecisioneCoda_tipo_creataIl_idx" ON "DecisioneCoda"("tipo", "creataIl");
