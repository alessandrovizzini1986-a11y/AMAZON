-- Contestazioni delle fatture Amazon segnate a mano (solo aggiunte)
CREATE TABLE "ContestazioneFattura" (
    "id" TEXT NOT NULL,
    "ds" TEXT NOT NULL,
    "giorno" TEXT NOT NULL,
    "titolo" TEXT NOT NULL,
    "cosa" TEXT NOT NULL,
    "testo" TEXT NOT NULL,
    "importo" DECIMAL(12,2),
    "chiestaDa" TEXT,
    "creataIl" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "creataDa" TEXT,

    CONSTRAINT "ContestazioneFattura_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "ContestazioneFattura_ds_giorno_idx" ON "ContestazioneFattura"("ds", "giorno");
